import json
import os
import sqlite3
import tempfile
import threading
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
from vocabulary_topics import upgrade, words, ready, accepted
import lesson_versions

class UpgradeTests(unittest.TestCase):
    def test_partial_then_retry_only_missing(self):
        with tempfile.TemporaryDirectory() as d,patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}):
            path=Path(d)/'test.db'
            def db(_):return sqlite3.connect(path)
            cues=[{'id':'1','start':0,'end':5,'text':'The cake looks crisp. Be bold. The edge is dark brown.'}]
            old={'segments':cues,'clip_start':0,'clip_end':5,'notes':'keep','analysis':{'grammar':[], 'overview':{'summary':'Cake','takeaway':'taste'},'segment_translations':[{'id':'1','translation':'Cake'}],
                   'vocabulary':[{'phrase':'looks crisp','meaning':'keep','thinking':{'ordinary':'looks crunchy','difference':'keep'}},{'phrase':'Be bold','meaning':'keep'}]}}
            with db('admin') as c:
                c.execute('CREATE TABLE lessons (id TEXT, kind TEXT, data TEXT)')
                c.execute('INSERT INTO lessons VALUES (?,?,?)',('x','YouTube',json.dumps(old)))
                c.execute('CREATE TABLE public_lessons (id TEXT, owner TEXT, source_id TEXT, kind TEXT, data TEXT)')
                c.execute('INSERT INTO public_lessons VALUES (?,?,?,?,?)',('p','admin','x','YouTube',json.dumps(old)))
            def ground(entries,cues,limit=None):
                return [w for w in entries if w['phrase'].casefold() in cues[0]['text'].casefold()]
            calls=[]
            def request(model,instructions,task):
                calls.append(task)
                data=({'assignments':[{'id':1,'topic_group':'Texture','topic_group_order':1}],
                       'vocabulary':[{'phrase':'dark brown','meaning':'Nâu đậm','topic_group':'Texture'},{'phrase':'invented','meaning':'no','topic_group':'Texture'}]}
                       if len(calls)==1 else {'assignments':[{'id':'2','topic_group':'Encouragement','topic_group_order':2}],'vocabulary':[]})
                return SimpleNamespace(status='completed',output_text=json.dumps(data))
            args=dict(db_for=db,lock=threading.Lock(),ground=ground,request_json=request,thinking_guide='',thinking_shape='',backup=lambda *args:None,public_access=True)
            first=upgrade('x','vi',**args)
            self.assertEqual(first['remaining'],1)
            self.assertEqual(first['added'],1)
            second=upgrade('x','vi',**args)
            self.assertEqual(second['remaining'],0)
            self.assertFalse(upgrade('x','vi',**args)['changed'])
            self.assertEqual(len(calls),2)
            self.assertEqual(calls[1]['existing'][0]['topic_group'],'Texture')
            with db('admin') as c:
                saved=json.loads(c.execute('SELECT data FROM lessons').fetchone()[0])
                public=json.loads(c.execute('SELECT data FROM public_lessons').fetchone()[0])
            self.assertEqual(saved['notes'],'keep')
            self.assertEqual(saved['segments'],cues)
            self.assertEqual(words(saved)[0]['thinking'],words(old)[0]['thinking'])
            self.assertEqual(words(saved),words(public))
            self.assertTrue(ready(words(saved)))
            self.assertNotIn('invented',[w['phrase'] for w in words(saved)])
            info=lesson_versions.inspect_video('x',old,ground,lambda t,p:True)
            self.assertFalse(info['ready'])
            self.assertEqual(info['topics_pending'],2)
            self.assertEqual(info['status'],'update')
            self.assertEqual(lesson_versions.DATA_TARGET,'000000003')
            revised=lesson_versions.inspect_video('x',saved,ground,lambda t,p:True)
            self.assertTrue(revised['ready'])
            self.assertTrue(lesson_versions.stamp_if_ready(saved,revised))
            self.assertEqual(lesson_versions.stored_version(saved),'000000003')

    def test_invalid_assignment_does_not_replace_existing(self):
        old=[{'phrase':'Be bold','topic_group':'Encouragement'},{'phrase':'looks crisp'}]
        updates,new=accepted(old,{'assignments':[{'id':1,'topic_group':'Wrong'},{'id':999,'topic_group':'Fake'}]},[],lambda *a,**k:[])
        self.assertEqual((updates,new),([],[]))

if __name__=='__main__':unittest.main()
