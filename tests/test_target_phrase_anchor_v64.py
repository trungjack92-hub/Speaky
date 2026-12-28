import json,unittest
from copy import deepcopy
import visual_meaning_v60 as v
import visual_word_building as v1
from test_visual_meaning_v60 import V60,plan,reply
from test_visual_word_building_v2 import sheet,tile

def old_pair(phrase,labels):
    return {'phrase':phrase,'meaning':'một cuộc trao đổi rõ ràng','category':'Idiom',v1.FIELD:{'version':3,'mode':'sequence','tiles':[
        {'asset':a*32,'label':l,'vi':l,'en':l} for a,l in zip('ab',labels)]}}

def keep(index=2):
    return {'id':1,'decision':'keep','kind':'abstract','reason':'clear contrast','method':'contrast','target_meaning':'clear discussion',
        'evidence':['one clear plan','contradictory paths'],'direct_ok':True,'contrast_ok':True,'target_ok':True,'target_index':index,
        'anatomy_ok':True,'meaning_ok':True,'comparison_ok':True}

class AnchorRules(unittest.TestCase):
    def test_exact_phrase_even_with_case_and_punctuation(self):
        w=old_pair('Buy into that!', ['Skepticism','Adoption'])
        p=v.validate(plan(),w,True)
        self.assertEqual(p['tiles'][-1]['label'],w['phrase'])
        self.assertEqual(p['tiles'][0]['label'],'Not convinced')
    def test_three_panels_anchor_last(self):
        w=old_pair('buy into that',['No','Yes'])
        p=plan();p['tiles'].append(tile('Commit','commitment','accept and act'));p['evidence'].append('visible accepted proposal');p['target_index']=3
        self.assertEqual(v.validate(p,w,True)['tiles'][-1]['label'],w['phrase'])
        p['target_index']=2;self.assertIsNone(v.validate(p,w,True))
    def test_wrong_panel_not_renamed(self):
        w=old_pair('straightforward a conversation',['Straightforward discussion','Not straightforward'])
        self.assertIsNone(v.validate(keep(2),w,True))
        p=v.validate(keep(1),w,True)
        new=v.anchored_art(w,p)
        self.assertEqual([t['asset'] for t in new['tiles']],['b'*32,'a'*32])
        self.assertEqual(new['tiles'][-1]['label'],w['phrase'])
        self.assertEqual(new['tiles'][-1]['vi'],w['meaning'])
        self.assertEqual(w[v1.FIELD]['tiles'][0]['label'],'Straightforward discussion')
    def test_climbed_mountain_invalid_old_scenes(self):
        w=old_pair('climbed the mountain',['Still striving at the top','Taking the top for granted'])
        self.assertIsNone(v.validate(keep(),w,True))
    def test_legacy_strip_no_physical_reordering(self):
        w=old_pair('straightforward a conversation',['Straightforward discussion','Not straightforward'])
        w[v1.FIELD].update(version=1,asset='a'*32)
        self.assertIsNone(v.validate(keep(1),w,True))
    def test_qa_needs_actual_final_target(self):
        r={k:True for k in v.QA_FLAGS}|{'reason':'clear','visual_guess':'accepting','evidence':['refusal','acceptance'],'target_index':1}
        self.assertFalse(v.qa_ok(r,2))
        r['target_index']=2;self.assertTrue(v.qa_ok(r,2))
        del r['target_ok'];self.assertFalse(v.qa_ok(r,2))
    def test_legacy_text_only_not_reprocessed(self):
        w=old_pair('buy into that',['No','Yes'])
        w[v1.FIELD]={'version':3,'mode':'none','tiles':[]}
        w[v.FIELD]={'version':6,'contrast_revision':1,'contrast_method':'text_only','descriptor_hash':v.digest(w),'kind':'text'}
        self.assertTrue(v.reviewed(w))
    def test_composition_requires_complete_anchor(self):
        w=old_pair('a soggy patch',['soggy','patch'])
        w['category']='Collocation'
        self.assertIsNone(v.validate({**keep(),'kind':'composite','method':'composition'},w,True))
        p={**plan(),'kind':'composite','method':'composition','mode':'equation','target_index':3,'tiles':[tile('soggy','wet','wet fabric'),tile('patch','area','area of fabric'),tile('wet area','wet area','wet spot on fabric')],'evidence':['wet fabric','distinct area','wet area on fabric']}
        self.assertEqual(v.validate(p,w,True)['tiles'][-1]['label'],w['phrase'])
class AnchorPersistence(V60):
    def test_reorder_existing_without_image_generation(self):
        d=deepcopy(self.old);w=old_pair('straightforward a conversation',['Straightforward discussion','Not straightforward'])
        d['analysis']['vocabulary']=[w]
        with self.db('admin') as c:
            c.execute('UPDATE lessons SET data=?',(json.dumps(d),))
            c.execute('INSERT INTO visual_shared_tiles VALUES(?,?,?,?,?,?)',('b'*32,'old2','not straightforward','confusion','conflicting plans',sheet(1,grid=(1,1))))
        r=self.run_job(lambda *a:reply({'items':[keep(1)]}))
        self.assertEqual(r['remaining'],0);self.assertEqual(r['batches'],0)
        new=v1.words(self.saved())[0]
        self.assertTrue(v.reviewed(new));self.assertEqual(new[v1.FIELD]['tiles'][-1]['label'],w['phrase'])
        self.assertEqual(new[v1.FIELD]['tiles'][-1]['asset'],'a'*32)
        self.assertEqual(new[v.ARCHIVE][0][v1.FIELD],w[v1.FIELD])
        self.assertEqual(new[v1.REVIEW_FIELD]['study_form'],'a straightforward conversation')
        self.assertEqual(self.run_job()['batches'],0)
