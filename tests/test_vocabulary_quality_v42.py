import json,os,sqlite3,tempfile,threading,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import vocabulary_quality_v42 as q
import visual_word_building as v1
import visual_word_building_v4 as v4
from test_visual_word_building_v2 import sheet

class QualityV42Test(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake'});self.env.start()
        self.calls=[];self.backups=[]
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            c.execute('CREATE TABLE public_lessons(id TEXT,owner TEXT,source_id TEXT,kind TEXT,status TEXT,data TEXT)')
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def add(self,words):
        data={'segments':[{'id':'1','start':0,'end':5,'text':'. '.join(w['phrase'] for w in words)}],
              'analysis':{'vocabulary':words,'grammar':[{'pattern':'unchanged'}]},'notes':'keep'}
        with self.db('admin') as c:
            c.execute('INSERT INTO lessons VALUES(?,?,?)',('a','YouTube',json.dumps(data)))
            c.execute('INSERT INTO public_lessons VALUES(?,?,?,?,?,?)',('pa','admin','a','YouTube','approved',json.dumps(data)))
        return data
    def saved(self,table='lessons'):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM '+table).fetchone()[0])
    def request(self,model,guide,task):
        self.calls.append(task)
        return SimpleNamespace(status='completed',output_text=json.dumps({'items':[
            {'id':r['id'],'reuse':90,'natural_expression':90,'topic_relevance':70,'new_learning':80,'routine':r['phrase']=='How are you?','reason':'Learning value review'}
            for r in task['items']]}))
    def job(self,request=None):
        return q.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),request_json=request or self.request,backup=lambda *a:self.backups.append(a[1:]),public_access=True)
    def test_rules_score_and_preservation(self):
        old={'version':3,'mode':'single','tiles':[{'asset':'a'*32,'label':'stunning','vi':'đẹp','en':'beautiful'}]}
        w={'phrase':'looks stunning','meaning':'beautiful',v1.FIELD:old,'thinking':{'ordinary':'looks good'}}
        w[v1.REVIEW_FIELD]={'version':4,'priority':'core','reason':'good','descriptor_hash':v1.visual_digest(w)}
        words=[w,{'phrase':'What does that sound like to you?','meaning':'routine',v1.FIELD:old},
                  {'phrase':'What do you think this pie looks like?','meaning':'routine'},
                  {'phrase':'Can you hear that on top?','meaning':'routine'},
                  {'phrase':'What the hell is going on?','meaning':'routine'},
                  {'phrase':'What are you getting at?','meaning':'idiom'},
                  {'phrase':'How are you?','meaning':'greeting'}]
        original=self.add(words)
        result=self.job();self.assertEqual(result['remaining'],0)
        saved=q.words(self.saved())
        self.assertEqual([q.hidden(w) for w in saved],[False,True,True,True,True,False,True])
        self.assertEqual(len(self.calls),1);self.assertEqual(len(self.calls[0]['items']),2)
        self.assertEqual(saved[0][v1.FIELD],old);self.assertEqual(saved[1][v1.FIELD],old)
        self.assertEqual(self.saved()['segments'],original['segments']);self.assertEqual(self.saved()['analysis']['grammar'],original['analysis']['grammar'])
        self.assertEqual(q.words(self.saved('public_lessons')),saved)
        self.assertEqual(self.job()['remaining'],0);self.assertEqual(len(self.calls),1)
    def test_partial_and_gate(self):
        self.add([{'phrase':'How are you?','meaning':'greeting'},{'phrase':'distinct idiom','meaning':'phrase'}])
        self.job(lambda *a:SimpleNamespace(status='completed',output_text='{"items":[]}'))
        calls=[]
        result=v4.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),request_review=lambda *a:calls.append(a),render=lambda *a:sheet(1),
                backup=lambda *a:None,public_access=True,quality_gate=True)
        self.assertEqual(result['remaining'],2);self.assertEqual(calls,[]);self.assertEqual(result['batches'],0)
        self.job();self.assertEqual(q.pending(q.words(self.saved())),0)
    def test_scores_weighted(self):
        self.assertIsNone(q.validate({'reuse':101,'routine':False}))
        good=q.validate({'reuse':100,'natural_expression':100,'topic_relevance':0,'new_learning':0,'routine':False,'reason':'reusable'})
        self.assertEqual(good['score'],60);self.assertEqual(good['decision'],'keep')
        bad=q.validate({'reuse':90,'natural_expression':90,'topic_relevance':90,'new_learning':90,'routine':True,'reason':'routine'})
        self.assertEqual(bad['decision'],'hide')
