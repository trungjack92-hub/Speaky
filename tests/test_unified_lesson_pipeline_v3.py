import unittest,copy,ast
from pathlib import Path
import lesson_pipeline_v3 as p
import vocabulary_extraction_v53 as e
import lesson_versions as versions
import semantic_vocabulary_v2 as topics
import vocabulary_chunks_v52 as chunks

def ground(words,cues,limit=None):
    source=' '.join(c['text'] for c in cues if not c.get('uncertain')).lower()
    return [w for w in words if w['phrase'].lower() in source]

def lesson(media='omny'):
    phrases=['build momentum','take responsibility','raise the bar','bounce back','steady progress','public spending','economic growth','long term plan','high priority','keep moving','make sense','clear goals','strong results']
    w=[{'phrase':x,'meaning':'meaning','category':'Collocation','thinking':{'ok':True},**topics._meta('Topic',1,'core','Collocation')} for x in phrases]
    cues=[{'id':'1','start':0,'end':151,'text':'. '.join(phrases)+'. '+('Some other ordinary words in a clear caption. '*40)}]
    d={'media_source':media,'clip_start':0,'clip_end':151,'segments':cues,'analysis':{'vocabulary':w,'overview':{'summary':'s','takeaway':'t'},'grammar':[],'segment_translations':[{'id':'1','translation':'Translation'}]}}
    return d
def info(d):return versions.inspect_video('test',d,ground,lambda x,y:bool(x and x.get('ok')))
class PipelineTests(unittest.TestCase):
    def test_13_not_forced_to_15_on_both_media(self):
        for media in ('omny','youtube'):
            d=lesson(media);w=d['analysis']['vocabulary']
            self.assertEqual(e.target(d),15);self.assertEqual(e.pending(d),2)
            self.assertTrue(p.initial_coverage(d,{'checked_ids':['1'],'exhausted':True},w))
            i=info(d);self.assertEqual(i['extraction_pending'],0);self.assertTrue(i['ready'])
            self.assertGreater(i['image_pending'],0)
            self.assertEqual(i['components']['visual_building']['status'],'optional')
            self.assertEqual(i['components']['visual_building']['version'],versions.LEGACY)
            self.assertTrue(versions.stamp_if_ready(d,i))
            self.assertEqual(info(d)['status'],'current')
            self.assertEqual(len(w),13)
    def test_no_fake_pass_on_missing_caption_or_dropped_word(self):
        for review in ({'checked_ids':[],'exhausted':True},{'checked_ids':['1'],'exhausted':False},{'checked_ids':['1','1'],'exhausted':True}):
            d=lesson();self.assertFalse(p.initial_coverage(d,review,d['analysis']['vocabulary']))
            self.assertEqual(e.pending(d),2)
        d=lesson();raw=d['analysis']['vocabulary']+[{'phrase':'not in source'}]
        self.assertFalse(p.initial_coverage(d,{'checked_ids':['1'],'exhausted':True},raw))
    def test_count_alone_cannot_certify_new_scan(self):
        d=lesson();d['clip_end']=120;d['segments'][0]['end']=120
        self.assertEqual(e.pending(d),0)
        self.assertFalse(p.initial_coverage(d,{},d['analysis']['vocabulary']))
        self.assertEqual(e.pending(d),1)
        self.assertFalse(info(d)['ready'])
    def test_real_core_gap_not_certified(self):
        d=lesson();w=d['analysis']['vocabulary'];p.initial_coverage(d,{'checked_ids':['1'],'exhausted':True},w)
        w[0].pop('thinking')
        self.assertFalse(info(d)['ready']);self.assertFalse(versions.stamp_if_ready(d,info(d)))
    def test_coverage_invalidated_on_caption_or_vocabulary_change(self):
        d=lesson();p.initial_coverage(d,{'checked_ids':['1'],'exhausted':True},d['analysis']['vocabulary'])
        changed=copy.deepcopy(d);changed['segments'][0]['text']+=' changed'
        self.assertGreater(e.pending(changed),0)
        d['analysis']['vocabulary'][0]['phrase']='different'
        self.assertGreater(e.pending(d),0)
    def test_justified_long_pattern_not_repaired_but_routine_still_pending(self):
        d=lesson()
        for phrase,category,why in [('this is a useful long reusable expression','Sentence pattern','Splitting it removes the construction'),('this other long clause has no independent meaning','Collocation','This is simply a long phrase')]:
            d['segments'][0]['text']+=' '+phrase
            d['analysis']['vocabulary'].append({'phrase':phrase,'meaning':'m','category':category,'chunk_keep_reason':why})
        p.initial_chunks(d,ground);w=d['analysis']['vocabulary'];self.assertFalse(chunks.candidate(w[-2],w));self.assertTrue(chunks.candidate(w[-1],w))
    def test_hooks_wired_before_both_save_paths_and_no_implicit_visuals(self):
        src=Path('main.py').read_text();tree=ast.parse(src)
        f=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='youtube_lesson')
        segment=ast.get_source_segment(src,f)
        self.assertLess(segment.index('pipeline_v3.initial_coverage'),segment.index('unified_video.save'))
        self.assertLess(segment.index('pipeline_v3.initial_coverage'),segment.index("store_lesson('YouTube'"))
        self.assertIn('if include_visuals:\n        visuals=meaning_visual.upgrade',src)
        self.assertIn('include_visuals: bool = False',src)

if __name__=='__main__':unittest.main()
