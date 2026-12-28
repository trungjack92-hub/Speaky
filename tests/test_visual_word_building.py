import copy
import json
import os
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import lesson_versions
import visual_word_building as visual

PLAN={'mode':'equation','tiles':[
    {'label':'pile','vi':'đống','en':'heap','scene':'heap of boxes'},
    {'label':'rubbish','vi':'rác','en':'trash','scene':'scattered rubbish'},
    {'label':'a pile of rubbish','vi':'đống rác','en':'heap of rubbish','scene':'heap of discarded rubbish'}]}
# Use the generated sample when present for integration testing, no live API.
sample=os.environ.get('SPEAKY_VISUAL_TEST_IMAGE')
PNG=Path(sample).read_bytes() if sample else b'\x89PNG\r\n\x1a\n'+b'fixture'
class VisualTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)/'db.sqlite'
        self.old={'segments':[{'id':'1','start':0,'end':5,'text':'A pile of rubbish. Good and crusty.'}],
                  'clip_start':0,'clip_end':5,'notes':'keep','_speaky_verified_data_version':'000000004',
                  'analysis':{'vocabulary':[{'phrase':'a pile of rubbish','meaning':'đống rác','thinking':{'ordinary':'bad','difference':'keep'}},
                    {'phrase':'good and crusty','meaning':'giòn','topic_priority':'extra'}],
                    'grammar':[],'overview':{'summary':'x','takeaway':'y'},'segment_translations':[{'id':'1','translation':'x'}]}}
        self.calls=[];self.rendered=[];self.fail=False
        self.env=patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'});self.env.start()
        with self.db('admin') as c:
            c.execute('CREATE TABLE lessons(id TEXT,kind TEXT,data TEXT)')
            c.execute('INSERT INTO lessons VALUES(?,?,?)',('l','YouTube',json.dumps(self.old)))
            c.execute('CREATE TABLE public_lessons(id TEXT,owner TEXT,source_id TEXT,kind TEXT,status TEXT,data TEXT)')
            c.execute('INSERT INTO public_lessons VALUES(?,?,?,?,?,?)',('p','admin','l','YouTube','approved',json.dumps(self.old)))
    def tearDown(self):
        self.env.stop();self.tmp.cleanup()
    def db(self,_):return sqlite3.connect(self.path)
    def request(self,model,prompt,task):
        self.calls.append(task)
        items=[]
        for x in task['items']:
            plan=copy.deepcopy(PLAN)
            if x['phrase']=='good and crusty':
                plan={'mode':'sequence','tiles':[{'label':'good and','vi':'rất','en':'very','scene':'check mark'},{'label':'crusty','vi':'giòn','en':'crisp crust','scene':'crisp crust'}]}
            items.append({'id':x['id'],**plan})
        return SimpleNamespace(status='completed',output_text=json.dumps({'items':items}))
    def render(self,plan):
        self.rendered.append(plan)
        if self.fail and len(self.rendered)==2:raise RuntimeError('provider failed')
        return PNG
    def run_upgrade(self):
        return visual.upgrade('l','vi',db_for=self.db,lock=threading.Lock(),request_json=self.request,render=self.render,backup=lambda *a:None,public_access=True)
    def saved(self,table='lessons'):
        with self.db('admin') as c:return json.loads(c.execute('SELECT data FROM '+table).fetchone()[0])
    def test_retry_only_missing_and_no_overwrite(self):
        self.fail=True
        first=self.run_upgrade()
        self.assertEqual(first['generated'],1);self.assertEqual(first['remaining'],1)
        stored=self.saved();first_visual=visual.words(stored)[0][visual.FIELD]
        self.assertEqual(stored['notes'],'keep')
        self.assertEqual(stored['segments'],self.old['segments'])
        self.assertEqual(visual.words(stored)[0]['thinking'],visual.words(self.old)[0]['thinking'])
        self.assertEqual(visual.words(self.saved('public_lessons'))[0][visual.FIELD],first_visual)
        self.fail=False
        second=self.run_upgrade()
        self.assertEqual(second['generated'],1);self.assertEqual(second['remaining'],0)
        self.assertEqual(len(self.calls),1) # saved plan reused despite earlier image error
        self.assertEqual(len(self.rendered),3) # 1 success + failed + 1 retry
        self.assertEqual(visual.words(self.saved())[0][visual.FIELD],first_visual)
        self.assertEqual(self.run_upgrade()['generated'],0)
        self.assertEqual(len(self.rendered),3)
        with self.db('admin') as c:
            self.assertEqual(visual.load_asset(c,first_visual['asset']),PNG)
            self.assertTrue(visual.referenced(c,first_visual['asset'],public=True))
            c.execute("UPDATE public_lessons SET status='pending'")
            self.assertFalse(visual.referenced(c,first_visual['asset'],public=True))
        imported=copy.deepcopy(self.old);imported['notes']='personal'
        self.assertTrue(visual.propagate(self.saved(),imported))
        self.assertEqual(imported['notes'],'personal')
        self.assertFalse(visual.propagate(self.saved(),imported))
    def test_version_and_plan_validation(self):
        info=lesson_versions.inspect_video('l',self.old,lambda w,c,limit=None:w,lambda *a:True)
        self.assertEqual(info['visual_pending'],2)
        self.assertEqual(info['components']['visual_building']['status'],'update')
        self.assertEqual(info['data_version'],'000000004')
        self.assertIsNone(visual.clean_plan({'mode':'equation','tiles':PLAN['tiles'][:2]}))
        self.assertFalse(visual.valid({'asset':'../secret','version':1,'tiles':[]}))
        self.run_upgrade()
        info=lesson_versions.inspect_video('l',self.saved(),lambda w,c,limit=None:w,lambda *a:True)
        self.assertEqual(info['visual_pending'],2)  # V6.0 reviews old illustrations before certifying
        self.assertEqual(info['components']['visual_building']['status'],'update')
    def test_identical_caption_guard(self):
        self.run_upgrade()
        other=copy.deepcopy(self.old);other['segments'][0]['text']='different'
        self.assertFalse(visual.propagate(self.saved(),other))

if __name__=='__main__':unittest.main()
