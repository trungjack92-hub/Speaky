import copy, json, threading, unittest
from unittest.mock import patch
from types import SimpleNamespace
import visual_word_building as v1
import visual_word_building_v4 as v4
import visual_storytelling_v1 as story
import vocabulary_quality_v42 as quality
from test_visual_word_building_v4 import V4Tests

class StoryTests(V4Tests):
    def old_none(self,phrase,meaning='meaning',priority='core'):
        w={'phrase':phrase,'meaning':meaning,'thinking':{'original':'keep'},v1.FIELD:{'version':3,'mode':'none','tiles':[]}}
        w[v1.REVIEW_FIELD]={'version':4,'priority':priority,'reason':'Old text-only decision','descriptor_hash':v1.visual_digest(w)}
        return w

    def test_story_migration_retry_preserves_images(self):
        good={'phrase':'looks stunning','meaning':'beautiful',v1.FIELD:{'version':3,'mode':'single','tiles':[self.old('stunning','a'*32)]}}
        good[v1.REVIEW_FIELD]={'version':4,'priority':'core','reason':'Old good image','descriptor_hash':v1.visual_digest(good)}
        original=self.add([self.old_none('stop doubting yourself'),self.old_none('believing in yourself'),self.old_none("there's just no excuse"),good,self.old_none('barely 18 minutes to go'),self.old_none("as delicious as Frank's",priority='extra')])
        self.fail=True
        failed=self.job();self.assertEqual(failed['remaining'],3)
        self.assertEqual(v1.words(self.saved())[0][v1.FIELD]['mode'],'none')
        self.assertEqual(v1.words(self.saved())[3][v1.FIELD],good[v1.FIELD])
        self.fail=False;done=self.job()
        self.assertEqual((done['generated'],done['batches'],done['remaining']),(3,2,0))
        words=v1.words(self.saved())
        self.assertEqual([w[v1.FIELD]['mode'] for w in words],['single','single','single','single','none','none'])
        self.assertEqual(words[3][v1.FIELD],good[v1.FIELD])
        self.assertEqual(words[5],v1.words(original)[5])
        self.assertEqual(v1.words(self.saved('public_lessons')),words)
        self.assertEqual(self.saved()['notes'],'preserved')
        self.assertEqual(self.saved()['segments'],original['segments'])
        self.assertEqual([w['thinking'] for w in words[:3]],[w['thinking'] for w in v1.words(original)[:3]])
        self.assertEqual(len(self.reviews),0)
        self.assertEqual(self.job()['batches'],0)
        self.assertEqual(self.job()['remaining'],0)

    def test_new_abstract_review_and_text_only(self):
        self.add([self.old_none('get cold feet'),self.old_none('in that case')])
        def request(model,task,images):
            self.assertEqual(len(images),0)
            self.reviews.append(task)
            return SimpleNamespace(status='completed',output_text=json.dumps({'items':[
                {'id':1,'decision':'replace','priority':'core','reason':'Clear anxiety scene','mode':'single','tiles':[{'label':'get cold feet','vi':'chùn bước','en':'lose courage','sense':'pre-action anxiety','variant':'hesitation before public speaking','scene':'Fictional adult hesitating nervously backstage before a speech.'}]},
                {'id':2,'decision':'none','priority':'core','reason':'Connector best learned in text.'}]}))
        self.request=request
        self.assertEqual(self.job()['remaining'],0)
        self.assertEqual(self.job()['batches'],0)
        self.assertEqual(len(self.reviews),1)

    def test_approved_story_labels_and_no_forced_split(self):
        for phrase in ('stop doubting yourself','believing in yourself',"there's just no excuse"):
            plan=story.fixed_plan({'phrase':phrase})
            self.assertEqual(len(plan['tiles']),1)
            self.assertEqual(plan['mode'],'single')
            self.assertIsNotNone(v4.validate_plan(plan,{'phrase':phrase},False))
        self.assertTrue(story.wide_scene(story.fixed_plan({'phrase':'stop doubting yourself'})['tiles'][0]))
        self.assertIsNone(story.fixed_plan({'phrase':'What do you think?'}))

if __name__=='__main__':unittest.main()
