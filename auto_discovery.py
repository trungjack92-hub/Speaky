"""Read-only YouTube discovery. No media retrieval, AI, or lesson publication."""
from contextlib import closing
from datetime import datetime, timezone
import json
import os
import re
import sqlite3
import threading
import time

import requests

INTERVAL = 12 * 3600
MAX_AGE = 48 * 3600
LIMIT = 5
VIDEO_ID = re.compile(r'[A-Za-z0-9_-]{11}')
# Topic labels identify searches, not an inferred official YouTube category.
# Keep all existing specific Home topics plus the approved Podcast search.
TOPICS = {
    'News': ('25', ''),
    'Sports': ('17', ''),
    'Technology': ('28', 'technology|AI|engineering'),
    'Food & Drink': (None, 'food|cooking|restaurant|recipe'),
    'Travel': ('19', ''),
    'Music': ('10', ''),
    'Business': (None, 'business news|economy|finance'),
    'Australian English': (None, 'Australian English|Australian interview|Aussie English'),
    'Science': ('28', 'science|space|research'),
    'Entertainment': ('24', ''),
    'Daily Life': (None, 'daily life|daily vlog|everyday conversation'),
    'Workplace': (None, 'workplace English|job interview|office communication'),
    'Podcasts': (None, 'podcast|podcast interview'),
}

class DiscoveryError(Exception):
    def __init__(self, code, stop=False):
        super().__init__(code)
        self.code, self.stop = code, stop


def timestamp(value):
    try:
        dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
        return dt.timestamp() if dt.tzinfo is not None else None
    except (AttributeError, TypeError, ValueError, OverflowError):
        return None


def seconds(value):
    m = re.fullmatch(r'P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?', value or '')
    return sum(int(v or 0)*factor for v,factor in zip(m.groups(), (86400,3600,60,1))) if m else 0


class YouTubeDiscovery:
    def __init__(self, key, region='AU'):
        self.key = key
        self.region = region

    def get(self, endpoint, params):
        try:
            response = requests.get('https://www.googleapis.com/youtube/v3/'+endpoint,
                                    params={**params,'key':self.key}, timeout=(5, 15),
                                    allow_redirects=False)
        except requests.RequestException:
            raise DiscoveryError('network_error') from None
        status = response.status_code
        if status != 200:
            # Never print URLs, provider response bodies, or the API key.
            raise DiscoveryError('youtube_http_'+str(status), stop=status in (400,401,403,429))
        try:
            payload = response.json()
            if not isinstance(payload,dict) or not isinstance(payload.get('items'),list):
                raise ValueError()
            return payload['items']
        except (ValueError, TypeError):
            raise DiscoveryError('invalid_response') from None

    def fetch(self, topic, now):
        category, query = TOPICS[topic]
        after = datetime.fromtimestamp(now-INTERVAL, timezone.utc).isoformat().replace('+00:00','Z')
        before = datetime.fromtimestamp(now, timezone.utc).isoformat().replace('+00:00','Z')
        params = {'part':'snippet','type':'video','maxResults':30,'order':'viewCount',
                  'publishedAfter':after,'publishedBefore':before,'regionCode':self.region,
                  'relevanceLanguage':'en','safeSearch':'strict','videoEmbeddable':'true',
                  'fields':'items(id/videoId)'}
        if category: params['videoCategoryId'] = category
        if query: params['q'] = query
        found = self.get('search',params)
        ids = list(dict.fromkeys(x['id']['videoId'] for x in found if isinstance(x,dict)
                                and isinstance(x.get('id'),dict)
                                and VIDEO_ID.fullmatch(str(x['id'].get('videoId','')))))[:30]
        if not ids: return []
        details = self.get('videos',{'part':'snippet,contentDetails,status,statistics','id':','.join(ids),
            'fields':'items(id,snippet(title,channelTitle,publishedAt,defaultAudioLanguage,defaultLanguage,liveBroadcastContent,categoryId),contentDetails(duration),status(privacyStatus,embeddable),statistics(viewCount))'})
        by_id = {x['id']:x for x in details if isinstance(x,dict) and isinstance(x.get('id'),str)}
        result = []
        # Preserve the provider's viewCount-ranked search order; do not invent scores.
        for vid in ids:
            raw = by_id.get(vid,{})
            snippet, status, content, stats = (raw.get(k,{}) for k in ('snippet','status','contentDetails','statistics'))
            if not all(isinstance(x,dict) for x in (snippet,status,content,stats)): continue
            if status.get('privacyStatus') != 'public' or status.get('embeddable') is not True: continue
            if snippet.get('liveBroadcastContent') != 'none': continue
            # relevanceLanguage is only a preference. Exclude explicitly non-English
            # audio; accept unknown audio language and label that honestly.
            audio = snippet.get('defaultAudioLanguage')
            if isinstance(audio,str) and audio and not re.match(r'^en(?:[-_]|$)',audio,re.I): continue
            published = timestamp(snippet.get('publishedAt'))
            dur = seconds(content.get('duration')) if isinstance(content.get('duration'),str) else 0
            title, channel = snippet.get('title'),snippet.get('channelTitle')
            if published is None or not now-INTERVAL<=published<=now or dur<=0: continue
            if not isinstance(title,str) or not title.strip() or not isinstance(channel,str): continue
            views = stats.get('viewCount')
            result.append({'video_id':vid,'title':title,'channel':channel,'published_at':published,
                           'duration':dur,'views':int(views) if isinstance(views,str) and views.isdigit() and len(views)<=16 else None,
                           'audio_english':bool(isinstance(audio,str) and audio),
                           'youtube_category_id':snippet.get('categoryId')})
            if len(result)==LIMIT: break
        return result


class DiscoveryStore:
    def __init__(self, path):
        self.path = path
        self.stop = threading.Event()
        self.thread = None

    def connect(self):
        conn = sqlite3.connect(self.path, timeout=15)
        conn.execute('CREATE TABLE IF NOT EXISTS discovery_schedule (id INTEGER PRIMARY KEY CHECK(id=1), next_run REAL NOT NULL, started REAL, finished REAL, error TEXT)')
        conn.execute('INSERT OR IGNORE INTO discovery_schedule VALUES(1,0,NULL,NULL,NULL)')
        conn.execute('CREATE TABLE IF NOT EXISTS discovery_cache (topic TEXT PRIMARY KEY, updated REAL NOT NULL, data TEXT NOT NULL)')
        conn.commit()
        return conn

    def claim(self, now):
        # Persist the next slot before any network I/O, so deploy/restart and
        # concurrent workers cannot multiply the quota usage.
        with closing(self.connect()) as conn, conn:
            conn.execute('BEGIN IMMEDIATE')
            conn.execute('DELETE FROM discovery_cache WHERE updated<?',(now-MAX_AGE,))
            changed = conn.execute('UPDATE discovery_schedule SET next_run=?,started=?,finished=NULL,error=NULL WHERE id=1 AND next_run<=?',
                                   (now+INTERVAL,now,now)).rowcount
            return bool(changed)

    def run_due(self, provider, now=None):
        now = time.time() if now is None else now
        if not self.claim(now): return False
        errors = []
        for topic in TOPICS:
            if self.stop.is_set(): break
            try:
                items = provider.fetch(topic,now)
            except DiscoveryError as exc:
                errors.append(exc.code)
                if exc.stop: break
                continue
            except Exception:
                errors.append('discovery_error')
                continue
            # Only replace a topic after a successful response. A valid empty
            # result is empty, whereas a provider failure retains its old cache.
            with closing(self.connect()) as conn, conn:
                conn.execute('INSERT OR REPLACE INTO discovery_cache VALUES(?,?,?)',
                             (topic,now,json.dumps(items,ensure_ascii=False)))
        with closing(self.connect()) as conn, conn:
            conn.execute('UPDATE discovery_schedule SET finished=?,error=? WHERE id=1 AND started=?',
                         (time.time(),','.join(dict.fromkeys(errors)) or None,now))
        return True

    def read(self, now=None):
        now = time.time() if now is None else now
        with closing(self.connect()) as conn, conn:
            conn.execute('DELETE FROM discovery_cache WHERE updated<?',(now-MAX_AGE,))
            schedule = conn.execute('SELECT next_run,started,finished,error FROM discovery_schedule WHERE id=1').fetchone()
            rows = {topic:(updated,json.loads(raw)) for topic,updated,raw in conn.execute('SELECT topic,updated,data FROM discovery_cache')}
        return {'categories':[{'name':topic,'updated_at':rows[topic][0] if topic in rows else None,
                               'items':rows[topic][1] if topic in rows else []} for topic in TOPICS],
                'next_refresh':schedule[0] or None,'last_attempt':schedule[1],
                'running':bool(schedule[1] and not schedule[2] and now-schedule[1]<600),
                'error':schedule[3],
                'interval_hours':12,'limit':LIMIT}

    def start(self):
        if self.thread and self.thread.is_alive(): return
        self.stop.clear()
        def loop():
            while not self.stop.is_set():
                key = os.getenv('YOUTUBE_DATA_API_KEY','').strip()
                if key:
                    try:
                        region = os.getenv('SPEAKY_DISCOVERY_REGION','AU').strip().upper()
                        self.run_due(YouTubeDiscovery(key, region if re.fullmatch(r'[A-Z]{2}',region) else 'AU'))
                    except Exception:
                        print('Auto Discovery: cache or scheduler error',flush=True)
                else:
                    # Expire API data even if discovery is later disabled.
                    try: self.read()
                    except Exception: pass
                self.stop.wait(60)
        self.thread=threading.Thread(target=loop,name='speaky-auto-discovery',daemon=True)
        self.thread.start()
