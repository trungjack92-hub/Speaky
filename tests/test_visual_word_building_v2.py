import base64
import copy
import io
import json
import os
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from PIL import Image,ImageDraw
import visual_word_building as v1
import visual_word_building_v2 as v2
import lesson_versions

def tile(label,sense=None,variant=None):
    return {'label':label,'vi':'nghĩa '+label,'en':sense or label,'sense':sense or label,
            'variant':variant or 'object '+label,'scene':'a distinct object '+label}

def sheet(n,grid=None):
    cols,rows=grid or v2.layout(n)
    im=Image.new('RGB',(1536,1024),'white')
    draw=ImageDraw.Draw(im)
    for i in range(n):
        x,y=i%cols,i//cols
        a,b=1536*x//cols+5,1024*y//rows+5
        c,d=1536*(x+1)//cols-5,1024*(y+1)//rows-5
        draw.rectangle((a,b,c,d),fill=(50+i*15,90,120))
        draw.ellipse((a+28,b+28,c-28,d-28),fill=(180,120+i*8,60))
    out=io.BytesIO();im.save(out,format='PNG');return out.getvalue()

class VisualV2Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)/'db'
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'fake-key'});self.env.start()
        self.calls=[];self.images=[];self.fail_at=None
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            c.execute('CREATE TABLE public_lessons(id TEXT,owner TEXT,source_id TEXT,kind TEXT,status TEXT,data TEXT)')
    def tearDown(self):self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def lesson(self,key,phrases):
        data={'segments':[{'id':'1','start':0,'end':5,'text':'. '.join(phrases)}],
              'clip_start':0,'clip_end':5,'notes':'keep','_speaky_verified_data_version':'000000004',
              'analysis':{'vocabulary':[{'phrase':p,'meaning':'keep','thinking':{'ordinary':'plain','difference':'keep'}} for p in phrases],
                          'grammar':[],'overview':{'summary':'x','takeaway':'y'},'segment_translations':[{'id':'1','translation':'x'}]}}
        with self.db('admin') as c:
            c.execute('INSERT INTO lessons VALUES(?,?,?)',(key,'YouTube',json.dumps(data)))
            c.execute('INSERT INTO public_lessons VALUES(?,?,?,?,?,?)',('p'+key,'admin',key,'YouTube','approved',json.dumps(data)))
        return data
    def request(self,model,guide,task):
        self.calls.append(task)
        rows=[]
        for row in task['items']:
            p=row['phrase']
            if p=='same pile':
                tiles=[tile('pile','heap of objects','stack of boxes'),tile('rubbish','discarded waste','discarded paper')]
            elif p=='software patch':
                tiles=[tile('patch','software update','computer update'),tile('software')]
            elif p=='food patch':
                tiles=[tile('patch','localized area on pastry','wet pastry spot'),tile('pastry')]
            else:
                tiles=[tile(p+' '+str(i)) for i in range(3)]
            rows.append({'id':row['id'],'mode':'sequence','tiles':tiles})
        return SimpleNamespace(status='completed',output_text=json.dumps({'items':rows}))
    def render(self,tiles):
        self.images.append(tiles)
        if self.fail_at==len(self.images):raise RuntimeError('temporary provider error')
        return sheet(len(tiles))
    def run_job(self,key):
        return v2.upgrade(key,'vi',db_for=self.db,lock=threading.Lock(),request_json=self.request,render=self.render,backup=lambda *a:None,public_access=True)
    def saved(self,key,table='lessons'):
        with self.db('admin') as c:
            return json.loads(c.execute('SELECT data FROM '+table+' WHERE id=?',(key,)).fetchone()[0])
    def test_batch_retry_no_recreate(self):
        original=self.lesson('a',['phrase '+str(i) for i in range(4)])
        self.fail_at=2
        first=self.run_job('a')
        self.assertEqual((first['batches'],first['generated'],first['remaining']),(2,9,1))
        previous=self.saved('a')
        prior_tiles=copy.deepcopy(v1.words(previous)[:3])
        self.fail_at=None
        second=self.run_job('a')
        self.assertEqual((second['batches'],second['generated'],second['remaining']),(1,3,0))
        self.assertEqual(len(self.calls),1)
        saved=self.saved('a')
        self.assertEqual(v1.words(saved)[:3],prior_tiles)
        self.assertEqual(saved['notes'],original['notes'])
        self.assertEqual(saved['segments'],original['segments'])
        self.assertEqual(v1.words(saved)[3]['thinking'],v1.words(original)[3]['thinking'])
        self.assertEqual(v1.words(self.saved('pa','public_lessons')),v1.words(saved))
        self.assertEqual(self.run_job('a')['batches'],0)
        self.assertEqual(len(self.images),3)
    def test_shared_tiles_different_senses(self):
        self.lesson('a',['same pile','software patch'])
        output=self.run_job('a')
        self.assertEqual((output['batches'],output['generated']),(1,4))
        first=v1.words(self.saved('a'))[0][v1.FIELD]['tiles'][0]['asset']
        self.lesson('b',['same pile','food patch'])
        output=self.run_job('b')
        self.assertEqual((output['batches'],output['generated'],output['reused']),(1,2,2))
        b=v1.words(self.saved('b'))
        self.assertEqual(b[0][v1.FIELD]['tiles'][0]['asset'],first)
        self.assertNotEqual(b[1][v1.FIELD]['tiles'][0]['asset'],v1.words(self.saved('a'))[1][v1.FIELD]['tiles'][0]['asset'])
        self.lesson('c',['same pile'])
        output=self.run_job('c')
        self.assertEqual((output['batches'],output['generated'],output['reused']),(0,0,2))
        with self.db('admin') as c:
            self.assertIsNotNone(v1.load_asset(c,first));self.assertTrue(v1.referenced(c,first,public=True))
            c.execute("UPDATE public_lessons SET status='pending'")
            self.assertFalse(v1.referenced(c,first,public=True))
        self.assertTrue(v1.has_asset(self.saved('c'),first))
        target=self.saved('c');target['analysis']['vocabulary'][0].pop(v1.FIELD)
        self.assertTrue(v1.propagate(self.saved('c'),target))
        self.assertEqual(target,self.saved('c'))
    def test_old_strip_untouched(self):
        source=self.lesson('a',['same pile','phrase one'])
        plan={'mode':'sequence','tiles':[tile('pile'),tile('rubbish')]}
        legacy=v1.descriptor('a'*32,plan)
        source['analysis']['vocabulary'][0][v1.FIELD]=legacy
        with self.db('admin') as c:
            v2.init(c)
            c.execute('INSERT INTO visual_word_assets VALUES(?,?,?,?,?)',('a'*32,'a',v1.signature(v1.words(source)[0]),json.dumps(plan),sheet(2)))
            c.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(source),'a'))
        output=self.run_job('a')
        self.assertEqual(output['generated'],3)
        self.assertEqual(v1.words(self.saved('a'))[0][v1.FIELD],legacy)
        with self.db('admin') as c:self.assertIsNotNone(v1.load_asset(c,'a'*32))
        self.assertEqual(lesson_versions.DATA_TARGET,'000000016')
    def test_sheet_bad_grid_and_quality(self):
        self.assertEqual(len(v2.split_batch(sheet(9),9)),9)
        with self.assertRaises(ValueError):v2.split_batch(sheet(1),9)
        with self.assertRaises(ValueError):v2.split_batch(b'garbage',1)
        fake=SimpleNamespace(images=SimpleNamespace(generate=lambda **kw:(self.assertEqual(kw['quality'],'medium'),SimpleNamespace(data=[SimpleNamespace(b64_json=base64.b64encode(sheet(1)).decode())]))[1]))
        with patch.dict(os.environ,{'SPEAKY_VISUAL_IMAGE_QUALITY':'low'}):
            self.assertEqual(len(v2.split_batch(v2.generate_batch(fake,[tile('test')]),1)),1)

if __name__=='__main__':unittest.main()
