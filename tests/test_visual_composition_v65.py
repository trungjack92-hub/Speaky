import json, unittest
from copy import deepcopy
from automatic_lesson_visuals import AutoVisualJobs
import visual_meaning_v60 as v
import visual_word_building as art
import visual_composition_v65 as c
import test_visual_meaning_v60 as fixtures

EXAMPLES=[('a pile of rubbish','một đống rác',['a pile','rubbish']),
          ('massive operation','hoạt động quy mô rất lớn',['massive','operation']),
          ('behind the scenes','hoạt động hậu trường',['behind','the scenes']),
          ('seamless experience','trải nghiệm liền mạch',['seamless','experience']),
          ('on the house','nhà hàng chi trả miễn phí',['on me','the house'])]

def card(phrase,meaning):
    return {'phrase':phrase,'meaning':meaning,'category':'Collocation','thinking':{'difference':'preserve'}}

class CompositionRules(unittest.TestCase):
    def test_teacher_examples_independent_components(self):
        for phrase,meaning,labels in EXAMPLES:
            with self.subTest(phrase=phrase):
                w=card(phrase,meaning);p=v.composition_plan(w,'vi')
                self.assertEqual(p['method'],'composition');self.assertEqual(p['mode'],'equation')
                self.assertEqual([t['label'] for t in p['tiles']],labels+[phrase])
                self.assertEqual(len(set(t['scene'] for t in p['tiles'])),3)
                raw=c.example(w,'vi');raw['method']='contrast';raw['mode']='sequence'
                self.assertIsNone(v.validate(raw,w,False))
                raw=c.example(w,'vi');raw['tiles'][0]['label']='Opposite meaning'
                self.assertIsNone(v.validate(raw,w,False))
    def test_context_gate_and_literal_idiom(self):
        self.assertIsNone(c.example(card('on the house','located on top of the roof'),'en'))
        w=card('on the house','free of charge');raw=c.example(w,'en');raw['tiles'][0]['label']='on'
        self.assertIsNone(v.validate(raw,w,False))
    def test_fallback_and_generic_composition(self):
        w=card('buy into that','accept the idea');self.assertEqual(v.validate(fixtures.plan(),w,False)['method'],'contrast')
        w=card('bright red apple','quả táo đỏ tươi')
        raw=c.example(card('massive operation','large scale'),'en');raw['tiles'][0]['label']='bright red';raw['tiles'][1]['label']='apple';raw['tiles'][-1]['label']=w['phrase']
        self.assertEqual(v.validate(raw,w,False)['method'],'composition')
        raw['mode']='sequence';self.assertIsNone(v.validate(raw,w,False))
        raw['mode']='equation';raw['tiles']=raw['tiles'][:2];raw['target_index']=2;raw['evidence']=raw['evidence'][:2]
        self.assertIsNone(v.validate(raw,w,False))
    def test_indivisible_direct_scene_without_forced_contrast(self):
        w=card('flustered','overwhelmed');raw=fixtures.plan();raw.update(kind='abstract',method='direct',mode='single',target_index=1,evidence=['overwhelmed person visibly struggling with competing tasks']);raw['tiles']=raw['tiles'][:1]
        self.assertEqual(v.validate(raw,w,False)['method'],'direct')
    def test_actual_composition_qa_is_required_only_for_composition(self):
        r={k:True for k in v.QA_FLAGS}|{'target_index':3,'reason':'clear','visual_guess':'two ingredients and the combination','evidence':['first component','second component','joined components']}
        self.assertTrue(v.qa_ok(r,3,'contrast'))
        self.assertFalse(v.qa_ok(r,3,'composition'))
        r['composition_ok']=False;self.assertFalse(v.qa_ok(r,3,'composition'))
        r['composition_ok']=True;self.assertTrue(v.qa_ok(r,3,'composition'))

class CompositionPipeline(unittest.TestCase):
    def setUp(self):
        self.f=fixtures.V60();self.f.setUp();self.addCleanup(self.f.tearDown)
        self.w=card('on the house','nhà hàng chi trả miễn phí')
        self.data=deepcopy(self.f.old);self.data['segments']=[{'id':'1','start':0,'end':5,'text':'It is on the house.'}];self.data['analysis']['vocabulary']=[self.w]
        with self.f.db('admin') as conn:conn.execute('UPDATE lessons SET id=?,data=?',('a'*32,json.dumps(self.data)))
    def runner(self,owner,key,lang):
        import threading
        self.assertEqual(owner,'member-test')
        return v.upgrade(key,lang,db_for=self.f.db,lock=threading.Lock(),request_review=lambda *a:self.fail('teacher example should not need a planning request'),request_qa=self.qa,render=self.f.render,backup=lambda *a:None,public_access=False)
    def qa(self,model,task,images):
        self.assertEqual(task['labels'],['on me','the house','on the house']);self.assertEqual(len(images),3)
        return fixtures.reply({k:True for k in v.QA_FLAGS}|{'composition_ok':self.passed,'target_index':3,'reason':'composition check','visual_guess':'bill, establishment, free dessert','evidence':['one person pays','restaurant','zero bill']})
    def run_queue(self):
        q=AutoVisualJobs(self.f.db,self.runner);q.enqueue('member-test','a'*32,'vi');q.queue.join()
        with self.f.db('admin') as conn:return q.status(conn,'a'*32)
    def test_automatic_new_video_lesson_and_qa(self):
        self.passed=True;self.assertEqual(self.run_queue()['status'],'complete')
        saved=self.f.saved();w=art.words(saved)[0]
        self.assertEqual(w[v.FIELD]['composition_revision'],v.COMPOSITION_REVISION)
        self.assertEqual([t['label'] for t in w[art.FIELD]['tiles']],['on me','the house','on the house'])
        self.assertEqual(w['thinking'],self.w['thinking']);self.assertEqual(saved['segments'],self.data['segments']);self.assertEqual(saved['analysis']['grammar'],self.data['analysis']['grammar']);self.assertEqual(saved['notes'],self.data['notes'])
        self.assertEqual(self.f.renders,1)
        self.assertEqual(self.runner('member-test','a'*32,'vi')['batches'],0)
    def test_rejected_composition_does_not_save(self):
        self.passed=False;self.assertEqual(self.run_queue()['status'],'partial');self.assertEqual(self.f.saved(),self.data)
    def test_legacy_plan_not_reused(self):
        with self.f.db('admin') as conn:
            conn.execute('INSERT INTO visual_meaning_plans_v64 VALUES(?,?,?)',('a'*32,v.digest(self.w),json.dumps(fixtures.plan())))
            self.assertIsNone(v.load_plan(conn,'a'*32,self.w))
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM visual_meaning_plans_v64').fetchone()[0],1)
if __name__=='__main__':unittest.main()
