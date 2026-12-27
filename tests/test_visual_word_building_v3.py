import unittest, json, threading, tempfile, sqlite3, os
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
import visual_word_building as v1
import visual_word_building_v2 as v2
import visual_word_building_v3 as v3
from test_visual_word_building_v2 import tile,sheet

class V3Test(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake'});self.env.start()
        self.reviews=[];self.renders=[];self.fail=False
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            v3.init(c)
    def tearDown(self): self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def add(self,words):
        data={'segments':[{'id':'1','start':0,'end':5,'text':'. '.join(w['phrase'] for w in words)}],
              'analysis':{'vocabulary':words},'notes':'preserved'}
        with self.db('admin') as c:c.execute('INSERT INTO lessons VALUES(?,?,?)',('a','YouTube',json.dumps(data)))
    def old(self,label,ident):
        t=tile(label)
        with self.db('admin') as c:
            c.execute('INSERT INTO visual_shared_tiles VALUES(?,?,?,?,?,?)',(ident,v2.tile_key(t),label,t['sense'],t['variant'],sheet(1)))
        return {k:t[k] for k in ('label','vi','en')}|{'asset':ident}
    def saved(self):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM lessons').fetchone()[0])
    def request(self,model,task,images):
        self.reviews.append((task,images))
        result=[]
        for row in task['items']:
            item={'id':row['id'],'priority':'core','reason':'Clear meaning'}
            if row['phrase']=='pile of rubbish':item.update(decision='keep')
            else:item.update(decision='replace',mode='sequence',tiles=[{'old_tile':1},tile('patch')])
            result.append(item)
        return SimpleNamespace(status='completed',output_text=json.dumps({'items':result}))
    def render(self,tiles):
        self.renders.append(tiles)
        if self.fail:raise RuntimeError('temporary')
        return sheet(len(tiles))
    def job(self):
        return v3.upgrade('a','vi',db_for=self.db,lock=threading.Lock(),request_review=self.request,render=self.render,backup=lambda *a:None,public_access=False)
    def test_review_repair_retry(self):
        good={'version':2,'mode':'sequence','tiles':[self.old('pile','a'*32),self.old('rubbish','b'*32)]}
        bad={'version':2,'mode':'sequence','tiles':[self.old('soggy','c'*32),self.old('not a','d'*32)]}
        self.add([{'phrase':'pile of rubbish','meaning':'waste',v1.FIELD:good},
                  {'phrase':"There's not a soggy patch on there",'meaning':'dry',v1.FIELD:bad},
                  {'phrase':"What does that sound like to you?",'meaning':'question'},
                  {'phrase':"it looks as delicious as Frank's",'meaning':'comparison'}])
        self.fail=True
        first=self.job()
        self.assertEqual(first['remaining'],1)
        words=v1.words(self.saved());self.assertEqual(words[0][v1.FIELD],good);self.assertEqual(words[1][v1.FIELD],bad)
        self.assertEqual(words[2][v1.FIELD]['mode'],'none');self.assertEqual(words[3][v1.REVIEW_FIELD]['priority'],'extra')
        self.assertEqual(len(self.reviews[0][1]),2)
        self.fail=False;second=self.job()
        self.assertEqual((second['remaining'],second['generated'],second['batches']),(0,1,1))
        words=v1.words(self.saved());self.assertEqual(words[1][v1.FIELD]['tiles'][0]['asset'],'c'*32)
        self.assertEqual(words[1][v1.FIELD]['tiles'][1]['label'],'patch')
        self.assertEqual(len(self.reviews),1);self.assertEqual(self.job()['batches'],0);self.assertEqual(len(self.renders),2)
        with self.db('admin') as c:self.assertIsNotNone(v1.load_asset(c,'d'*32))
        self.assertEqual(self.saved()['notes'],'preserved')
    def test_forced_tokens(self):
        for phrase,labels in [('looks stunning',['looks','stunning']),('good and crusty',['good and','crusty']),('not a soggy patch',['not a','soggy patch'])]:
            plan={'decision':'replace','priority':'core','reason':'x','mode':'sequence','tiles':[tile(x) for x in labels]}
            self.assertIsNone(v3.validate_plan(plan,{'phrase':phrase},False))
        plan={'decision':'replace','priority':'core','reason':'x','mode':'single','tiles':[tile('stunning')]}
        self.assertIsNotNone(v3.validate_plan(plan,{'phrase':'looks stunning'},False))
