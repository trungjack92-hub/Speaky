import json
import unittest
from copy import deepcopy

import smart_vocabulary_selection_v1 as selection
import visual_meaning_v60 as v
import visual_word_building as art
import lesson_versions
import test_visual_meaning_v60 as base


def card(phrase, meaning, category='Idiom'):
    return {'phrase':phrase,'meaning':meaning,'category':category,
            selection.FIELD:{'version':1,'route':'text'},
            'thinking':{'difference':'keep'}}


def old_none(w):
    w[art.FIELD]={'version':3,'mode':'none','tiles':[]}
    w[v.FIELD]={'version':6,'contrast_revision':v.CONTRAST_REVISION,
                'contrast_method':'text_only','descriptor_hash':v.digest(w),
                'kind':'text','reason':'Old text-only decision'}
    return w


def none_plan():
    return {'decision':'none','kind':'text','method':'text_only',
            'target_meaning':'a personal point of view','evidence':[],
            'reason':'A generic person talking would not distinguish this phrase from other ways of introducing a viewpoint.',
            'existing_not_direct':True}


class ReviewV11(unittest.TestCase):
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

    def legacy_cache(self,w):
        with self.f.db('admin') as c:
            c.execute('INSERT INTO visual_meaning_plans_v64 VALUES(?,?,?)',('a',v.digest(w),json.dumps(none_plan())))
            self.assertIsNone(v.load_plan(c,'a',w))

    def test_old_no_art_reviewed_once_and_basic_stays_excluded(self):
        w=old_none(card("as far as I'm concerned",'theo quan điểm của tôi'))
        self.assertTrue(v.reviewed(w))
        self.assertTrue(v.needs_review(w))
        self.assertEqual(v.pending([w]),1)
        w[v.FIELD]['text_review_revision']=v.TEXT_REVIEW_REVISION
        self.assertEqual(v.pending([w]),1) # V1.2 zero-image coverage pass
        w[v.FIELD].update(coverage_revision=v.COVERAGE_REVISION,coverage_state='reviewed')
        self.assertEqual(v.pending([w]),0)
        self.assertEqual(v.pending([card('sing a song','hát một bài')]),0)

    def test_teacher_examples_batch_and_qa_keep_original_content(self):
        first=old_none(card('like the back of my hand','quen thuộc, biết rất rõ'))
        second=card('came across','tình cờ bắt gặp','Phrasal verb')
        data=self.save([first,second])
        self.legacy_cache(first)
        self.f.qa_mode='pass'
        result=self.f.run_job(lambda *a:self.fail('unnecessary planning call'))
        self.assertEqual((result['batches'],result['generated'],result['remaining']),(1,4,0))
        self.assertEqual((self.f.renders,self.f.qas),(1,2))
        saved=self.f.saved()
        self.assertEqual(saved['segments'],data['segments'])
        self.assertEqual(saved['analysis']['grammar'],data['analysis']['grammar'])
        self.assertEqual(saved['notes'],data['notes'])
        for old,new in zip(art.words(data),art.words(saved)):
            self.assertEqual(new['phrase'],old['phrase'])
            self.assertEqual(new['meaning'],old['meaning'])
            self.assertEqual(new['thinking'],old['thinking'])
            self.assertTrue(v.reviewed(new))
            self.assertEqual(new[art.FIELD]['tiles'][-1]['label'],new['phrase'])
        self.assertEqual(self.f.run_job(lambda *a:self.fail('unnecessary review'))['batches'],0)
        self.assertEqual((self.f.renders,self.f.qas),(1,2))
        restored=art.words(saved)[0]
        self.assertEqual(v.pending([restored]),0)
        self.assertIsNone(v.teacher_visual_plan(restored,'vi'))

    def test_other_sense_does_not_get_chance_scene(self):
        self.assertIsNone(v.teacher_visual_plan(card('came across','seemed unfriendly','Phrasal verb'),'en'))

    def test_general_old_text_only_can_remain_text_after_new_review(self):
        w=old_none(card("as far as I'm concerned",'theo quan điểm của tôi'))
        self.save([w])
        self.legacy_cache(w)
        calls=[]
        def review(model,task,images):
            calls.append(task)
            self.assertTrue(task['items'][0]['previous_text_only_hint'])
            self.assertEqual(images,[])
            return base.reply({'items':[dict(none_plan(),id=1)]})
        r=self.f.run_job(review)
        self.assertEqual((r['remaining'],r['batches'],r['generated']),(0,0,0))
        saved=art.words(self.f.saved())[0]
        self.assertEqual(saved[v.FIELD]['text_review_revision'],v.TEXT_REVIEW_REVISION)
        self.assertEqual(saved['phrase'],w['phrase'])
        self.assertEqual(saved['thinking'],w['thinking'])
        self.assertEqual(self.f.run_job(review)['remaining'],0)
        self.assertEqual(len(calls),2)
        self.assertTrue(calls[-1]['coverage_recovery'])

    def test_qa_reject_never_publishes_unapproved_images(self):
        w=old_none(card('like the back of my hand','biết rất rõ'))
        data=self.save([w])
        result=self.f.run_job(lambda *a:self.fail('unnecessary planning'))
        self.assertEqual((result['rejected'],result['remaining'],result['generated']),(1,1,0))
        self.assertEqual(self.f.saved(),data)

    def test_current_no_art_cannot_overwrite_approved_copy(self):
        w=card('came across','tình cờ bắt gặp','Phrasal verb')
        self.save([w]);self.f.qa_mode='pass'
        self.assertEqual(self.f.run_job()['remaining'],0)
        target=self.f.saved()
        source=deepcopy(target)
        old_none(art.words(source)[0])
        art.words(source)[0][v.FIELD]['text_review_revision']=v.TEXT_REVIEW_REVISION
        before=deepcopy(target)
        self.assertFalse(v.propagate(source,target))
        self.assertEqual(target,before)


if __name__=='__main__':unittest.main()
