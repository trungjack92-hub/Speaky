"""Synthetic API responses only, no provider or media calls."""
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import threading

from auto_discovery import DiscoveryStore, YouTubeDiscovery, DiscoveryError, TOPICS, INTERVAL, MAX_AGE


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'discovery.db'
        self.now=1780000000
        self.store=DiscoveryStore(self.path)

    def test_ranked_search_metadata_only_and_filter(self):
        client=YouTubeDiscovery('secret-test','AU')
        ids=['A'+str(i).zfill(10) for i in range(9)]
        published=datetime.fromtimestamp(self.now-60,timezone.utc).isoformat()
        def item(i):
            return {'id':ids[i],'snippet':{'title':f'Original {i}','channelTitle':'Channel','publishedAt':published,
                     'liveBroadcastContent':'none','defaultAudioLanguage':'en-AU'},
                    'status':{'privacyStatus':'public','embeddable':True},
                    'contentDetails':{'duration':'PT2M4S'},'statistics':{'viewCount':str(1000-i)}}
        rows=[item(i) for i in range(9)]
        rows[0]['status']['embeddable']=False
        rows[1]['snippet']['defaultAudioLanguage']='fr'
        rows[2]['snippet']['liveBroadcastContent']='live'
        rows[3]['snippet'].pop('defaultAudioLanguage')
        with patch.object(client,'get',side_effect=[[{'id':{'videoId':x}} for x in ids]+[{'id':{'videoId':ids[3]}}],list(reversed(rows))]) as api:
            result=client.fetch('News',self.now)
        args=api.call_args_list[0].args
        self.assertEqual(args[0],'search')
        self.assertEqual(args[1]['order'],'viewCount')
        self.assertEqual(args[1]['regionCode'],'AU')
        self.assertEqual(args[1]['videoCategoryId'],'25')
        self.assertEqual(args[1]['type'],'video')
        self.assertEqual(args[1]['videoEmbeddable'],'true')
        self.assertEqual(datetime.fromisoformat(args[1]['publishedAfter']).timestamp(),self.now-INTERVAL)
        self.assertEqual(api.call_args_list[1].args[0],'videos')
        self.assertEqual([x['video_id'] for x in result],ids[3:8])
        self.assertEqual(result[0]['title'],'Original 3')
        self.assertEqual(result[0]['duration'],124)
        self.assertFalse(result[0]['audio_english'])
        self.assertEqual(result[0]['views'],997)

    def test_schedule_cache_restarts_and_partial_failure(self):
        calls=[]
        class Provider:
            def fetch(_,topic,now):
                calls.append(topic)
                return [{'video_id':'abcdefghijk','title':topic}]
        self.assertTrue(self.store.run_due(Provider(),self.now))
        self.assertEqual(calls,list(TOPICS))
        repeat=DiscoveryStore(self.path)
        self.assertFalse(repeat.run_due(Provider(),self.now+INTERVAL-1))
        self.assertEqual(len(calls),len(TOPICS))
        previous=repeat.read(self.now+INTERVAL)
        self.assertEqual(previous['next_refresh'],self.now+INTERVAL)
        class Partial:
            def fetch(_,topic,now):
                if topic=='News': raise DiscoveryError('network_error')
                return []
        self.assertTrue(repeat.run_due(Partial(),self.now+INTERVAL))
        data=repeat.read(self.now+INTERVAL)
        self.assertEqual(data['error'],'network_error')
        self.assertEqual(data['categories'][0]['items'][0]['title'],'News')
        self.assertEqual(data['categories'][0]['updated_at'],self.now)
        self.assertEqual(data['categories'][1]['items'],[])
        self.assertFalse(repeat.run_due(Provider(),self.now+INTERVAL+1))
        self.assertEqual(repeat.read(self.now+MAX_AGE+1)['categories'][0]['items'],[])

    def test_quota_error_stops_and_concurrent_claim_once(self):
        calls=[]
        class Provider:
            def fetch(_,topic,now):
                calls.append(topic)
                raise DiscoveryError('youtube_http_403',stop=True)
        other=DiscoveryStore(self.path)
        with patch('auto_discovery.time.time',return_value=self.now):
            threads=[threading.Thread(target=store.run_due,args=(Provider(),self.now)) for store in (self.store,other)]
            for thread in threads:thread.start()
            for thread in threads:thread.join()
        self.assertEqual(calls,['News'])
        self.assertEqual(self.store.read(self.now)['error'],'youtube_http_403')
