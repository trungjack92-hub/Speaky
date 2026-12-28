import json
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch
import visual_meaning_v60 as v
import visual_word_building as v1
from test_visual_meaning_v60 import V60,reply,plan

class V61(V60):
    def test_approved_example_generates_before_review(self):
        data=deepcopy(self.old);data['title']='The Gary Neville Podcast'
        w=v1.words(data)[0];w['phrase']='take it for granted';w['category']='Idiom'
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        self.qa_mode='pass'
        def no_review(*a):self.fail('A fixed example should not need a planning request')
        r=self.run_job(no_review)
        self.assertEqual(r['batches'],1);self.assertEqual(r['remaining'],0)
        self.assertEqual(len(v1.words(self.saved())[0][v1.FIELD]['tiles']),2)
        self.assertTrue(v1.words(self.saved())[0][v.ARCHIVE])

    def test_one_failed_review_does_not_block_other_groups(self):
        data=deepcopy(self.old)
        words=v1.words(data)
        for i in range(3):
            w=deepcopy(words[0]);w['phrase']='useful expression '+str(i);w['category']='Spoken expression';words.append(w)
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        count=0
        def review(model,task,images):
            nonlocal count
            count+=1
            if count==1:raise ValueError('secret text must not appear')
            p=plan();p['kind']='abstract';return reply({'items':[p]})
        self.qa_mode='pass'
        r=self.run_job(review)
        self.assertEqual(r['generated'],2);self.assertEqual(r['remaining'],3)
        self.assertIn('image review: ValueError',r['error_detail'])
        self.assertNotIn('secret text',r['error_detail'])

    def test_compatibility_retries_explicit_model_setting(self):
        calls=[]
        class BadRequestError(Exception):
            status_code=400
            code='unsupported_parameter'
            param='reasoning.effort'
        def create(**kw):
            calls.append(dict(kw))
            if len(calls)==1:raise BadRequestError('private API body')
            return reply({'items':[]})
        v.vision(SimpleNamespace(responses=SimpleNamespace(create=create)),'model','guide',{'items':[]},[])
        self.assertEqual(len(calls),2)
        self.assertIn('reasoning',calls[0]);self.assertNotIn('reasoning',calls[1])
        self.assertIn('JSON',calls[1]['input'][0]['content'][0]['text'])

    def test_provider_failure_has_stage_and_status(self):
        class BadRequestError(Exception):
            status_code=400
            body={'error':{'code':'unsupported_parameter','param':'input[0].content[1].detail','message':'sensitive payload'}}
        def review(*args):raise BadRequestError()
        r=self.run_job(review)
        self.assertEqual(r['batches'],0)
        self.assertIn('image review: BadRequestError HTTP 400 unsupported_parameter (detail)',r['error_detail'])
        self.assertNotIn('sensitive payload',r['error_detail'])
        self.assertEqual(self.saved(),self.old)
