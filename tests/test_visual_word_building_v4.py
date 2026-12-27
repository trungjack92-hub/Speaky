import base64, copy, json, os, sqlite3, tempfile, threading, unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import visual_word_building as v1
import visual_word_building_v2 as v2
import visual_word_building_v4 as v4
from test_visual_word_building_v2 import tile, sheet

class V4Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake'});self.env.start()
        self.reviews=[];self.renders=[];self.fail=False;self.backups=[]
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            c.execute('CREATE TABLE public_lessons(id TEXT,owner TEXT,source_id TEXT,kind TEXT,status TEXT,data TEXT)')
            v4.init(c)
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def add(self,words):
        data={'segments':[{'id':'1','start':0,'end':5,'text':'. '.join(w['phrase'] for w in words)}],
              'analysis':{'vocabulary':words},'notes':'preserved'}
        with self.db('admin') as c:
            c.execute('INSERT INTO lessons VALUES(?,?,?)',('a','YouTube',json.dumps(data)))
            c.execute('INSERT INTO public_lessons VALUES(?,?,?,?,?,?)',('pa','admin','a','YouTube','approved',json.dumps(data)))
        return data
    def old(self,label,ident):
        t=tile(label)
        with self.db('admin') as c:
            c.execute('INSERT INTO visual_shared_tiles VALUES(?,?,?,?,?,?)',(ident,v2.tile_key(t),label,t['sense'],t['variant'],sheet(1)))
        return {k:t[k] for k in ('label','vi','en')}|{'asset':ident}
    def saved(self,table='lessons'):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM '+table).fetchone()[0])
    def request(self,model,task,images):
        self.reviews.append((task,images));result=[]
        for row in task['items']:
            item={'id':row['id'],'priority':'core','reason':'Clear meaning'}
            if row['phrase']=='flustered':
                item.update(decision='replace',mode='single',tiles=[{**tile('flustered'),'scene':'Fictional office worker looking overwhelmed and confused'}])
            else:item.update(decision='keep')
            result.append(item)
        return SimpleNamespace(status='completed',output_text=json.dumps({'items':result}))
    def render(self,tiles):
        self.renders.append(tiles)
        if self.fail:raise RuntimeError('temporary')
        return sheet(len(tiles),v4.wide.grid(len(tiles)))
    def job(self):
        return v4.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),request_review=self.request,render=self.render,backup=lambda *a:self.backups.append(a[1:]),public_access=True)
    def test_upgrade_good_tiles_duplicate_and_emotion(self):
        good={'version':3,'mode':'sequence','tiles':[self.old('a pile','a'*32),self.old('rubbish','b'*32)]}
        bad={'version':3,'mode':'single','tiles':[self.old('flustered','c'*32)]}
        duplicate={'version':3,'mode':'single','tiles':[self.old('heap','d'*32)]}
        original=self.add([{'phrase':'a pile of rubbish','meaning':'waste',v1.FIELD:good},
                  {'phrase':'I think it probably looks like a pile of rubbish','meaning':'looks bad',v1.FIELD:duplicate,'thinking':{'x':'keep'}},
                  {'phrase':'barely 18 minutes to go','meaning':'little time'},
                  {'phrase':'flustered','meaning':'overwhelmed',v1.FIELD:bad}])
        self.fail=True
        first=self.job();self.assertEqual(first['remaining'],2)
        words=v1.words(self.saved())
        self.assertEqual(words[0][v1.FIELD],good)
        self.assertEqual(words[1][v1.FIELD],duplicate)
        self.assertTrue(v1.hidden_duplicate(words[1],words))
        self.assertEqual(words[2][v1.REVIEW_FIELD]['study_form'],'barely [time] to go')
        self.assertEqual(words[2][v1.FIELD]['mode'],'none')
        self.assertEqual(words[3][v1.FIELD],bad)
        self.assertEqual(len(self.reviews[0][1]),2)
        self.fail=False;second=self.job()
        self.assertEqual((second['remaining'],second['generated'],second['batches']),(0,2,1))
        words=v1.words(self.saved())
        self.assertEqual([t['asset'] for t in words[0][v1.FIELD]['tiles'][:2]],['a'*32,'b'*32])
        self.assertEqual(words[0][v1.FIELD]['tiles'][2]['label'],'a pile of rubbish')
        self.assertNotEqual(words[3][v1.FIELD]['tiles'][0]['asset'],'c'*32)
        self.assertEqual(words[1]['thinking'],original['analysis']['vocabulary'][1]['thinking'])
        self.assertEqual(v1.words(self.saved('public_lessons')),words)
        self.assertEqual(self.saved()['notes'],'preserved')
        self.assertEqual(len(self.reviews),1)
        self.assertEqual(self.job()['batches'],0)
        with self.db('admin') as c:
            for asset in ('a','b','c','d'):self.assertIsNotNone(v1.load_asset(c,asset*32))
    def test_fresh_pile_no_review_fee(self):
        self.add([{'phrase':'a pile of rubbish','meaning':'waste'}]);out=self.job()
        self.assertEqual((out['generated'],out['batches'],out['remaining']),(3,1,0))
        self.assertEqual(len(self.reviews),0)
        self.assertEqual([x['label'] for x in self.renders[0]],['a pile','rubbish','a pile of rubbish'])
    def test_duplicate_no_false_positive_and_reappearance(self):
        target={'phrase':'a pile of rubbish','meaning':'waste'}
        wrapper={'phrase':'I think it probably looks like a pile of rubbish','meaning':'bad'}
        distinct={'phrase':'sort through a pile of rubbish','meaning':'look through trash'}
        self.assertEqual(v4.duplicate_target(wrapper,[target]),target['phrase'])
        self.assertIsNone(v4.duplicate_target(distinct,[target]))
        self.assertIsNone(v4.validate_plan({'decision':'duplicate','priority':'extra','reason':'x','duplicate_of':'nonexistent'},wrapper,False,[target]))
        self.add([target,wrapper]);self.job()
        words=v1.words(self.saved());self.assertFalse(v1.hidden_duplicate(words[1],[words[1]]))
    def test_medium_and_people_prompt(self):
        def gen(**kw):
            self.assertEqual(kw['quality'],'medium')
            self.assertIn('fictional person',kw['prompt'])
            self.assertIn('No identifiable real people',kw['prompt'])
            self.assertNotIn('or people.',kw['prompt'])
            return SimpleNamespace(data=[SimpleNamespace(b64_json=base64.b64encode(sheet(1)).decode())])
        client=SimpleNamespace(images=SimpleNamespace(generate=gen))
        with patch.dict(os.environ,{'SPEAKY_VISUAL_IMAGE_QUALITY':'low'}):
            self.assertTrue(v4.generate_batch(client,[tile('flustered')]))
