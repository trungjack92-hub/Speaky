import json,unittest
from copy import deepcopy
import visual_meaning_v60 as v
import visual_word_building as v1
import test_visual_meaning_v60 as base

def old_bad(word):
    w=deepcopy(word)
    w['phrase']='all over the place';w['meaning']='rối ren, thiếu tổ chức';w['category']='Idiom'
    w[v1.FIELD]={'version':3,'mode':'sequence','tiles':[
        {'asset':'a'*32,'label':'A convincing win','vi':'thắng cách biệt','en':'winning'},
        {'asset':'a'*32,'label':'A costly defeat','vi':'thua','en':'losing'}]}
    w[v.FIELD]={'version':6,'descriptor_hash':v.digest(w),'kind':'abstract','reason':'old outcome comparison'}
    return w

class Rules(unittest.TestCase):
    def test_legacy_marker_requires_recheck(self):
        w=old_bad({'phrase':'all over the place'})
        self.assertFalse(v.reviewed(w));self.assertEqual(v.pending([w]),1)
        w[v.FIELD].update(contrast_revision=1,contrast_method='contrast')
        self.assertFalse(v.reviewed(w)) # reported bad caption pair cannot be certified
    def test_reject_win_loss_even_when_model_flags_true(self):
        w=old_bad({})
        raw={'decision':'keep','kind':'abstract','reason':'score changed','method':'contrast',
             'target_meaning':'disorganized','evidence':['3-0 win','0-2 loss'],'direct_ok':True,'contrast_ok':True,
             'anatomy_ok':True,'meaning_ok':True,'comparison_ok':True}
        self.assertIsNone(v.validate(raw,w,True))
        plan=base.plan();plan['tiles'][0]['label']='A convincing win';plan['tiles'][1]['label']='A costly defeat'
        self.assertIsNone(v.validate(plan,w,True))
    def test_direct_plan_for_reported_pair(self):
        w=old_bad({})
        p=v.approved_example(w,{'title':'Gary Neville Podcast'})
        self.assertEqual(p['method'],'contrast')
        self.assertEqual([x['label'] for x in p['tiles']],['Well-organised','all over the place'])
        self.assertTrue(all('no scoreboard' in x['scene'].lower() for x in p['tiles']))
        self.assertIsNone(v.approved_example(w,{'title':'Shopping in the city'}))
    def test_qa_requires_direct_visual_evidence(self):
        r={k:True for k in v.QA_FLAGS}
        r.update(target_index=2,reason='Clear visual',visual_guess='organized vs scattered',evidence=['compact formation','open defensive gaps'])
        self.assertTrue(v.qa_ok(r,2))
        for key in ('direct_ok','contrast_ok','visual_guess','evidence'):
            self.assertFalse(v.qa_ok({k:x for k,x in r.items() if k!=key},2))
        self.assertFalse(v.qa_ok({**r,'direct_ok':False},2))
        self.assertFalse(v.qa_ok({**r,'evidence':['same cue','same cue']},2))

class Upgrade(base.V60):
    # Existing V6.0 tests run independently; these extend real upgrade / persistence tests.
    def test_bad_pair_replaced_and_archived(self):
        data=deepcopy(self.old);data['title']='Gary Neville Podcast'
        w=old_bad(v1.words(data)[0]);data['analysis']['vocabulary']=[w]
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        self.qa_mode='pass'
        r=self.run_job(lambda *a:self.fail('known bad pair has a preplanned direct contrast'))
        self.assertEqual(r['remaining'],0);self.assertEqual(r['batches'],1)
        new=v1.words(self.saved())[0]
        self.assertEqual(new[v.FIELD]['contrast_method'],'contrast')
        self.assertEqual(new[v.ARCHIVE][0][v1.FIELD],w[v1.FIELD])
        self.assertEqual(new['phrase'],w['phrase']);self.assertEqual(new['meaning'],w['meaning'])
        self.assertEqual(self.saved()['analysis']['grammar'],data['analysis']['grammar'])
        self.assertEqual(self.run_job()['batches'],0)
    def test_old_good_image_rechecked_without_render(self):
        data=deepcopy(self.old);w=v1.words(data)[0];w['phrase']='a cup'
        w['category']='Key vocabulary';w[v1.FIELD]['tiles'][0]['label']='a cup'
        w[v.FIELD]={'version':6,'descriptor_hash':v.digest(w),'kind':'concrete','reason':'old good'}
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        raw={'id':1,'decision':'keep','kind':'concrete','reason':'clear cup','method':'direct','target_meaning':'cup',
             'evidence':['cup with a handle'],'target_ok':True,'target_index':1,'direct_ok':True,'contrast_ok':True,'anatomy_ok':True,'meaning_ok':True,'comparison_ok':True}
        r=self.run_job(lambda *a:base.reply({'items':[raw]}))
        self.assertEqual(r['remaining'],0);self.assertEqual(r['batches'],0)
        new=v1.words(self.saved())[0];self.assertTrue(v.reviewed(new));self.assertEqual(new[v1.FIELD],w[v1.FIELD]);self.assertNotIn(v.ARCHIVE,new)
    def test_semantic_reject_preserves_old_replans_next_run(self):
        self.qa=lambda *a:base.reply({'approved':False,'direct_ok':False,'contrast_ok':True,'reason':'Looks like a different meaning'})
        r=self.run_job();self.assertEqual(r['rejected'],1);self.assertEqual(self.saved(),self.old)
        with self.db('admin') as c:
            self.assertIsNotNone(v.feedback(c,'a',v1.words(self.old)[0]));self.assertIsNone(v.load_plan(c,'a',v1.words(self.old)[0]))
        self.qa_mode='pass';self.qa=base.V60.qa.__get__(self)
        def replan(model,task,images):
            self.assertEqual(task['items'][0]['previous_direct_rejection']['reason'],'Looks like a different meaning')
            return base.reply({'items':[base.plan()]})
        r=self.run_job(replan);self.assertEqual(r['remaining'],0)
        with self.db('admin') as c:self.assertIsNone(v.feedback(c,'a',v1.words(self.old)[0]))
