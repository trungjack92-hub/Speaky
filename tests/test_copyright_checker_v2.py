import copy,json,sqlite3,unittest
from fastapi import HTTPException
import copyright_checker_v2 as v2
from test_copyright_checker_v1 import CopyrightTests,LESSON,VID

class V2Tests(unittest.TestCase):
    def sample(self):
        return {'youtube_id':VID,'transcript':'I have a pile of rubbish here. And now it looks stunning today.',
          'segments':[{'text':'I have a pile of rubbish here.','start':1,'end':4},{'text':'And now it looks stunning today.','start':4,'end':8}],
          'analysis':{'dialogue':[{'text':'SECRET'}],'segment_translations':[{'translation':'SECRET'}],'vocabulary':[
            {'phrase':'a pile of rubbish','meaning':'một đống rác','category':'Collocation','example':'My desk looks like a pile of rubbish.'},
            {'phrase':'looks stunning','meaning':'trông rất đẹp','category':'Spoken expression','example':'Your garden looks stunning.'},
            {'phrase':'What do you think this pie looks like?','meaning':'question','category':'Sentence pattern'},
            {'phrase':'this is a very long unhelpful full sentence','meaning':'long','category':'Collocation'}]}}
    def test_review_stale_revocation_and_original(self):
        data=self.sample();original=copy.deepcopy(data);db=sqlite3.connect(':memory:')
        cards=v2.candidates(data);self.assertEqual(len(cards),2)
        sel=[x['id'] for x in cards]
        self.assertEqual(v2.reviewed(db,LESSON,data),[])
        with self.assertRaises(HTTPException):v2.save(db,LESSON,data,sel,'Review basis',False,'admin',v2.revision(data))
        v2.save(db,LESSON,data,sel,'Checked independent cards',True,'admin',v2.revision(data))
        self.assertEqual(len(v2.reviewed(db,LESSON,data)),2)
        self.assertEqual(data,original)
        modified=copy.deepcopy(data);modified['analysis']['vocabulary'][0]['example']='Changed'
        self.assertFalse(v2.reviewed(db,LESSON,modified))
        v2.save(db,LESSON,data,[],'',False,'admin',v2.revision(data))
        self.assertFalse(v2.reviewed(db,LESSON,data))
        self.assertTrue(v2.needs_upgrade(data));self.assertTrue(v2.mark(data));self.assertFalse(v2.needs_upgrade(data))
    def test_member_redaction_retains_timing_and_admin_data(self):
        data=self.sample();original=copy.deepcopy(data)
        clean=v2.member_view(data,'member')
        self.assertNotIn('transcript',clean);self.assertNotIn('segments',clean);self.assertNotIn('SECRET',json.dumps(clean))
        self.assertEqual(clean['analysis']['vocabulary'][0]['_speaky_vocab_timing'],{'start':1,'end':4})
        self.assertEqual(v2.member_view(data,'admin'),original);self.assertEqual(data,original)
    def test_contiguous_selected_guard(self):
        data=self.sample();data['transcript']='a pile of rubbish looks stunning today'
        data['analysis']['vocabulary'][1]['phrase']='looks stunning today'
        with self.assertRaises(HTTPException):v2.check_selection(data,[x['id'] for x in v2.candidates(data)])

class V2RouterTests(CopyrightTests):
    def test_v2_public_projection(self):
        self.data.update(V2Tests().sample())
        with self.db('admin') as c:c.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(self.data),LESSON))
        self.req('publish','admin')
        with self.catalog() as c:
            data=json.loads(c.execute('SELECT data FROM public_lessons WHERE id=?',(LESSON,)).fetchone()[0])
            cards=v2.candidates(data)
            v2.save(c,LESSON,data,[cards[0]['id']],'Ordinary expression and independent example',True,'admin',v2.revision(data))
        response=self.req('open');self.assertEqual(response.status_code,200)
        self.assertEqual(len(response.json()['data']['analysis']['vocabulary']),4)
        self.assertNotIn('segments',response.json()['data']);self.assertNotIn('SECRET',response.text)
        with self.db('member') as c:self.assertEqual(c.execute('SELECT COUNT(*) FROM lessons').fetchone()[0],0)
        with self.catalog() as c:
            raw=json.loads(c.execute('SELECT data FROM public_lessons WHERE id=?',(LESSON,)).fetchone()[0]);raw['analysis']['vocabulary'][0]['meaning']='changed'
            c.execute('UPDATE public_lessons SET data=? WHERE id=?',(json.dumps(raw),LESSON))
        self.assertEqual(self.req('open').json()['data']['analysis']['vocabulary'][0]['meaning'],'changed')
