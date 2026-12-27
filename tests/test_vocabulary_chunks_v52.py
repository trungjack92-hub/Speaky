import copy,json,sqlite3,tempfile,threading,unittest,os
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
import vocabulary_chunks_v52 as chunks
import vocabulary_quality_v42 as quality
import visual_landscape_v51 as wide
import visual_word_building as visual

PHRASE='fundamental breakthrough needed to make life multiplanetary'
def ground(entries,cues,limit=None):
    source=' '+chunks.norm(' '.join(c['text'] for c in cues))+' '
    return [w for w in entries if ' '+chunks.norm(w['phrase'])+' ' in source]
def lesson(phrase=PHRASE):
    return {'segments':[{'text':phrase,'start':0,'end':10}],'analysis':{'vocabulary':[{'phrase':phrase,'meaning':'original meaning','thinking':{'original':'untouched'},'topic_group':'Space','topic_group_order':1,'topic_priority':'core','topic_classification_version':2,'topic_category':'Collocation'}]},'notes':'keep'}

class ChunkTests(unittest.TestCase):
    def test_fixed_split_and_propagation(self):
        original=lesson();data=copy.deepcopy(original);w=chunks.words(data)[0]
        self.assertEqual(chunks.pending([w]),1)
        plan=chunks.validate(chunks.fixed(w,'vi'),w,[w],data['segments'],ground)
        self.assertTrue(chunks.apply(data,{quality.signature(w):plan}))
        entries=chunks.words(data)
        self.assertEqual([x['phrase'] for x in entries],[PHRASE,'fundamental breakthrough','life multiplanetary'])
        self.assertTrue(chunks.displayed_parent(entries[0],entries))
        self.assertEqual(entries[0]['thinking'],chunks.words(original)[0]['thinking'])
        self.assertEqual(entries[2]['study_form'],'make life multiplanetary')
        self.assertEqual(entries[2][chunks.SOURCE]['phrase'],PHRASE)
        self.assertTrue(quality.reviewed(entries[1]))
        self.assertEqual(chunks.pending(entries),0)
        self.assertTrue(chunks.propagate(data,original))
        self.assertEqual(data,original)
        self.assertFalse(chunks.propagate(data,original))
        for child in entries[1:]:
            self.assertEqual(wide.fixed_plan(child)['decision'],'replace')
    def test_validation_preserve_and_no_invention(self):
        data=lesson();w=chunks.words(data)[0];raw=chunks.fixed(w,'en')
        raw['children'][0]['phrase']='fundamental innovation'
        self.assertIsNone(chunks.validate(raw,w,[w],data['segments'],ground))
        raw=chunks.fixed(w,'en');raw['children'][1]['phrase']='needed to make life multiplanetary'
        raw['children'][0]['phrase']='fundamental breakthrough needed to make'
        self.assertIsNone(chunks.validate(raw,w,[w],data['segments'],ground))
        self.assertIsNone(chunks.validate(chunks.fixed(w,'en'),w,[w],[{'text':'other text'}],ground))
        w[visual.FIELD]={'version':3,'mode':'single','tiles':[{'asset':'a'*32}]}
        self.assertFalse(chunks.candidate(w,[w]))
    def test_retry_and_publication(self):
        a=lesson();b=lesson('we had to get the project off the ground')
        a['analysis']['vocabulary']+=b['analysis']['vocabulary'];a['segments']+=b['segments']
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'db'
            def db(_):return sqlite3.connect(path)
            with db('admin') as c:
                c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
                c.execute('CREATE TABLE public_lessons(id TEXT,owner TEXT,source_id TEXT,kind TEXT,status TEXT,data TEXT)')
                c.execute('INSERT INTO lessons VALUES(?,?,?)',('a','YouTube',json.dumps(a)))
                c.execute('INSERT INTO public_lessons VALUES(?,?,?,?,?,?)',('p','admin','a','YouTube','approved',json.dumps(a)))
            calls=[]
            def request(model,guide,task):
                calls.append(task)
                if len(calls)==1:raise RuntimeError('temporary')
                return SimpleNamespace(status='completed',output_text=json.dumps({'items':[{'id':1,'decision':'split','children':[{'phrase':'off the ground','meaning':'started','category':'Idiom'}]}]}))
            def run():return chunks.upgrade('a','en',db_for=db,lock=threading.Lock(),request_json=request,ground=ground,backup=lambda *args:None,public_access=True)
            with patch.dict(os.environ,{'OPENAI_API_KEY':'fake'}):
                self.assertEqual(run()['remaining'],1)
                self.assertEqual(run()['remaining'],0)
                self.assertFalse(run()['changed'])
            with db('admin') as c:
                saved=json.loads(c.execute('SELECT data FROM lessons').fetchone()[0]);public=json.loads(c.execute('SELECT data FROM public_lessons').fetchone()[0])
            self.assertEqual(saved,public)
            self.assertEqual(saved['segments'],a['segments'])
            self.assertEqual(saved['notes'],'keep')
            self.assertIn('off the ground',[w['phrase'] for w in chunks.words(saved)])
