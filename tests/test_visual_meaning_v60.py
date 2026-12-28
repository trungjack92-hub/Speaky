import json,os,sqlite3,tempfile,threading,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import visual_meaning_v60 as v
import visual_word_building as v1
import visual_word_building_v2 as v2
import visual_landscape_v51 as wide
from test_visual_word_building_v2 import sheet,tile

def reply(data):return SimpleNamespace(status='completed',output_text=json.dumps(data))
def plan():
    return {'id':1,'decision':'replace','kind':'abstract','reason':'Show skepticism then acceptance of the plan.','mode':'sequence','method':'contrast','target_meaning':'accept a plan','direct_ok':True,'contrast_ok':True,'target_ok':True,'target_index':2,'evidence':['skeptical player standing beside the plan','same player actively adopting the plan'],'tiles':[tile('Not convinced','skepticism','arms crossed in front of tactical plan'),tile('Accept the idea','acceptance','same player places tactical marker')]}

class V60(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake'});self.env.start()
        self.reviews=0;self.renders=0;self.qas=0;self.qa_mode='reject'
        art={'version':3,'mode':'single','tiles':[{'asset':'a'*32,'label':'buy into that','vi':'tin','en':'accept'}]}
        self.old={'segments':[{'id':'1','start':0,'end':5,'text':'I buy into that.'}], 'analysis':{'vocabulary':[{'phrase':'buy into that','meaning':'tin','category':'Phrasal verb','visual_building':art,'thinking':{'difference':'keep'}}],'grammar':[{'pattern':'keep'}]},'notes':'keep'}
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            c.execute('INSERT INTO lessons VALUES(?,?,?)',('a','YouTube',json.dumps(self.old)))
            v.init(c)
            c.execute('INSERT INTO visual_shared_tiles VALUES(?,?,?,?,?,?)',('a'*32,'old','buy into that','belief','old generic chat',sheet(1,grid=(1,1))))
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def saved(self):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM lessons').fetchone()[0])
    def review(self,model,task,images):
        self.reviews+=1
        self.assertEqual(len(images),1)
        return reply({'items':[plan()]})
    def render(self,tiles):
        self.renders+=1
        return sheet(len(tiles),grid=wide.grid(len(tiles)))
    def qa(self,model,task,images):
        self.qas+=1
        self.assertEqual(len(images),2)
        if self.qa_mode=='unknown':return reply({})
        passed=self.qa_mode=='pass'
        return reply({'approved':passed,'anatomy_ok':passed,'meaning_ok':True,'comparison_ok':True,'direct_ok':True,'contrast_ok':True,'target_ok':True,'target_index':2,'visual_guess':'Skepticism compared with acceptance','evidence':['First player hesitates','Same player adopts the plan'],'reason':'Passed all checks' if passed else 'Extra arm detected'})
    def run_job(self,review=None):
        return v.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),request_review=review or self.review,request_qa=self.qa,render=self.render,backup=lambda *a:None,public_access=False)
    def test_anatomy_reject_preserve_then_replace(self):
        a=self.run_job();self.assertEqual(a['rejected'],1);self.assertEqual(a['remaining'],1);self.assertEqual(a['generated'],0)
        self.assertEqual(self.saved(),self.old)
        self.qa_mode='pass';b=self.run_job();self.assertEqual(b['remaining'],0);self.assertEqual(b['generated'],2)
        saved=self.saved();w=v1.words(saved)[0];self.assertTrue(v.reviewed(w));self.assertEqual(len(w[v1.FIELD]['tiles']),2)
        self.assertEqual(w[v.ARCHIVE][0]['visual_building'],v1.words(self.old)[0][v1.FIELD])
        self.assertEqual(saved['segments'],self.old['segments']);self.assertEqual(saved['analysis']['grammar'],self.old['analysis']['grammar'])
        self.assertEqual(w['thinking'],v1.words(self.old)[0]['thinking'])
        self.assertEqual(self.run_job()['batches'],0);self.assertEqual((self.reviews,self.renders,self.qas),(1,2,2))
        with self.db('admin') as c:self.assertIsNotNone(v1.load_asset(c,'a'*32))
        target=json.loads(json.dumps(self.old));self.assertTrue(v.propagate(saved,target));self.assertEqual(v1.words(target)[0][v1.FIELD],w[v1.FIELD])
    def test_uncertain_qa_reuses_staged_sheet(self):
        self.qa_mode='unknown';a=self.run_job();self.assertEqual(a['remaining'],1);self.assertEqual(self.saved(),self.old)
        self.qa_mode='pass';b=self.run_job();self.assertEqual(b['remaining'],0);self.assertEqual(self.renders,1)
    def test_plan_rules(self):
        w=v1.words(self.old)[0];p=plan();p['tiles']=p['tiles'][:1];p['mode']='single'
        self.assertIsNone(v.validate(p,w,True));p=plan();p['kind']='concrete';self.assertIsNone(v.validate(p,w,True))
        p=plan();p['tiles'][1]['scene']=p['tiles'][0]['scene'];self.assertIsNone(v.validate(p,w,True))
        p=plan();p['tiles'].append(tile('Put into action','implementation','team executes plan'));p['evidence'].append('Team follows the plan');p['target_index']=3;self.assertEqual(len(v.validate(p,w,True)['tiles']),3)
        self.assertFalse(v.qa_ok({'approved':True,'anatomy_ok':False,'meaning_ok':True,'comparison_ok':True,'reason':'Three hands'}))
        self.assertIsNone(v.validate({'decision':'keep','kind':'abstract','reason':'clear','anatomy_ok':True,'meaning_ok':True,'comparison_ok':True},w,True))
    def test_text_only_archives(self):
        r=self.run_job(lambda *a:reply({'items':[{'id':1,'decision':'none','kind':'text','method':'text_only','target_meaning':'accept a particular idea','evidence':[],'existing_not_direct':True,'reason':'No faithful distinct visual in this context'}]}))
        self.assertEqual(r['remaining'],0);self.assertEqual(self.renders,0)
        w=v1.words(self.saved())[0];self.assertEqual(w[v1.FIELD]['mode'],'none');self.assertTrue(w[v.ARCHIVE]);self.assertTrue(v.reviewed(w))
    def test_concrete_good_image_kept(self):
        data=json.loads(json.dumps(self.old));w=v1.words(data)[0];w['phrase']='a cup';w['category']='Key vocabulary';w[v1.FIELD]['tiles'][0]['label']='a cup'
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        r=self.run_job(lambda *a:reply({'items':[{'id':1,'decision':'keep','kind':'concrete','method':'direct','target_meaning':'a small drinking container','evidence':['A cup clearly visible'],'direct_ok':True,'contrast_ok':True,'target_ok':True,'target_index':1,'reason':'Direct clear object','anatomy_ok':True,'meaning_ok':True,'comparison_ok':True}]}))
        self.assertEqual(r['remaining'],0);self.assertEqual(self.renders,0);self.assertEqual(v1.words(self.saved())[0][v1.FIELD],w[v1.FIELD])
if __name__=='__main__':unittest.main()
