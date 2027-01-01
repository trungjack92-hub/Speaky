import json,threading,unittest
from copy import deepcopy
from unittest.mock import patch
from automatic_lesson_visuals import AutoVisualJobs
import visual_decomposition_v66 as d
import visual_meaning_v60 as v
import visual_word_building as art
import test_visual_meaning_v60 as fixtures
from test_visual_word_building_v2 import tile


def word(phrase,meaning):
    return {'phrase':phrase,'meaning':meaning,'category':'Collocation','thinking':{'difference':'preserve'}}

def parts(a,b):
    return [{'source':label,'label':label,'sense':sense,'visual_cue':cue,'usable':True} for label,sense,cue in (a,b)]

def composition():
    p=fixtures.plan();p.update(kind='composite',method='composition',mode='equation',target_index=3,target_meaning='a robust supporting base',evidence=['a sturdy steel beam','a supporting base','a reinforced supporting base'])
    p['tiles']=[tile('strong','resistant to force','sturdy steel beam'),tile('foundation','supporting base','a building foundation'),tile('strong foundation','robust base','reinforced building foundation')]
    p['semantic_decomposition']={'status':'composable','reason':'Both words supply a distinct transferable meaning and can be visualized separately.','parts':parts(('strong','resistant to force','sturdy steel beam'),('foundation','supporting base','building foundation'))}
    return p

class SemanticRules(unittest.TestCase):
    def test_known_none_business(self):
        w=word('none of my business','Không phải việc của tôi; không thuộc phạm vi tôi cần can thiệp.')
        p=v.composition_plan(w,'vi');self.assertEqual([t['label'] for t in p['tiles']],['none of','my business',w['phrase']]);self.assertEqual(p['semantic_decomposition']['status'],'composable')
        self.assertIn('empty mail tray',p['tiles'][0]['scene']);self.assertIn('private diary',p['tiles'][1]['scene']);self.assertIn('respectfully steps away',p['tiles'][2]['scene']);self.assertEqual(p['mode'],'equation')
        self.assertIsNone(v.composition_plan(word('none of my business','a company I own'),'en'))
    def test_model_must_decompose_before_direct(self):
        w=word('strong foundation','nền tảng vững chắc');p=composition()
        self.assertIsNotNone(d.audit(p,w));self.assertIsNotNone(v.validate(p,w,False))
        p['method']='direct';p['kind']='concrete';p['mode']='single';p['target_index']=1;p['tiles']=p['tiles'][-1:];p['evidence']=p['evidence'][-1:]
        self.assertIsNone(d.audit(p,w));self.assertIsNone(v.validate(p,w,False))
    def test_audit_grounding_and_panel_order(self):
        w=word('strong foundation','a robust base')
        for change in ('reversed','unrelated','duplicate','label','false','missing'):
            p=composition();a=p['semantic_decomposition'];ps=a['parts']
            if change=='reversed':ps.reverse()
            if change=='unrelated':ps[0]['source']='massive'
            if change=='duplicate':ps[1]['source']='strong'
            if change=='label':p['tiles'][0]['label']='weak structure'
            if change=='false':ps[0]['usable']=False
            if change=='missing':del p['semantic_decomposition']
            self.assertIsNone(d.audit(p,w),change)
        self.assertIsNone(d.audit(composition(),word('not strong foundation','not robust')))
    def test_legitimate_indivisible_fallback(self):
        w=word('buy into that','accept an idea');p=fixtures.plan();p['semantic_decomposition']={'status':'inseparable','reason':'Literal purchase and physical entry are misleading for accepting an idea.','parts':[{'source':'buy','label':'buy','sense':'part of lexicalized acceptance expression','visual_cue':'Purchase of goods would misteach the contextual meaning.','usable':False},{'source':'into that','label':'into that','sense':'adoption of an idea','visual_cue':'Physical entry into a place is unrelated.','usable':False}]}
        self.assertIsNotNone(d.audit(p,w));self.assertIsNotNone(v.validate(p,w,False))
        p['semantic_decomposition']['parts'][0]['usable']=True;p['semantic_decomposition']['parts'][1]['usable']=True
        self.assertIsNone(d.audit(p,w))
    def test_provider_boundary_filters_bad_rows_and_single_word_stays(self):
        task={'items':[{'id':1,**word('strong foundation','robust base')},{'id':2,**word('flustered','overwhelmed')}]}
        p=composition();del p['semantic_decomposition'];r=fixtures.reply({'items':[p,{'id':2,'method':'direct'}]})
        with patch.object(v,'vision',return_value=r) as vision:
            result=json.loads(v.review_response(None,'stub',task,[]).output_text)
            self.assertIn('SEMANTIC DECOMPOSITION V6.6',vision.call_args.args[2]);self.assertEqual([x['id'] for x in result['items']],[2]);self.assertEqual(vision.call_count,1)
        with patch.object(v,'vision',return_value=fixtures.reply({'items':[composition()]})):
            result=json.loads(v.review_response(None,'stub',task,[]).output_text)
            self.assertEqual(result['items'][0]['semantic_decomposition']['revision'],d.REVISION)
    def test_deferred_only_for_full_recovery_budget(self):
        w={'id':1,**word('strong foundation','robust base')};p=composition();p.update(decision='none',kind='text',method='text_only',evidence=[]);p['semantic_decomposition']['deferred']=True
        r=fixtures.reply({'items':[p]});self.assertEqual(json.loads(d.gate_response(r,{'items':[w]}).output_text)['items'],[])
        self.assertEqual(json.loads(d.gate_response(r,{'items':[w],'coverage_recovery':True,'max_plans':1}).output_text)['items'],[])
    def test_old_v65_plan_not_reused(self):
        import sqlite3
        w=word('strong foundation','robust base')
        with sqlite3.connect(':memory:') as conn:
            v.init(conn);conn.execute('INSERT INTO visual_meaning_plans_v65 VALUES(?,?,?)',('a',v.digest(w),json.dumps(fixtures.plan())))
            self.assertIsNone(v.load_plan(conn,'a',w));self.assertEqual(conn.execute('SELECT COUNT(*) FROM visual_meaning_plans_v65').fetchone()[0],1)

class AutomaticPipeline(unittest.TestCase):
    def setUp(self):
        self.f=fixtures.V60();self.f.setUp();self.addCleanup(self.f.tearDown)
        self.key='a'*32
    def save(self,w):
        data=deepcopy(self.f.old);data['segments']=[{'id':'1','start':0,'end':5,'text':w['phrase']}];data['analysis']['vocabulary']=[w]
        with self.f.db('admin') as conn:conn.execute('UPDATE lessons SET id=?,data=?',(self.key,json.dumps(data)))
        return data
    def run_queue(self,raw=None,passed=True):
        def qa(model,task,images):
            self.assertEqual(len(images),3);self.assertEqual(task['semantic_decomposition']['status'],'composable')
            return fixtures.reply({k:True for k in v.QA_FLAGS}|{'composition_ok':passed,'target_index':3,'reason':'mock QA','visual_guess':'two components and their combination','evidence':['first','second','combined']})
        def runner(owner,key,lang):
            self.assertEqual(owner,'member-v66')
            return v.upgrade(key,lang,db_for=self.f.db,lock=threading.Lock(),request_review=lambda m,t,i:v.review_response(None,m,t,i),request_qa=qa,render=self.f.render,backup=lambda *a:None,public_access=False)
        q=AutoVisualJobs(self.f.db,runner)
        with patch.object(v,'vision',return_value=fixtures.reply({'items':[raw] if raw else []})) as plan:
            q.enqueue('member-v66',self.key,'vi');q.queue.join();self.plan_calls=plan.call_count
        with self.f.db('admin') as conn:return q.status(conn,self.key)
    def test_new_known_expression_automatic(self):
        original=self.save(word('none of my business','không phải việc của tôi'))
        self.assertEqual(self.run_queue()['status'],'complete');self.assertEqual(self.plan_calls,0);self.assertEqual(self.f.renders,1)
        saved=self.f.saved();w=art.words(saved)[0];self.assertEqual([t['label'] for t in w[art.FIELD]['tiles']],['none of','my business','none of my business']);self.assertEqual(w[v.FIELD]['semantic_decomposition']['revision'],d.REVISION)
        self.assertEqual(w['thinking'],art.words(original)[0]['thinking']);self.assertEqual(saved['segments'],original['segments']);self.assertEqual(saved['analysis']['grammar'],original['analysis']['grammar'])
    def test_unverified_generic_plan_never_renders(self):
        original=self.save(word('strong foundation','robust base'));p=composition();del p['semantic_decomposition']
        self.assertEqual(self.run_queue(p)['status'],'partial');self.assertEqual(self.f.renders,0);self.assertEqual(self.f.saved(),original)
    def test_generic_audit_approved_then_image_qc(self):
        self.save(word('strong foundation','robust base'));self.assertEqual(self.run_queue(composition())['status'],'complete');self.assertEqual(self.plan_calls,1);self.assertEqual(self.f.renders,1)
    def test_bad_visual_retains_original(self):
        original=self.save(word('none of my business','không phải việc của tôi'));self.assertEqual(self.run_queue(passed=False)['status'],'partial');self.assertEqual(self.f.saved(),original)
if __name__=='__main__':unittest.main()
