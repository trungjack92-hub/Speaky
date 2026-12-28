import copy,hashlib,json,sqlite3,unittest
from unittest.mock import patch
from fastapi import FastAPI,Request
from fastapi.testclient import TestClient
from starlette.requests import Request as StarletteRequest
import chat_room as chat
import copyright_checker_v2 as v2
import copyright_checker_v21 as v21
from test_copyright_checker_v2 import V2Tests
from test_copyright_checker_v1 import CopyrightTests,LESSON

class SectionTests(unittest.TestCase):
    def sample(self):
        data=V2Tests().sample()
        data['analysis']['grammar']=[
          dict(title='Adjective phrase',pattern='look + adjective',explanation='Describes appearance.',example='Your new room looks lovely.',original='SECRET ORIGINAL',examples=['The garden looks lovely.']),
          dict(title='Copied',pattern='a pattern',explanation='Example',example='I have a pile of rubbish here.')]
        data['analysis']['overview']={'summary':'A cooking challenge.','takeaway':'Practise adjectives.','extra':'SECRET EXTRA'}
        return data
    def test_only_approved_independent_fields(self):
        data=self.sample();original=copy.deepcopy(data);db=sqlite3.connect(':memory:')
        cards=v21.sections(data);self.assertEqual(len(cards),2)
        self.assertNotIn('SECRET',json.dumps(cards))
        self.assertFalse(v21.reviewed(db,LESSON,data))
        v21.save(db,LESSON,data,[cards[1]['id']],'Independent examples reviewed',True,'admin',v21.revision(data))
        self.assertEqual([x['kind'] for x in v21.reviewed(db,LESSON,data)],['grammar'])
        self.assertEqual(data,original)
        self.assertTrue(v21.mark(data));self.assertFalse(v21.needs_upgrade(data))
        data['analysis']['grammar'][0]['example']='My chair looks lovely.'
        self.assertEqual(v21.reviewed(db,LESSON,data),[])
    def test_revocation(self):
        data=self.sample();db=sqlite3.connect(':memory:');rev=v21.revision(data)
        ids=[x['id'] for x in v21.sections(data)]
        v21.save(db,LESSON,data,ids,'Independent material reviewed',True,'admin',rev)
        v21.save(db,LESSON,data,[],'',False,'admin',rev)
        self.assertFalse(v21.reviewed(db,LESSON,data))

class ProjectionTests(CopyrightTests):
    def test_reviewed_normal_lesson_no_transcript(self):
        self.data.update(SectionTests().sample())
        with self.db('admin') as db:db.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(self.data),LESSON))
        self.req('publish','admin')
        initial=self.req('open').json()['data']
        self.assertTrue(initial['reviewed_lesson']);self.assertEqual(len(initial['analysis']['grammar']),2)
        with self.catalog() as c:
            raw=json.loads(c.execute('SELECT data FROM public_lessons WHERE id=?',(LESSON,)).fetchone()[0])
            cards=v2.candidates(raw);sections=v21.sections(raw)
            v2.save(c,LESSON,raw,[cards[0]['id']],'Independent phrases reviewed',True,'admin',v2.revision(raw))
            v21.save(c,LESSON,raw,[sections[1]['id']],'Independent grammar reviewed',True,'admin',v21.revision(raw))
        result=self.req('open').json()['data']
        self.assertTrue(result['reviewed_lesson']);self.assertEqual(len(result['analysis']['vocabulary']),4)
        self.assertEqual(result['analysis']['vocabulary'][0]['_speaky_vocab_timing'],{'start':1,'end':4})
        self.assertEqual(len(result['analysis']['grammar']),2);self.assertNotIn('overview',result['analysis'])
        self.assertNotIn('SECRET TRANSLATION',json.dumps(result));self.assertNotIn('history_id',result)
        self.assertNotIn('segments',result);self.assertNotIn('transcript',result)
        with self.db('member') as c:self.assertEqual(c.execute('SELECT COUNT(*) FROM lessons').fetchone()[0],0)

def req(admin,chat_cookie):
    return StarletteRequest({'type':'http','headers':[(b'cookie',f'{chat.ADMIN_COOKIE}={admin}; {chat.CHAT_COOKIE}={chat_cookie}'.encode())]})

class AccountTests(unittest.TestCase):
    def test_conflicting_and_bound_cookies(self):
        old=chat._encode('member-token','jackn')
        self.assertTrue(chat.conflicting_chat_session(req('admin-cookie',old)))
        linked=chat._encode('bridge-token','Admin',hashlib.sha256(b'admin-cookie').hexdigest())
        self.assertTrue(chat.bound_admin_chat(req('admin-cookie',linked)))
        self.assertFalse(chat.conflicting_chat_session(req('admin-cookie',linked)))
        self.assertTrue(chat.conflicting_chat_session(req('another-cookie',linked)))
        self.assertTrue(chat.conflicting_chat_session(req('admin-cookie','invalid')))
    def test_normal_login_expires_admin_cookie(self):
        app=FastAPI();app.include_router(chat.router);client=TestClient(app)
        client.cookies.set(chat.ADMIN_COOKIE,'old')
        with patch.object(chat,'upstream',return_value={'token':'member-token','name':'jackn'}):
            response=client.post('/api/chat/login',json={'email':'test@example.com','password':'password123'})
        self.assertEqual(response.status_code,200,response.text)
        self.assertTrue(any(x.startswith(chat.ADMIN_COOKIE+'=""') and 'Max-Age=0' in x for x in response.headers.get_list('set-cookie')))
        cookie=response.cookies.get(chat.CHAT_COOKIE)
        self.assertTrue(chat.conflicting_chat_session(req('old',cookie)))

if __name__=='__main__':unittest.main()
