import base64
import json
import unittest
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch

import drawing_sketch_v1 as sketch
import visual_meaning_v60 as v
import visual_word_building as v1
import visual_landscape_v51 as wide
import visual_image_recovery_v62 as recovery
import test_visual_meaning_v60 as base
from test_visual_word_building_v2 import sheet


class DrawingPrompt(unittest.TestCase):
    def test_preserves_provider_settings_and_group_boundaries(self):
        class Images:
            def generate(self, **kwargs):
                self.options = kwargs
                return SimpleNamespace(data=[SimpleNamespace(b64_json=base64.b64encode(b'image').decode())])
        images = Images()
        client = SimpleNamespace(images=images)
        with patch.dict('os.environ', {'SPEAKY_VISUAL_IMAGE_MODEL':'custom-image','SPEAKY_VISUAL_IMAGE_QUALITY':'high'}):
            self.assertEqual(v.generate_batch(client,[{'scene':'realistic photo of a cup','_drawing_group':1},{'scene':'a tree','_drawing_group':2}]), b'image')
        options = images.options
        self.assertEqual((options['model'],options['quality'],options['size'],options['n']),('custom-image','high','1536x1024',1))
        self.assertIn('graphite',options['prompt'])
        self.assertIn('Different group IDs are independent',options['prompt'])
        self.assertIn('"group": 2',options['prompt'])
        v.generate_batch(client,[{'scene':'a cup'}])
        self.assertIn('graphite',images.options['prompt'])
        self.assertIn('no mosaic',images.options['prompt'])

    def test_pack_keeps_complete_groups(self):
        groups=[('a',None,[{},{}]),('b',None,[{},{},{}]),('c',None,[{},{}]),('d',None,[{}])]
        self.assertEqual([[x[0] for x in b] for b in sketch.pack(groups)],[['a','c'],['b','d']])
        self.assertNotIn('_drawing_group',groups[0][2][0])
        self.assertEqual([t['_drawing_group'] for t in sketch.cells(sketch.pack(groups)[0])],[1,1,2,2])


class MultiCard(base.V60):
    def setup_pair(self):
        data=deepcopy(self.old)
        second=deepcopy(v1.words(data)[0])
        second.update(phrase='take it for granted', meaning='coi là hiển nhiên')
        second.pop(v1.FIELD,None)
        data['analysis']['vocabulary'].append(second)
        with self.db('admin') as conn:
            conn.execute('UPDATE lessons SET data=?',(json.dumps(data),))
        self.old=deepcopy(data)
        self.qa_mode='pass'
        self.qas_by_phrase=[]
        self.batch_sizes=[]
        self.render= self.render_group
        self.qa=self.qa_group

    def review_pair(self,model,task,images):
        plans=[]
        for item in task['items']:
            p=base.plan()
            p['id']=item['id']
            if item['phrase']=='take it for granted':
                p['target_meaning']='assume the lead is safe'
                p['tiles'][0].update(label='Protect the lead',scene='protect lead',variant='active defence')
                p['tiles'][1].update(label='Assume the lead is safe',scene='neglect lead',variant='neglect defence')
                p['evidence']=['defenders protect an existing lead','same lead left undefended']
            plans.append(p)
        return base.reply({'items':plans})

    def render_group(self,tiles):
        self.batch_sizes.append(len(tiles))
        return sheet(len(tiles),grid=wide.grid(len(tiles)))

    def qa_group(self,model,task,images):
        self.qas_by_phrase.append((task['phrase'],len(images),task['labels'][-1], [r for _,r in images]))
        return base.V60.qa(self,model,task,images)

    def test_two_cards_one_request_independent_qa_and_anchor(self):
        self.setup_pair()
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['generated'],r['remaining']),(1,4,0))
        self.assertEqual(self.batch_sizes,[4])
        self.assertEqual([(x[0],x[1],x[2]) for x in self.qas_by_phrase],[('buy into that',2,'buy into that'),('take it for granted',2,'take it for granted')])
        self.assertTrue(set(self.qas_by_phrase[0][3]).isdisjoint(self.qas_by_phrase[1][3]))
        self.assertTrue(all(v.reviewed(w) for w in v1.words(self.saved())))
        self.assertEqual(self.saved()['analysis']['grammar'],self.old['analysis']['grammar'])
        self.assertEqual(self.saved()['notes'],self.old['notes'])
        self.assertEqual(self.run_job(self.review_pair)['batches'],0)

    def test_one_card_rejected_does_not_discard_other_card(self):
        self.setup_pair()
        def qa(model,task,images):
            if task['phrase']=='take it for granted':
                return base.reply({'approved':False,'anatomy_ok':False,'reason':'Reject only this set'})
            return self.qa_group(model,task,images)
        self.qa=qa
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['generated'],r['remaining'],r['rejected']),(1,2,1,1))
        a,b=v1.words(self.saved())
        self.assertTrue(v.reviewed(a));self.assertEqual(b,v1.words(self.old)[1])
        self.qa=self.qa_group
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['generated'],r['remaining']),(1,2,0))
        self.assertEqual(self.batch_sizes,[4,2])
        self.assertEqual(v1.words(self.saved())[0],a)

    def test_uncertain_qa_keeps_cropped_candidates(self):
        self.setup_pair()
        def qa(model,task,images):
            if task['phrase']=='take it for granted':return base.reply({})
            return self.qa_group(model,task,images)
        self.qa=qa
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['remaining']),(1,1))
        self.qa=self.qa_group
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['remaining']),(0,0))
        self.assertEqual(self.batch_sizes,[4])

    def test_bad_shared_sheet_recovers_without_approving_fragments(self):
        self.setup_pair()
        def render(tiles):
            self.batch_sizes.append(len(tiles))
            if len(tiles)==4:return b'invalid'
            return sheet(len(tiles),grid=wide.grid(len(tiles)))
        self.render=render
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['remaining'],r['generated']),(3,0,4))
        self.assertEqual(self.batch_sizes,[4,2,2])

    def test_provider_quota_stops_without_paid_fallback(self):
        self.setup_pair()
        class Quota(Exception):
            status_code=429
        def render(tiles):
            self.batch_sizes.append(len(tiles))
            raise Quota()
        self.render=render
        r=self.run_job(self.review_pair)
        self.assertEqual((r['batches'],r['remaining'],r['generated']),(1,2,0))
        self.assertEqual(self.batch_sizes,[4]);self.assertEqual(self.saved(),self.old)

if __name__=='__main__':unittest.main()
