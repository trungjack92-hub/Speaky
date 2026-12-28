import ast,sqlite3,tempfile,time,threading,unittest
from pathlib import Path
from unittest.mock import patch
import smart_clip as clip

def response(start=0,score=70,reason='Clear explanation',more=()):
    return {'summary':'Main topic','candidates':[{'start':start,'score':score,'reason':reason},*more]}

class SmartClipTests(unittest.TestCase):
    def test_short_and_full(self):
        self.assertEqual(clip.choose(42,lambda *a:self.fail('short clip provider call'))['end'],42)
        calls=[]
        more=[{'start':0,'score':68,'reason':'Intro context'},{'start':140,'score':65,'reason':'Example'}]
        r=clip.choose(240,lambda a,b:(calls.append((a,b)) or response(77,more=more)))
        self.assertEqual(r['start'],77);self.assertEqual(calls,[(0,240)])
        self.assertEqual([a['start'] for a in r['alternatives']],[0,140])
        self.assertEqual(r['scanned_seconds'],240)
    def test_full_coverage_and_no_boundary_holes(self):
        for duration in (61,299,300,301,540,541,720,1200,clip.MAX_DURATION):
            w=clip.windows(duration)
            self.assertEqual(w[0][0],0);self.assertEqual(w[-1][1],duration)
            self.assertTrue(all(b-a<=300 for a,b in w))
            self.assertTrue(all(a2==b1-60 for (_,b1),(a2,_) in zip(w,w[1:])))
            for start in range(0,duration-59):
                self.assertTrue(any(a<=start and start+60<=b for a,b in w))
    def test_global_ranking_can_override_local_score(self):
        calls=[];tasks=[]
        def ask(a,b):
            calls.append((a,b));return response(30,99 if a==240 else 70)
        def rank(task):
            tasks.append(task)
            ids={r['start']:r['id'] for r in task['candidates']}
            return {'ids':[ids[510],ids[30],ids[270]]}
        result=clip.choose(720,ask,rank)
        self.assertEqual(calls,[(0,300),(240,540),(480,720)])
        self.assertEqual((result['start'],result['end']),(510,570))
        self.assertEqual(result['scanned_seconds'],720)
        self.assertEqual(result['audio_seconds'],840)
        self.assertEqual(result['ranking'],'global')
        self.assertEqual([r['start'] for r in result['alternatives']],[30,270])
        self.assertEqual(len(tasks[0]['windows']),3)
        self.assertNotIn('score',result)
    def test_invalid_never_fakes_recommendation(self):
        for raw in (response(-1),response(41),response(True),response(float('nan')),{'has_speech':'yes'},response('not a time')):
            with self.subTest(raw=raw),self.assertRaises(clip.SmartClipError):
                clip.choose(100,lambda *a:raw)
        with self.assertRaises(clip.SmartClipError):clip.choose(120,lambda *a:{'summary':'Silence','candidates':[]})
        with self.assertRaises(ValueError):clip.windows(clip.MAX_DURATION+1)
    def test_148_second_mixed_response_keeps_valid_ranges(self):
        raw={'summary':'Long summary '*70,'candidates':[
            {'start':'00:17.4','score':'93/100','reason':'long explanation '*80},
            {'start':95,'score':99,'reason':'outside 88-second maximum'},
            {'start':82.0,'score':87.0,'reason':'Another useful clip'},
            {'start':True,'score':95,'reason':'not a timestamp'}]}
        result=clip.choose(148,lambda *a:raw)
        self.assertEqual((result['start'],result['end']),(17,77))
        self.assertEqual(result['alternatives'][0]['start'],82)
        self.assertLessEqual(len(result['reason']),240)
        self.assertEqual(result['scanned_seconds'],148)
    def test_missing_optional_metadata_does_not_invent_score_or_time(self):
        row=clip.window_rows({'candidates':[{'start':'20s'}, {'start':87,'score':'not scored','reason':''}]},(0,148))
        self.assertEqual(row['candidates'][0]['start'],20)
        self.assertEqual(row['candidates'][0]['score'],-1)
        self.assertEqual(row['candidates'][0]['reason'],'')
        self.assertEqual(row['summary'],'')
        self.assertEqual(clip.window_rows(clip.pack_window(row),(0,148)),row)
        with self.assertRaises(clip.SmartClipError) as error:
            clip.choose(148,lambda *a:response(89))
        self.assertEqual(error.exception.code,'SC_BAD_TIMESTAMPS')
    def test_recover_once_and_reuse_normalized_cache(self):
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            args=dict(owner='a',role='member',db_for=db,key='repair',duration=148)
            calls=[]
            result=clip.recommend(**args,ask=lambda a,b:(calls.append('rich') or response(148)),
                recover=lambda a,b:(calls.append('simple') or {'starts':[21,87,120]}))
            self.assertEqual(calls,['rich','simple'])
            self.assertEqual(result['start'],21)
            self.assertEqual(result['alternatives'][0]['start'],87)
            self.assertTrue(clip.recommend(**args,ask=lambda *a:self.fail('cache missed'))['cached'])
            with db('a') as conn:self.assertEqual(conn.execute('SELECT calls FROM smart_clip_usage_v1').fetchone()[0],2)
    def test_empty_single_window_recovery_not_looped(self):
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            args=dict(owner='a',role='admin',db_for=db,key='silence',duration=148)
            calls=[]
            with self.assertRaises(clip.SmartClipError) as e:
                clip.recommend(**args,ask=lambda *a:{'summary':'Silence','candidates':[]},
                    recover=lambda *a:(calls.append(1) or {'starts':[]}))
            self.assertEqual(e.exception.code,'SC_NO_SPEECH')
            with self.assertRaises(clip.SmartClipError):
                clip.recommend(**args,ask=lambda *a:self.fail('cached review missed'),recover=lambda *a:self.fail('already attempted recovery'))
            self.assertEqual(calls,[1])
    def test_invalid_global_ranking_falls_back_without_second_call(self):
        calls=[]
        result=clip.choose(720,lambda *a:response(10),lambda task:(calls.append(task) or {'ids':[999]}))
        self.assertEqual(result['ranking'],'local_scores');self.assertEqual(len(calls),1)
        self.assertEqual(len(result['alternatives']),2)
    def test_cached_owner_scoped_budget(self):
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            args=dict(role='member',db_for=db,key='same-video',duration=180)
            with patch.object(clip,'MEMBER_DAILY_CALLS',1):
                a=clip.recommend(owner='a',**args,ask=lambda *a:response(20))
                b=clip.recommend(owner='a',**args,ask=lambda *a:self.fail('cache miss'))
                self.assertEqual(a['start'],b['start']);self.assertTrue(b['cached'])
                with self.assertRaises(clip.SmartClipLimit):clip.recommend(owner='a',**{**args,'key':'new-video'},ask=lambda *a:self.fail('quota bypass'))
                c=clip.recommend(owner='b',**args,ask=lambda *a:response(40))
                self.assertNotEqual(a['start'],c['start'])
    def test_interruption_resumes_only_unreviewed_windows(self):
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            args=dict(owner='a',role='member',db_for=db,key='long-video',duration=720)
            calls=[]
            def fail_second(a,b):
                calls.append(a)
                if a==240:raise RuntimeError('provider failed')
                return response(20)
            with self.assertRaises(RuntimeError):clip.recommend(**args,ask=fail_second)
            self.assertEqual(calls,[0,240])
            calls.clear()
            result=clip.recommend(**args,ask=lambda a,b:(calls.append(a) or response(20)))
            self.assertEqual(calls,[240,480]);self.assertEqual(result['scanned_seconds'],720)
            self.assertEqual(len(result['alternatives']),2)
    def test_quota_preflight_no_partial_media_spend(self):
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            with patch.object(clip,'MEMBER_DAILY_CALLS',2),self.assertRaises(clip.SmartClipLimit):
                clip.recommend(owner='a',role='member',db_for=db,key='long',duration=720,ask=lambda *a:self.fail('should not partially scan'))
    def test_concurrency_and_job_owner_isolation(self):
        with clip.permit('a'):
            with self.assertRaises(clip.SmartClipBusy):
                with clip.permit('a'):pass
            with clip.permit('b'):
                with self.assertRaises(clip.SmartClipBusy):
                    with clip.permit('c'):pass
        jobs=clip.Jobs();block=threading.Event()
        def run(progress):
            progress(300,720,'scanning');block.wait(2);return {'done':True}
        job=jobs.start(owner='a',key='key',duration=720,run=run)['job_id']
        try:
            self.assertIsNone(jobs.status('b',job))
            self.assertEqual(jobs.start(owner='a',key='key',duration=720,run=run)['job_id'],job)
            self.assertEqual(jobs.status('a',job)['status'],'running')
        finally:block.set()
        for _ in range(100):
            if jobs.status('a',job)['status']=='complete':break
            time.sleep(.01)
        self.assertEqual(jobs.status('a',job)['result'],{'done':True})
    def test_cancel_only_owner_and_no_more_provider_calls(self):
        jobs=clip.Jobs();ready=threading.Event();release=threading.Event()
        def run(progress):
            ready.set();release.wait(2);progress(0,720,'scanning')
            self.fail('cancel did not stop worker')
        job=jobs.start(owner='a',key='cancel',duration=720,run=run)['job_id']
        try:
            self.assertTrue(ready.wait(2));self.assertFalse(jobs.cancel('b',job))
            self.assertTrue(jobs.cancel('a',job))
        finally:release.set()
        for _ in range(100):
            if jobs.status('a',job)['status']=='cancelled':break
            time.sleep(.01)
        self.assertEqual(jobs.status('a',job)['status'],'cancelled')
        with tempfile.TemporaryDirectory() as root:
            def db(owner):return sqlite3.connect(Path(root)/owner)
            calls=[]
            def stop(reviewed,total,phase):
                if reviewed>=300:raise clip.SmartClipCancelled()
            args=dict(owner='a',role='admin',db_for=db,key='cancel-window',duration=720)
            with self.assertRaises(clip.SmartClipCancelled):
                clip.recommend(**args,ask=lambda a,b:(calls.append(a) or response(10)),progress=stop)
            self.assertEqual(calls,[0])
            calls.clear()
            clip.recommend(**args,ask=lambda a,b:(calls.append(a) or response(10)))
            self.assertEqual(calls,[240,480])
    def test_endpoint_isolated(self):
        src=Path('main.py').read_text();tree=ast.parse(src)
        f=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='smart_clip_recommend')
        s=ast.get_source_segment(src,f)
        self.assertIn('actor_context.get()',s)
        self.assertIn('omny_media.get_asset(req.omny_asset,canonical)',s)
        self.assertIn('youtube_video_id(req.url)',s)
        self.assertIn('owner=actor.owner',s)
        self.assertIn('_smart_clip_jobs.start',s)
        self.assertNotIn('youtube_lesson(',s);self.assertNotIn('store_lesson(',s);self.assertNotIn('meaning_visual',s)
        self.assertIn("path != '/api/smart-clip'",src)
        self.assertIn('with closing(db_for(owner)) as conn,conn:',src)

if __name__=='__main__':unittest.main()
