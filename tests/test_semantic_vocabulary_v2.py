import copy,json,os,sqlite3,tempfile,threading,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from semantic_vocabulary_v2 import upgrade,words,ready,prepare_initial,missing,propagate,is_extra
import lesson_versions

class SemanticV2Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'});self.env.start()
        self.cues=[{'id':'1','start':0,'end':5,'text':'Looks stunning. Be bold. With barely 18 minutes to go. The crust is crisp.'}]
        # Already grouped under V1, and intentionally wrong. Personal fields must survive.
        self.old={'segments':self.cues,'clip_start':0,'clip_end':5,'_speaky_verified_data_version':'000000003','notes':'keep',
          'analysis':{'overview':{'summary':'Pie','takeaway':'Review'},'grammar':[],'segment_translations':[{'id':'1','translation':'Bánh'}],
           'vocabulary':[{'phrase':'Be bold','category':'Câu mệnh lệnh','topic_group':'Food','meaning':'keep','thinking':{'ordinary':'Be brave','difference':'keep'}},
             {'phrase':'Looks stunning','topic_group':'Food','meaning':'keep'},
             {'phrase':'barely 18 minutes to go','topic_group':'Time','meaning':'keep'},
             {'phrase':'With barely 18 minutes to go','topic_group':'Time','meaning':'keep'}]}}
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons (id TEXT, kind TEXT, data TEXT)')
            c.execute('INSERT INTO lessons VALUES (?,?,?)',('x','YouTube',json.dumps(self.old)))
            c.execute('CREATE TABLE public_lessons (id TEXT, owner TEXT, source_id TEXT, kind TEXT, data TEXT)')
            c.execute('INSERT INTO public_lessons VALUES (?,?,?,?,?)',('p','admin','x','YouTube',json.dumps(self.old)))
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def ground(self,entries,cues,limit=None):return [w for w in entries if w['phrase'].casefold() in cues[0]['text'].casefold()]
    def args(self,request):
        return dict(db_for=self.db,lock=threading.Lock(),ground=self.ground,request_json=request,thinking_guide='',thinking_shape='',backup=lambda *a:None,public_access=True)
    def read(self,table='lessons'):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM '+table).fetchone()[0])
    def test_reclassify_already_grouped_then_no_ai(self):
        calls=[]
        def request(model,instructions,task):
            calls.append(task)
            if len(calls)==1:
                self.assertEqual(len(task['existing']),4)
                result={'groups':[{'id':10,'label':'Đánh giá món ăn'},{'id':20,'label':'Áp lực'},{'id':30,'label':'Khích lệ'}],
                'assignments':[{'id':1,'group_id':30,'priority':'core','category':'Spoken expression'},
                               {'id':2,'group_id':10,'priority':'core','category':'Collocation'},
                               {'id':3,'group_id':20,'priority':'core','category':'Collocation'}],
                'vocabulary':[{'phrase':'The crust is crisp','meaning':'vỏ giòn','group_id':10,'category':'Spoken expression'},{'phrase':'invented','meaning':'no','group_id':10,'category':'Collocation'}]}
            else:
                self.assertEqual([x['id'] for x in task['existing']],[4])
                result={'assignments':[{'id':'4','group_id':'20','priority':'core','category':'Collocation'}]}
            return SimpleNamespace(status='completed',output_text=json.dumps(result))
        before=lesson_versions.inspect_video('x',self.old,self.ground,lambda t,p:True)
        self.assertEqual(before['topics_pending'],4);self.assertEqual(before['data_version'],'000000003')
        self.assertFalse(before['ready'])
        result=upgrade('x','vi',**self.args(request))
        self.assertEqual(result['remaining'],0);self.assertEqual(result['added'],1)
        saved=self.read();entries=words(saved)
        self.assertEqual(entries[0]['topic_group'],'Khích lệ')
        self.assertEqual(entries[0]['topic_group_order'],3)
        self.assertEqual(entries[0]['topic_category'],'Spoken expression')
        self.assertEqual(entries[0]['category'],'Câu mệnh lệnh')
        self.assertEqual(entries[0]['thinking'],words(self.old)[0]['thinking'])
        self.assertTrue(is_extra(entries[2]))
        self.assertFalse(is_extra(entries[3]))
        self.assertEqual(saved['notes'],'keep');self.assertEqual(saved['segments'],self.cues)
        self.assertEqual(words(self.read('public_lessons')),entries)
        self.assertTrue(ready(entries))
        self.assertFalse(upgrade('x','vi',**self.args(request))['changed'])
        self.assertEqual(len(calls),2)
        info=lesson_versions.inspect_video('x',saved,self.ground,lambda t,p:True)
        self.assertFalse(info['ready'])
        self.assertGreater(info['visual_pending'],0)
        self.assertEqual(info['components']['vocabulary_topics']['target'],'000000004')
        self.assertFalse(lesson_versions.stamp_if_ready(saved,info))
        self.assertEqual(lesson_versions.stored_version(saved),'000000003')
        imported=copy.deepcopy(self.old);imported['notes']='personal'
        self.assertTrue(propagate(saved,imported));self.assertEqual(imported['notes'],'personal')
        self.assertFalse(propagate(saved,imported))
    def test_incomplete_plan_is_atomic(self):
        response={'groups':[{'id':1,'label':'Food'}],'assignments':[{'id':1,'group_id':1,'priority':'core','category':'Collocation'}]}
        def request(*a):return SimpleNamespace(status='completed',output_text=json.dumps(response))
        with self.assertRaises(Exception):upgrade('x','vi',**self.args(request))
        self.assertEqual(self.read(),self.old)
        self.assertEqual(self.read('public_lessons'),self.old)
    def test_initial_validated_without_ai_marker(self):
        row={'phrase':'Looks stunning','category':'Collocation','topic_group':'Food','topic_group_order':1,'topic_priority':'core'}
        self.assertTrue(ready(prepare_initial([row])))
        bad={**row,'topic_group':'Encouragement'}
        self.assertEqual(missing(prepare_initial([row,bad])),2)
        self.assertFalse(ready(prepare_initial([{'phrase':'Be bold','topic_classification_version':2}])))
    def test_same_caption_guard(self):
        self.assertFalse(propagate(self.old,{'segments':[]}))

if __name__=='__main__':unittest.main()
