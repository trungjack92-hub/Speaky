import copy,json,unittest
from types import SimpleNamespace
import copyright_auto_review_v22 as auto
from test_copyright_checker_v21 import SectionTests
from test_copyright_checker_v1 import CopyrightTests,LESSON

def ask(instructions,task):
    assert 'SECRET ORIGINAL' not in json.dumps(task)
    return SimpleNamespace(status='completed',output_text=json.dumps({
        'vocabulary':[x['id'] for x in task['vocabulary']],
        'grammar':[x['id'] for x in task['grammar']]}))

class AutoReviewTests(CopyrightTests):
    def publish_sample(self):
        self.data.update(SectionTests().sample())
        with self.db('admin') as db:db.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(self.data),LESSON))
        self.assertEqual(self.req('publish','admin').status_code,200)
    def test_auto_projection_and_cache(self):
        self.publish_sample()
        self.assertTrue(auto.review_publication(self.catalog,LESSON,ask))
        self.assertFalse(auto.review_publication(self.catalog,LESSON,lambda *args: self.fail('called twice')))
        payload=self.req('open').json()['data']
        self.assertTrue(payload['ai_review_complete'])
        self.assertEqual(len(payload['analysis']['vocabulary']),2)
        self.assertEqual(len(payload['analysis']['grammar']),1)
        self.assertNotIn('SECRET',json.dumps(payload));self.assertNotIn('transcript',payload)
        self.assertNotIn('overview',payload['analysis'])
        self.assertIn('SECRET ORIGINAL',self.req('open','admin').text)
    def test_failure_then_manual_override(self):
        self.publish_sample()
        with self.assertRaises(ValueError):
            auto.review_publication(self.catalog,LESSON,lambda *args:SimpleNamespace(status='completed',output_text='{"vocabulary":[999],"grammar":[]}'))
        self.assertFalse(self.req('open').json()['data']['analysis']['grammar'])
        auto.review_publication(self.catalog,LESSON,ask)
        with self.catalog() as c:auto.override(c,LESSON,True,True)
        self.assertFalse(self.req('open').json()['data']['analysis']['vocabulary'])
        self.assertFalse(self.req('open').json()['data']['analysis']['grammar'])
    def test_stale_revision(self):
        self.publish_sample();auto.review_publication(self.catalog,LESSON,ask)
        with self.catalog() as c:
            data=json.loads(c.execute('SELECT data FROM public_lessons WHERE id=?',(LESSON,)).fetchone()[0])
            data['analysis']['grammar'][0]['example']='The apple looks lovely.'
            c.execute('UPDATE public_lessons SET data=? WHERE id=?',(json.dumps(data),LESSON))
        self.assertFalse(self.req('open').json()['data']['ai_review_complete'])
        self.assertFalse(self.req('open').json()['data']['analysis']['grammar'])
        self.assertTrue(auto.review_publication(self.catalog,LESSON,ask))

if __name__=='__main__':unittest.main()
