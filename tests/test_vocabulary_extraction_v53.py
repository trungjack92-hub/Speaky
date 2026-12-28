import json,os,sqlite3,tempfile,threading,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import vocabulary_extraction_v53 as e
import lesson_versions
import visual_word_building_v4 as visual
import vocabulary_quality_v42 as q

class ExtractionTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake'});self.env.start()
        self.calls=[];self.backups=[]
        meta={'topic_group':'Sport','topic_group_order':1,'topic_priority':'core','topic_category':'Collocation','topic_classification_version':2}
        self.art={'version':3,'mode':'single','tiles':[{'asset':'a'*32,'label':'momentum','vi':'đà','en':'momentum'}]}
        w={'phrase':'build momentum','meaning':'đà',**meta,'visual_building':self.art,'thinking':{'ordinary':'make progress','difference':'keep'}}
        w[q.FIELD]={'version':1,'signature':q.signature(w),'decision':'hide','score':30}
        self.old={'youtube_id':'abcdefghijk','clip_start':0,'clip_end':300,'segments':[
            {'id':'a','start':0,'end':150,'text':'build momentum take responsibility overcome setbacks. '+'The team is making progress in the league. '*20},
            {'id':'b','start':150,'end':300,'text':'bounce back raise the bar. '+'The team needs to work together on the pitch. '*20}],
            'transcript':'retained','analysis':{'vocabulary':[w],'grammar':[{'pattern':'unchanged'}],'overview':{'summary':'keep','takeaway':'keep'}},'notes':'retained'}
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            c.execute('INSERT INTO lessons VALUES(?,?,?)',('a','YouTube',json.dumps(self.old)))
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def saved(self):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM lessons').fetchone()[0])
    @staticmethod
    def ground(entries,cues,limit=None):
        return [w for w in entries if any(w['phrase'].casefold() in s['text'].casefold() for s in cues if not s.get('uncertain'))]
    def request(self,model,prompt,task):
        self.calls.append(task)
        rows=[{'phrase':p,'meaning':'nghĩa','category':'Collocation','topic_group':'Sport'} for p in ('build momentum','take responsibility','bounce back','made up phrase')]
        return SimpleNamespace(status='completed',output_text=json.dumps({'vocabulary':rows,'exhausted':True}))
    def run_job(self,request=None):
        return e.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),ground=self.ground,request_json=request or self.request,thinking_guide='',thinking_shape='',backup=lambda *a:self.backups.append(a))
    def test_additive_full_scan_and_partial_retry(self):
        self.assertEqual(e.target(self.old),25)
        self.assertEqual(e.display_count(self.old),1)
        result=self.run_job();self.assertEqual(result['added'],2);self.assertGreater(result['remaining'],0)
        self.assertEqual(len(self.calls[0]['captions']),2)
        saved=self.saved();self.assertEqual(saved['analysis']['vocabulary'][0],self.old['analysis']['vocabulary'][0])
        self.assertEqual([w['phrase'] for w in saved['analysis']['vocabulary']],['build momentum','take responsibility','bounce back'])
        for k in ['segments','transcript','notes']:self.assertEqual(saved[k],self.old[k])
        self.assertEqual(saved['analysis']['grammar'],self.old['analysis']['grammar'])
        self.assertEqual(saved['analysis']['overview'],self.old['analysis']['overview'])
        def complete(*args):
            self.calls.append(args[-1])
            return SimpleNamespace(status='completed',output_text=json.dumps({'vocabulary':[{'phrase':'raise the bar','meaning':'nâng chuẩn','category':'Idiom','topic_group':'Sport'}],'exhausted':True}))
        self.assertEqual(self.run_job(complete)['remaining'],0)
        self.assertEqual(self.run_job()['added'],0)
        self.assertEqual(len(self.calls),2)
        self.assertEqual(e.display_count(self.saved()),4)
        self.assertEqual(self.saved()['analysis']['vocabulary'][0]['visual_building'],self.art)
    def test_bad_json_retains_data_and_stays_pending(self):
        result=self.run_job(lambda *a:SimpleNamespace(status='incomplete',output_text='{'))
        self.assertEqual(self.saved(),self.old);self.assertGreater(result['remaining'],0)
        self.assertFalse(result['changed'])
    def test_old_art_skipped_without_image_requests(self):
        calls=[]
        out=visual.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),request_review=lambda *a:calls.append(a),render=lambda *a:calls.append(a),backup=lambda *a:None,public_access=False,preserve_existing=True)
        self.assertEqual(calls,[]);self.assertEqual(out['remaining'],0)
        self.assertEqual(self.saved(),self.old)
    def test_readiness_and_backup(self):
        info=lesson_versions.inspect_video('a',self.old,self.ground,lambda *a:True)
        self.assertEqual(info['extraction_pending'],24)
        self.assertEqual(info['quality_pending'],0)
        self.assertEqual(info['visual_pending'],0)
        with self.db('admin') as c:
            e.backup_before_upgrade(c,'a',json.dumps(self.old),False)
            e.backup_before_upgrade(c,'a','new',False)
            self.assertEqual(json.loads(c.execute('SELECT data FROM smart_upgrade_backups').fetchone()[0]),self.old)
if __name__=='__main__':unittest.main()
