import ast,json,unittest
from pathlib import Path
from types import SimpleNamespace
import lesson_completion_v32 as pipeline
import vocabulary_extraction_v53 as extraction
import test_vocabulary_extraction_v53 as fixtures

class VocabularyFirstTests(unittest.TestCase):
    def test_order_multiple_passes_then_art(self):
        info=dict.fromkeys(pipeline.FIELDS,1)
        info['blocked']=0
        info['components']={'vocabulary':{'status':'ready'}}
        calls=[]
        def stage(name):
            def run():
                calls.append(name)
                if name=='extraction_pending' and calls.count(name)==1:
                    return {'added':12}
                info[name]=0
                return {'added':1}
            return run
        out=pipeline.complete_vocabulary(lambda:info.copy(),*(stage(name) for name in pipeline.FIELDS[:4]))
        self.assertTrue(pipeline.text_ready(out))
        self.assertEqual(calls,['topics_pending','chunk_pending','extraction_pending','extraction_pending','pending'])
    def test_provider_failure_never_proceeds_to_art(self):
        info=dict.fromkeys(pipeline.FIELDS,0);info['extraction_pending']=3
        info['components']={'vocabulary':{'status':'ready'}}
        calls=[]
        def fail():
            calls.append('coverage');raise RuntimeError('quota')
        out=pipeline.complete_vocabulary(lambda:info.copy(),lambda:self.fail(),lambda:self.fail(),fail,lambda:self.fail())
        self.assertFalse(pipeline.text_ready(out));self.assertEqual(calls,['coverage'])
    def test_no_progress_does_not_spin(self):
        info=dict.fromkeys(pipeline.FIELDS,0);info['extraction_pending']=1
        info['components']={'vocabulary':{'status':'ready'}}
        calls=[]
        out=pipeline.complete_vocabulary(lambda:info.copy(),lambda:self.fail(),lambda:self.fail(),lambda:(calls.append(1) or {'added':0}),lambda:self.fail())
        self.assertFalse(pipeline.text_ready(out));self.assertEqual(calls,[1])
    def test_actual_worker_gate_and_owner_binding(self):
        source=Path('main.py').read_text()
        root=ast.parse(source)
        f=next(n for n in root.body if isinstance(n,ast.FunctionDef) and n.name=='_automatic_visual_run')
        s=ast.get_source_segment(source,f)
        self.assertLess(s.index('complete_vocabulary'),s.index('text_ready'))
        self.assertLess(s.index('text_ready'),s.index('meaning_visual.upgrade'))
        self.assertIn('return db_for(owner)',s)
        self.assertIn('owner=owner,sync_public=False',s)
        self.assertIn("return {'text_incomplete':True",s)
        self.assertIn('retryable_rejections',s)
        from automatic_lesson_visuals import ACTIVE
        self.assertTrue({'vocabulary','illustrating'} <= ACTIVE)

# Reuse the existing isolated SQLite fixture, without inheriting its test cases.
class IndependentAuditTests(unittest.TestCase):
    def setUp(self):
        self.fixture=fixtures.ExtractionTests()
        self.fixture.setUp();self.addCleanup(self.fixture.tearDown)
        self.data=self.fixture.old
        self.data[pipeline.FLAG]=True
        self.data[extraction.STAMP]={'fingerprint':extraction.fingerprint(self.data),'exhausted':True,'count':1,'method':'initial_full_scan_v3'}
        with self.fixture.db('admin') as conn:conn.execute('UPDATE lessons SET data=?',(json.dumps(self.data),))
    def request(self,ids,phrases=()):
        return lambda *args:SimpleNamespace(status='completed',output_text=json.dumps({'checked_ids':ids,'exhausted':True,'vocabulary':[{'phrase':p,'meaning':'nghĩa','category':'Collocation','topic_group':'Sport'} for p in phrases]}))
    def test_independent_scan_required_even_with_initial_stamp(self):
        self.assertGreater(extraction.pending(self.data),0)
        out=self.fixture.run_job(self.request([1,2],['take responsibility','bounce back']))
        self.assertEqual(out['remaining'],0);self.assertEqual(out['added'],2)
        data=self.fixture.saved()
        self.assertEqual(data[extraction.STAMP]['method'],pipeline.METHOD)
        self.assertEqual(data['analysis']['vocabulary'][0],self.data['analysis']['vocabulary'][0])
        self.assertEqual(data['notes'],self.data['notes'])
        self.assertEqual(self.fixture.run_job(lambda *a:self.fail('unnecessary call'))['remaining'],0)
    def test_incomplete_coverage_never_certifies(self):
        for ids in ([1],[1,1],[True,2],[]):
            self.assertGreater(self.fixture.run_job(self.request(ids))['remaining'],0)
        self.assertEqual(self.fixture.saved(),self.data)
    def test_valid_additions_survive_partial_then_full_scan(self):
        self.assertGreater(self.fixture.run_job(self.request([1],['take responsibility']))['remaining'],0)
        self.assertEqual(len(self.fixture.saved()['analysis']['vocabulary']),2)
        self.assertEqual(self.fixture.run_job(self.request([1,2],['bounce back']))['remaining'],0)
        self.assertEqual(len(self.fixture.saved()['analysis']['vocabulary']),3)
        changed=self.fixture.saved();changed['analysis']['vocabulary'].pop()
        self.assertGreater(extraction.pending(changed),0)
if __name__=='__main__':unittest.main()
