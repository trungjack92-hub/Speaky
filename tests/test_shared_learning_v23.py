import copy,json,unittest
from test_copyright_checker_v1 import CopyrightTests,LESSON
from test_copyright_checker_v21 import SectionTests
import copyright_shared_learning_v23 as shared

class SharedTests(CopyrightTests):
    def test_equal_admin_member_lists_and_order(self):
        self.data.update(SectionTests().sample())
        for i,word in enumerate(self.data['analysis']['vocabulary']):
            word.update(topic_group=['Pie','Confidence'][i%2],topic_group_order=i+1,topic_priority='core')
        self.data['analysis']['vocabulary'][0]['segments']=[{'text':'PRIVATE NESTED CAPTIONS'}]
        original=copy.deepcopy(self.data)
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(self.data),LESSON))
        self.req('publish','admin')
        member=self.req('open').json()['data'];admin=self.req('open','admin').json()['data']
        for key in ('vocabulary','grammar'):
            copy_member=copy.deepcopy(member['analysis'][key])
            for row in copy_member:row.pop('_speaky_vocab_timing',None)
            self.assertEqual(copy_member,shared.learning(admin)[key])
        self.assertEqual(len(member['analysis']['vocabulary']),4)
        self.assertEqual(member['analysis']['vocabulary'][0]['topic_group'],'Pie')
        self.assertNotIn('PRIVATE NESTED CAPTIONS',json.dumps(member))
        self.assertNotIn('transcript',member);self.assertNotIn('segments',member)
        self.assertEqual(self.data,original)
        self.embed=False
        from copyright_checker_v1 import ensure
        ensure(self.catalog,self.data['youtube_id'],True)
        result=self.req('open').json()['data']
        self.assertNotIn('analysis',result)
    def test_sync_same_source_only(self):
        source=SectionTests().sample()
        target=copy.deepcopy(source)
        target['analysis']['vocabulary']=[];target['analysis']['grammar']=[]
        self.assertTrue(shared.sync(source,target))
        self.assertEqual(target['analysis'],source['analysis'])
        self.assertFalse(shared.sync(source,target))
        target['clip_start']=80;target['analysis']['vocabulary']=[]
        self.assertFalse(shared.sync(source,target))
        self.assertFalse(target['analysis']['vocabulary'])
        self.assertTrue(shared.mark(source));self.assertFalse(shared.needs_upgrade(source))

if __name__=='__main__':unittest.main()
