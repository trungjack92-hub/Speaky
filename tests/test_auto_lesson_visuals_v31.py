import ast,json,sqlite3,tempfile,threading,unittest
from contextlib import closing
from pathlib import Path
from automatic_lesson_visuals import AutoVisualJobs, owned_asset
import visual_word_building as v

A='a'*32;B='b'*32;IMAGE='c'*32
class AutoVisualTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)
        self.calls=[];self.release=threading.Event()
        for owner in ('admin','member-a','member-b'):
            with closing(self.db(owner)) as c,c:
                c.execute('CREATE TABLE lessons (id TEXT PRIMARY KEY,kind TEXT,data TEXT)')
                c.execute('INSERT INTO lessons VALUES(?,?,?)',(A,'YouTube','{}'))
                c.execute('INSERT INTO lessons VALUES(?,?,?)',(B,'YouTube','{}'))
        def fake(owner,key,lang):
            self.calls.append((owner,key,lang))
            self.release.wait(3)
            return {'remaining':0,'generated':2,'reused':1}
        self.jobs=AutoVisualJobs(self.db,fake,capacity=1)
    def tearDown(self):
        self.release.set();self.jobs.queue.join();self.tmp.cleanup()
    def db(self,owner):return sqlite3.connect(self.path/(owner+'.db'),timeout=5)
    def state(self,owner,key,manager=None):
        with closing(self.db(owner)) as c:return (manager or self.jobs).status(c,key)
    def test_one_job_per_new_lesson_owner_and_no_duplicate_on_read(self):
        self.assertEqual(self.jobs.enqueue('member-a',A,'vi')['status'],'queued')
        self.assertIn(self.jobs.enqueue('member-a',A,'vi')['status'],('queued','running'))
        self.assertEqual(self.state('member-b',A)['status'],'none')
        self.release.set();self.jobs.queue.join()
        self.assertEqual(self.calls,[('member-a',A,'vi')])
        self.assertEqual(self.state('member-a',A),{'status':'complete','generated':2,'reused':1})
        self.assertEqual(self.jobs.enqueue('member-a',A,'vi')['status'],'complete')
        self.assertEqual(len(self.calls),1)
    def test_interrupted_job_not_retried_on_read_or_by_new_process(self):
        self.jobs.enqueue('admin',A,'vi')
        new=AutoVisualJobs(self.db,lambda *args:self.fail('unexpected retry'))
        self.assertEqual(self.state('admin',A,new)['status'],'interrupted')
        self.assertEqual(new.enqueue('admin',A,'vi')['status'],'interrupted')
    def test_private_asset_requires_live_reference_and_owner(self):
        art={'version':3,'mode':'single','tiles':[{'asset':IMAGE,'label':'example','vi':'ví dụ','en':'example'}]}
        lesson={'analysis':{'vocabulary':[{'phrase':'example','visual_building':art}]}}
        with closing(self.db('member-a')) as c,c:
            c.execute('CREATE TABLE visual_shared_tiles(id TEXT PRIMARY KEY,image BLOB)')
            c.execute('INSERT INTO visual_shared_tiles VALUES(?,?)',(IMAGE,b'png'))
            self.assertEqual(owned_asset(c,IMAGE,v.load_asset,v.has_asset),(None,[]))
            c.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(lesson),A))
            self.assertEqual(owned_asset(c,IMAGE,v.load_asset,v.has_asset),(b'png',[A]))
        with closing(self.db('member-b')) as c:self.assertEqual(owned_asset(c,IMAGE,v.load_asset,v.has_asset),(None,[]))
    def test_failure_marked_without_loop(self):
        self.jobs.run=lambda *args: (_ for _ in ()).throw(RuntimeError('provider error'))
        self.jobs.enqueue('admin',A,'vi');self.jobs.queue.join()
        self.assertEqual(self.state('admin',A)['status'],'failed')
        self.assertEqual(self.jobs.enqueue('admin',A,'vi')['status'],'failed')
    def test_queue_full_preserves_text_and_does_not_charge(self):
        self.jobs.enqueue('admin',A,'vi')
        # Wait until first item is running so the queue has one free place.
        for _ in range(100):
            if self.state('admin',A)['status']=='running':break
            self.release.wait(.01)
        self.jobs.enqueue('admin',B,'vi')
        self.assertEqual(self.jobs.enqueue('member-a',A,'vi')['status'],'deferred')
        self.release.set();self.jobs.queue.join()
        self.assertFalse(any(x[0]=='member-a' for x in self.calls))
    def test_hooks_both_creation_paths_and_owner_guard(self):
        src=Path('main.py').read_text();tree=ast.parse(src)
        f=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='youtube_lesson')
        seg=ast.get_source_segment(src,f)
        self.assertEqual(seg.count('_queue_new_lesson_visuals('),2)
        self.assertIn("return db_for(owner)",src)
        self.assertIn('copyright.imported_allowed(lambda:db_for(\'admin\'),db_for,actor.owner,k)',src)
        self.assertIn("auto_active=auto_visual['status'] in AUTO_VISUAL_ACTIVE",src)
        self.assertIn('meaning_visual.upgrade(key,lang,db_for=owner_db,lock=_visual_upgrade_lock',src)
if __name__=='__main__':unittest.main()
