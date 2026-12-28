import ast
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import smart_clip as clip

def response(start=0,score=70,reason='Clear explanation'):
    return {'has_speech':True,'start':start,'score':score,'reason':reason}

class SmartClipTests(unittest.TestCase):
    def test_short_and_full(self):
        self.assertEqual(clip.choose(42,lambda *a:self.fail('short clip provider call'))['end'],42)
        calls=[]
        self.assertEqual(clip.choose(180,lambda a,b:(calls.append((a,b)) or response(77)))['start'],77)
        self.assertEqual(calls,[(0,180)])
    def test_long_bounded_and_absolute_offsets(self):
        calls=[]
        def ask(a,b):
            calls.append((a,b))
            return response(30,90 if a==310 else 60)
        result=clip.choose(720,ask)
        self.assertEqual(calls,[(0,100),(310,410),(620,720)])
        self.assertEqual((result['start'],result['end']),(340,400))
        self.assertEqual(result['scanned_seconds'],300)
        self.assertEqual(result['method'],'sampled')
        self.assertNotIn('score',result)
    def test_invalid_never_fakes_recommendation(self):
        for raw in (response(-1),response(41),response(True),response(17,120),{'has_speech':'yes'},response(0,40,'')):
            with self.subTest(raw=raw),self.assertRaises(clip.SmartClipError):
                clip.choose(100,lambda *a:raw)
        with self.assertRaises(clip.SmartClipError):
            clip.choose(120,lambda *a:{'has_speech':False})
        with self.assertRaises(ValueError):clip.windows(clip.MAX_DURATION+1)
    def test_no_repeat_after_provider_failure(self):
        calls=[]
        def ask(a,b):
            calls.append((a,b));raise RuntimeError('provider failed')
        with self.assertRaises(RuntimeError):clip.choose(720,ask)
        self.assertEqual(calls,[(0,100)])
    def test_cached_owner_scoped_budget(self):
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            args=dict(role='member',db_for=db,key='same-video',duration=180)
            with patch.object(clip,'MEMBER_DAILY_CALLS',1):
                a=clip.recommend(owner='a',**args,ask=lambda *a:response(20))
                b=clip.recommend(owner='a',**args,ask=lambda *a:self.fail('cache miss'))
                self.assertEqual(a['start'],b['start']);self.assertTrue(b['cached'])
                with self.assertRaises(clip.SmartClipLimit):
                    clip.recommend(owner='a',**{**args,'key':'new-video'},ask=lambda *a:self.fail('quota bypass'))
                c=clip.recommend(owner='b',**args,ask=lambda *a:response(40))
                self.assertEqual(c['start'],40)
                self.assertNotEqual(a['start'],c['start'])
                admin=clip.recommend(owner='admin',**{**args,'role':'admin','duration':720},ask=lambda *a:response(15))
                self.assertEqual(admin['end']-admin['start'],60)
    def test_concurrency_per_owner_and_global(self):
        with clip.permit('a'):
            with self.assertRaises(clip.SmartClipBusy):
                with clip.permit('a'):pass
            with clip.permit('b'):
                with self.assertRaises(clip.SmartClipBusy):
                    with clip.permit('c'):pass
        with clip.permit('a'):pass
    def test_endpoint_isolated(self):
        src=Path('main.py').read_text();tree=ast.parse(src)
        f=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='smart_clip_recommend')
        s=ast.get_source_segment(src,f)
        self.assertIn('actor_context.get()',s)
        self.assertIn('omny_media.get_asset(req.omny_asset,canonical)',s)
        self.assertIn('youtube_video_id(req.url)',s)
        self.assertIn('owner=actor.owner',s)
        self.assertNotIn('youtube_lesson(',s)
        self.assertNotIn('store_lesson(',s)
        self.assertNotIn('meaning_visual',s)
        self.assertIn("path != '/api/smart-clip'",src)

if __name__=='__main__':unittest.main()
