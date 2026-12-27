import unittest
from vocabulary_topics import merge, ready, propagate

class TopicsTests(unittest.TestCase):
    def test_preserve_fields_and_deduplicate(self):
        old=[{'phrase':'looks stunning','meaning':'old','thinking':{'difference':'keep'},'category':'Collocation'}]
        new=merge(old,[{'phrase':'Looks stunning','topic_group':'Đánh giá món ăn'}],[{'phrase':'looks stunning','topic_group':'wrong'},{'phrase':'crusty','topic_group':'Kết cấu'}])
        self.assertEqual(len(new),2)
        self.assertEqual(new[0],{**old[0],'topic_group':'Đánh giá món ăn'})
        self.assertTrue(ready(new))
        self.assertNotIn('topic_group',old[0])
    def test_preserve_public_fields_and_require_same_cues(self):
        source={'segments':[{'text':'crusty'}],'analysis':{'vocabulary':[{'phrase':'crusty','topic_group':'Kết cấu'}]}}
        target={'segments':source['segments'],'analysis':{'vocabulary':[{'phrase':'crusty','meaning':'keep'}],'grammar':['keep']},'notes':'keep'}
        self.assertTrue(propagate(source,target))
        self.assertEqual(target['analysis']['vocabulary'][0]['meaning'],'keep')
        self.assertEqual(target['analysis']['grammar'],['keep'])
        self.assertFalse(propagate(source,target))
        self.assertFalse(propagate(source,{'segments':[]}))
    def test_incomplete(self):
        self.assertFalse(ready([{'phrase':'old'}]))

if __name__=='__main__':unittest.main()
