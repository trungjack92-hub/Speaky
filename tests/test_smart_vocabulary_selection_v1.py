import ast
import json
import unittest
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace

import smart_vocabulary_selection_v1 as s
import semantic_vocabulary_v2 as topics
import vocabulary_chunks_v52 as chunks
import vocabulary_extraction_v53 as extraction
import visual_meaning_v60 as visuals
import lesson_versions
import lesson_completion_v32 as completion
import vocabulary_quality_v42 as quality
import test_visual_meaning_v60 as visual_fixture
import test_vocabulary_extraction_v53 as extraction_fixture
import test_vocabulary_chunks_v52 as chunk_fixture


def row(phrase, route=None):
    result={'phrase':phrase,'meaning':'meaning','category':'Collocation','topic_group':'Topic'}
    if route is not None:result[s.ROUTE]=route
    return result


class SelectionRules(unittest.TestCase):
    def test_teacher_examples_filtered_not_common_words(self):
        rejected=['I wanna fight!', 'THEY ALWAYS WIN', 'Learn to love', 'so cold', 'another love', 'sing a song', 'take you somewhere']
        accepted=['pull it off','get over it','make up for it','take it for granted','stand up for someone','come out on top','sing your heart out']
        self.assertEqual([w['phrase'] for w in s.filter_new([row(p) for p in rejected+accepted])],accepted)
        self.assertTrue(s.basic(row('  They always win. ')))
        self.assertFalse(s.basic(row('they always win people over')))

    def test_text_route_is_not_qa_approval(self):
        text=s.select_new(row('come out on top','text'))
        self.assertTrue(s.text_decision(text))
        self.assertFalse(s.no_new_art(text))
        self.assertFalse(visuals.reviewed(text))
        self.assertEqual(visuals.pending([text]),1)
        self.assertFalse(s.no_new_art(s.select_new(row('pull it off','visual'))))
        self.assertTrue(s.text_decision(s.select_new(row('another heart','visual'))))
        self.assertFalse(s.no_new_art(s.select_new(row('another heart','visual'))))
        self.assertIsNone(s.select_new(row('a weak example','skip')))
        injected=row('get over it')
        injected[s.FIELD]={'version':1,'route':'text'}
        injected['visual_building']={'fake':True}
        self.assertFalse(s.no_new_art(s.select_new(injected)))
        self.assertNotIn('visual_building',s.select_new(injected))

    def test_expansion_preserves_old_rows_and_never_readds_basic(self):
        old=[row('sing a song')|{'visual_building':{'asset':'old'},'thinking':{'old':'keep'}}]
        previous=deepcopy(old)
        merged=topics.append_new(old,[row('sing a song'),row('so cold'),row('pull it off','text')])
        self.assertEqual(old,previous)
        self.assertEqual(merged[0],previous[0])
        self.assertEqual([w['phrase'] for w in merged],['sing a song','pull it off'])
        self.assertTrue(s.text_decision(merged[1]))
        self.assertFalse(s.no_new_art(merged[1]))

    def test_topic_additions_preserve_grounding_and_selection(self):
        raw=[row('sing a song')|{'group_id':1},row('pull it off','text')|{'group_id':1},row('invented')|{'group_id':1}]
        cues=[{'text':'sing a song and pull it off'}]
        out=topics._new_rows(raw,{1:('Topic',1)},[],cues,chunk_fixture.ground,0)
        self.assertEqual([w['phrase'] for w in out],['pull it off'])
        self.assertTrue(s.text_decision(out[0]))
        self.assertFalse(s.no_new_art(out[0]))

    def test_chunk_split_does_not_resurrect_basic_phrase(self):
        data=chunk_fixture.lesson('they always win when they pull it off')
        parent=chunks.words(data)[0]
        raw={'decision':'split','children':[row('they always win'),row('pull it off','text')]}
        plan=chunks.validate(raw,parent,[parent],data['segments'],chunk_fixture.ground)
        self.assertEqual([w['phrase'] for w in plan['children']],['pull it off'])
        self.assertTrue(chunks.apply(data,{quality.signature(parent):plan}))
        self.assertEqual(len(chunks.words(data)),2)
        self.assertTrue(s.text_decision(chunks.words(data)[1]))
        self.assertFalse(s.no_new_art(chunks.words(data)[1]))
        self.assertTrue(chunks.displayed_parent(parent,chunks.words(data)))

    def test_only_basic_children_keeps_parent_for_independent_review(self):
        data=chunk_fixture.lesson('i wanna fight and then sing a song')
        parent=chunks.words(data)[0]
        raw={'decision':'split','children':[row('i wanna fight'),row('sing a song')]}
        plan=chunks.validate(raw,parent,[parent],data['segments'],chunk_fixture.ground)
        self.assertEqual(plan['decision'],'keep')
        self.assertTrue(chunks.apply(data,{quality.signature(parent):plan}))
        self.assertEqual(len(chunks.words(data)),1)
        self.assertTrue(s.text_decision(parent))
        self.assertFalse(s.no_new_art(parent))
        self.assertEqual(chunks.pending([parent]),0)

    def test_initial_lesson_filters_before_comparisons(self):
        source=Path('main.py').read_text()
        fn=next(n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name=='youtube_lesson')
        body=ast.get_source_segment(source,fn)
        self.assertLess(body.index('selection_v1.filter_new'),body.index('pending_thinking ='))
        self.assertIn('payload[selection_v1.FLAG]=True',body)
        self.assertIn('payload[completion_v32.FLAG]=True',body)


class PipelineSelection(unittest.TestCase):
    def setUp(self):
        self.fixture=extraction_fixture.ExtractionTests()
        self.fixture.setUp()
        self.addCleanup(self.fixture.tearDown)

    def test_zero_valuable_items_completes_coverage_without_image_calls(self):
        data=deepcopy(self.fixture.old)
        data['segments']=[{'id':'a','start':0,'end':10,'text':'sing a song and they always win'}]
        data['clip_start']=0;data['clip_end']=10
        data['analysis']['vocabulary']=[]
        data['analysis']['segment_translations']=[{'id':'a','translation':'translation'}]
        data[completion.FLAG]=True;data[s.FLAG]=True
        with self.fixture.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        before=lesson_versions.inspect_video('a',data,self.fixture.ground,lambda *a:True)
        self.assertEqual(before['topics_pending'],0)
        self.assertGreater(before['extraction_pending'],0)
        def response(*args):
            return SimpleNamespace(status='completed',output_text=json.dumps({'vocabulary':[row('sing a song'),row('they always win')],'checked_ids':[1],'exhausted':True}))
        result=self.fixture.run_job(response)
        self.assertEqual((result['added'],result['remaining']),(0,0))
        saved=self.fixture.saved()
        info=lesson_versions.inspect_video('a',saved,self.fixture.ground,lambda *a:True)
        self.assertTrue(completion.text_ready(info))
        self.assertEqual(info['image_pending'],0)
        self.assertEqual(saved['analysis']['vocabulary'],[])
        self.assertEqual(self.fixture.run_job(lambda *a:self.fail('unnecessary AI retry'))['remaining'],0)

    def test_coverage_filters_new_rows_and_preserves_old(self):
        data=deepcopy(self.fixture.old)
        data['segments'][0]['text']+=' sing a song'
        data[completion.FLAG]=True;data[s.FLAG]=True
        with self.fixture.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        def response(*args):
            return SimpleNamespace(status='completed',output_text=json.dumps({'vocabulary':[row('sing a song'),row('take responsibility','text'),row('bounce back','visual')],'checked_ids':[1,2],'exhausted':True}))
        result=self.fixture.run_job(response)
        self.assertEqual((result['added'],result['remaining']),(2,0))
        saved=self.fixture.saved()
        words=saved['analysis']['vocabulary']
        self.assertEqual(words[0],data['analysis']['vocabulary'][0])
        self.assertEqual([w['phrase'] for w in words],['build momentum','take responsibility','bounce back'])
        self.assertTrue(s.text_decision(words[1]))
        self.assertFalse(s.no_new_art(words[1]))
        self.assertFalse(s.no_new_art(words[2]))
        self.assertEqual(saved['notes'],data['notes'])

    def test_legacy_basic_skips_but_text_hint_gets_visual_review(self):
        fixture=visual_fixture.V60()
        fixture.setUp();self.addCleanup(fixture.tearDown)
        data=deepcopy(fixture.old)
        old=data['analysis']['vocabulary'][0]
        old['phrase']='sing a song'
        text=s.select_new(row('get over it','text'))
        data['analysis']['vocabulary'].append(text)
        with fixture.db('admin') as c:c.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        def review(model,task,images):
            self.assertEqual([w['phrase'] for w in task['items']],['get over it'])
            self.assertTrue(task['items'][0]['previous_text_only_hint'])
            self.assertEqual(images,[])
            return visual_fixture.reply({'items':[{'id':1,'decision':'none','kind':'text','method':'text_only','target_meaning':'accept an unpleasant situation','evidence':[],'reason':'No faithful visual distinction in this particular context','existing_not_direct':True}]})
        result=fixture.run_job(review)
        self.assertEqual((result['batches'],result['remaining'],result['generated']),(0,0,0))
        saved=fixture.saved()
        self.assertEqual(saved['analysis']['vocabulary'][0],old)
        self.assertEqual(saved['analysis']['vocabulary'][1][visuals.FIELD]['text_review_revision'],visuals.TEXT_REVIEW_REVISION)
        self.assertEqual(fixture.run_job(lambda *a:self.fail('unnecessary repeat review'))['remaining'],0)
        self.assertEqual(fixture.renders,0)


if __name__=='__main__':unittest.main()
