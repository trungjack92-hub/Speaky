import unittest
import visual_word_building_v4 as v4

class V41FilterTest(unittest.TestCase):
    def test_wrapper_selection(self):
        words=[{'phrase':p} for p in ['Visually, it looks stunning','looks stunning','I think it probably looks like a pile of rubbish','a pile of rubbish','pile of rubbish',"it doesn't look stunning",'sort through a pile of rubbish','looks stunning but tastes terrible','it looks stunning']]
        self.assertEqual([v4.duplicate_target(w,words) for w in words],['looks stunning',None,'a pile of rubbish',None,'a pile of rubbish',None,None,None,'looks stunning'])
        self.assertIsNone(v4.duplicate_target(words[0],[words[0]]))
        for i in (0,2,4,8):
            plan=v4.fixed_decision(words[i],words)
            self.assertEqual(plan['decision'],'duplicate')
            self.assertFalse('tiles' in plan)
    def test_preserve_existing_v4_duplicate(self):
        a={'phrase':'sort through a pile of rubbish'};b={'phrase':'a pile of rubbish'}
        self.assertIsNone(v4.duplicate_target(a,[a,b]))
        # Old AI review validation unchanged; no automatic hiding by overlap.
        self.assertTrue(v4.allowed_duplicate(a,b['phrase'],[a,b]))
