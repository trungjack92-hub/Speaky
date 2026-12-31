import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

import lesson_versions
import visual_meaning_v60 as v
import visual_word_building as art
import test_visual_meaning_v60 as base
from test_smart_vocabulary_selection_v11 import card,old_none,none_plan
from scripts.install_visual_coverage_v12 import install


PHRASES=['locked in place','come to a standstill','break the cycle','turn back the clock',
         'run out of time','hold things together','make room for change','keep pace',
         'reach a limit','move forward','open the door','face the consequences']


def current_none(w):
    w=old_none(w)
    w[v.FIELD]['text_review_revision']=v.TEXT_REVIEW_REVISION
    w[art.REVIEW_FIELD]={'version':4,'priority':'core','descriptor_hash':v.digest(w),'story_revision':1,'landscape_revision':1}
    return w


def contrast(item):
    phrase=item['phrase']
    p=base.plan()
    p.update(id=item['id'],target_meaning=item['meaning'],
             reason='Compare free movement and the same mechanism visibly blocked.',
             evidence=['mechanism has clear travel path','same mechanism prevented from moving by a stop'],
             tiles=[base.tile('Free to move','free motion','a simple mechanism on a rail with clear travel path'),
                    base.tile(phrase,'movement blocked','same rail and mechanism visibly immobilized by a fixed stop')])
    return p


class CoverageTests(unittest.TestCase):
    def setUp(self):
        self.f=base.V60()
        self.f.setUp()
        self.addCleanup(self.f.tearDown)

    def save(self,words):
        data=deepcopy(self.f.old)
        data['segments']=[{'id':'1','start':0,'end':20,'text':'. '.join(w['phrase'] for w in words)}]
        data['analysis']['vocabulary']=words
        with self.f.db('admin') as c:
            c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        return data

    def words(self,prior=False,n=12):
        rows=[card(p,'blocked motion' if i<2 else 'meaning in context','Spoken expression') for i,p in enumerate(PHRASES[:n])]
        return [current_none(w) for w in rows] if prior else rows

    def reviewer(self,calls,selected=2):
        def review(model,task,images):
            calls.append(task)
            self.assertEqual(images,[])
            recovering=task.get('coverage_recovery',False)
            return base.reply({'items':[contrast(w) if recovering and i<selected else dict(none_plan(),id=w['id'],reason=none_plan()['reason']+' For '+w['phrase']+'.') for i,w in enumerate(task['items'])]})
        return review

    def test_new_lesson_twelve_text_rows_get_one_recovery_and_batch(self):
        data=self.save(self.words())
        calls=[]
        self.f.qa_mode='pass'
        r=self.f.run_job(self.reviewer(calls))
        self.assertEqual((r['remaining'],r['batches'],r['generated']),(0,1,4))
        self.assertEqual(len(calls),5)
        self.assertEqual(len(calls[-1]['items']),12)
        self.assertTrue(calls[-1]['coverage_recovery'])
        saved=self.f.saved()
        self.assertEqual(v.coverage_summary(art.words(saved)),{'illustrated':2,'pending':0,'state':'illustrated'})
        self.assertEqual(self.f.qas,2)
        self.assertEqual(saved['segments'],data['segments'])
        self.assertEqual(saved['analysis']['grammar'],data['analysis']['grammar'])
        self.assertEqual(saved['notes'],data['notes'])
        for old,new in zip(art.words(data),art.words(saved)):
            self.assertEqual(new['phrase'],old['phrase'])
            self.assertEqual(new['thinking'],old['thinking'])
            if new[art.FIELD]['tiles']:
                self.assertEqual(new[art.FIELD]['tiles'][-1]['label'],new['phrase'])
        self.assertEqual(self.f.run_job(lambda *a:self.fail('unexpected call'))['remaining'],0)

    def test_current_zero_image_lesson_reopens_for_one_review(self):
        data=self.save(self.words(prior=True))
        self.assertEqual(v.coverage_summary(art.words(data)),{'illustrated':0,'pending':12,'state':'pending'})
        info=lesson_versions.inspect_video('a',data,lambda rows,*a,**kw:rows,lambda *a:True)
        self.assertEqual(info['image_pending'],12)
        calls=[]
        self.f.qa_mode='pass'
        r=self.f.run_job(self.reviewer(calls))
        self.assertEqual((r['remaining'],r['batches'],r['generated']),(0,1,4))
        self.assertEqual(len(calls),1)

    def test_no_suitable_images_is_honest_and_not_repeated(self):
        self.save(self.words(prior=True))
        calls=[]
        r=self.f.run_job(self.reviewer(calls,selected=0))
        self.assertEqual((r['remaining'],r['batches'],r['generated']),(0,0,0))
        self.assertEqual(v.coverage_summary(art.words(self.f.saved())),{'illustrated':0,'pending':0,'state':'text_only'})
        self.assertEqual(self.f.run_job(lambda *a:self.fail('unexpected repeat'))['remaining'],0)
        self.assertEqual(len(calls),1)

    def test_invalid_coverage_result_keeps_review_pending(self):
        data=self.save(self.words(prior=True,n=3))
        r=self.f.run_job(lambda *a:base.reply({'items':[]}))
        self.assertEqual((r['remaining'],r['batches']),(3,0))
        self.assertEqual(self.f.saved(),data)
        self.assertFalse(r['retryable_rejections'])

    def test_selected_plan_qa_failure_resumes_without_extra_recovery(self):
        self.save(self.words(prior=True,n=3))
        calls=[]
        r=self.f.run_job(self.reviewer(calls,selected=1))
        self.assertEqual((r['remaining'],r['generated'],r['rejected']),(1,0,1))
        self.assertTrue(r['retryable_rejections'])
        self.assertEqual(art.words(self.f.saved())[0][v.FIELD]['coverage_state'],'planned')
        self.f.qa_mode='pass'
        r=self.f.run_job(lambda *a:self.fail('cached plan should resume'))
        self.assertEqual((r['remaining'],r['generated']),(0,2))
        self.assertEqual(len(calls),1)

    def test_basic_rows_excluded_and_candidate_limit_enforced(self):
        rows=[current_none(card('phrase number '+str(i),'meaning','Collocation')) for i in range(30)]
        basic=current_none(card('sing a song','hát'))
        self.save(rows+[basic])
        calls=[]
        r=self.f.run_job(self.reviewer(calls,selected=0))
        self.assertEqual(len(calls),1)
        self.assertEqual(len(calls[0]['items']),v.COVERAGE_LIMIT)
        self.assertNotIn('sing a song',[w['phrase'] for w in calls[0]['items']])
        self.assertEqual(r['remaining'],0)
        self.assertEqual(self.f.run_job(lambda *a:self.fail('unexpected repeat'))['remaining'],0)

    def test_existing_approved_image_skips_coverage(self):
        self.save(self.words(prior=True,n=3))
        self.f.qa_mode='pass'
        self.f.run_job(self.reviewer([],selected=1))
        words=art.words(self.f.saved())
        words[1][v.FIELD].pop('coverage_revision')
        words[1][v.FIELD].pop('coverage_state')
        data=self.save(words)
        self.assertEqual(v.coverage_summary(words)['illustrated'],1)
        self.assertEqual(self.f.run_job(lambda *a:self.fail('unexpected second coverage'))['remaining'],0)
        self.assertEqual(self.f.saved(),data)

    def test_provider_failure_during_normal_review_does_not_recover(self):
        self.save(self.words(n=3))
        calls=[]
        def fail(*args):
            calls.append(1)
            raise TimeoutError()
        r=self.f.run_job(fail)
        self.assertEqual((r['remaining'],r['batches'],len(calls)),(3,0,1))

    def test_repeated_generic_no_image_reasons_not_certified(self):
        data=self.save(self.words(prior=True,n=3))
        r=self.f.run_job(lambda model,task,images:base.reply({'items':[dict(none_plan(),id=w['id']) for w in task['items']]}))
        self.assertEqual((r['remaining'],r['batches']),(3,0))
        self.assertEqual(self.f.saved(),data)

    def test_coverage_sync_copies_approved_image_not_personal_data(self):
        old=self.save(self.words(prior=True,n=3))
        self.f.qa_mode='pass'
        self.f.run_job(self.reviewer([],selected=1))
        source=self.f.saved()
        target=deepcopy(old)
        target['notes']='personal note'
        self.assertTrue(v.propagate(source,target,coverage_only=True))
        self.assertEqual(target['notes'],'personal note')
        self.assertEqual(v.coverage_summary(art.words(target))['illustrated'],1)
        before=deepcopy(target)
        self.assertFalse(v.propagate(source,target,coverage_only=True))
        self.assertEqual(target,before)

    def test_browser_installer_preserves_unrelated_tags_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'index.html'
            p.write_bytes(b'<script src="script.js?v=existing"></script>\n<script src="smart-lesson-upgrade.js?v=x"></script>\n<script src="ads.js?v=3"></script>')
            install(p)
            after=p.read_bytes()
            self.assertEqual(after.count(b'visual-coverage-v12'),2)
            self.assertIn(b'ads.js?v=3',after)
            install(p)
            self.assertEqual(p.read_bytes(),after)


if __name__=='__main__':unittest.main()
