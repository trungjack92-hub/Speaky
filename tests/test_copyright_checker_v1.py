import json,os,sqlite3,tempfile,time,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from fastapi import FastAPI,HTTPException,Request
from fastapi.testclient import TestClient
import copyright_checker_v1 as cc
from public_feed import build_public_router,init

VID='aBcDeFG1234'
LESSON='a'*32
OTHER='b'*32
class CopyrightTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)
        self.env=patch.dict(os.environ,{'YOUTUBE_DATA_API_KEY':'secret-test-key'});self.env.start()
        self.license='youtube';self.embed=True;self.privacy='public';self.api_status=200;self.calls=0
        self.mock=patch.object(cc.requests,'get',side_effect=self.fetch);self.mock.start()
        for owner in ('admin','member'):
            with self.db(owner) as c:
                c.execute('CREATE TABLE lessons(id TEXT PRIMARY KEY,kind TEXT,title TEXT,created REAL,data TEXT,audio BLOB)')
        self.data={'youtube_id':VID,'title':'Video','transcript':'SECRET FULL TRANSCRIPT','segments':[{'text':'SECRET TEXT'}],'analysis':{'dialogue':['SECRET TRANSLATION'],'vocabulary':[]},'clip_start':0,'clip_end':20}
        with self.db('admin') as c:c.execute('INSERT INTO lessons VALUES(?,?,?,?,?,?)',(LESSON,'YouTube','Video',time.time(),json.dumps(self.data),b'PRIVATE AUDIO'))
        app=FastAPI()
        @app.middleware('http')
        async def actor(req:Request,call):
            role=req.headers.get('x-role','member');req.state.actor=SimpleNamespace(role=role,owner=role,name=role)
            return await call(req)
        app.include_router(build_public_router(self.catalog,self.db,lambda *args:[]))
        self.client=TestClient(app)
    def tearDown(self):self.mock.stop();self.env.stop();self.tmp.cleanup()
    def db(self,owner):return sqlite3.connect(self.path/(owner+'.db'))
    def catalog(self):return self.db('admin')
    def fetch(self,url,**kw):
        self.calls+=1;self.assertEqual(url,cc.API);self.assertEqual(kw['params']['id'],VID)
        return SimpleNamespace(status_code=self.api_status,json=lambda:{'items':[{'id':VID,'status':{'license':self.license,'embeddable':self.embed,'privacyStatus':self.privacy},'snippet':{'title':'Original title','channelTitle':'Original creator'}}]})
    def req(self,path,role='member',body=None):
        return self.client.post('/api/community/'+path,headers={'x-role':role},json=body or {'id':LESSON})
    def confirm(self,basis='written_permission'):
        return cc.review(self.catalog,VID,'admin',basis,'Written agreement ref #123','Original creator; documented license https://creativecommons.org/licenses/by/3.0/' if basis=='cc_by' else 'Original creator; documented license',True)
    def test_standard_and_cc_need_attestation(self):
        self.assertEqual(cc.ensure(self.catalog,VID)['scope'],'embed_only')
        self.assertEqual(cc.ensure(self.catalog,VID)['scope'],'embed_only');self.assertEqual(self.calls,1)
        with self.assertRaises(HTTPException):self.confirm('cc_by')
        with self.assertRaises(HTTPException):cc.review(self.catalog,VID,'admin','written_permission','x','y',False)
        self.license='creativeCommon'
        self.assertEqual(cc.ensure(self.catalog,VID,True)['scope'],'embed_only')
        self.assertEqual(self.confirm('cc_by')['scope'],'full')
        self.license='youtube';self.assertEqual(cc.ensure(self.catalog,VID,True)['scope'],'embed_only')
        self.assertEqual(self.confirm()['scope'],'full')
        self.embed=False;self.assertEqual(cc.ensure(self.catalog,VID,True)['scope'],'link_only')
        self.privacy='unlisted';self.assertEqual(cc.ensure(self.catalog,VID,True)['scope'],'unavailable')
        self.api_status=403;self.assertEqual(cc.ensure(self.catalog,VID,True)['scope'],'unavailable')
    def test_preview_never_imports_then_permission_and_revocation(self):
        res=self.req('publish','admin');self.assertEqual(res.status_code,200);self.assertTrue(res.json()['preview_only'])
        res=self.req('open');self.assertEqual(res.status_code,200)
        info=res.json();self.assertTrue(info['restricted_preview']);self.assertTrue(info['data']['can_embed'])
        self.assertNotIn('SECRET',res.text);self.assertNotIn('audio',info['data'])
        with self.db('member') as c:self.assertEqual(c.execute('SELECT COUNT(*) FROM lessons').fetchone()[0],0)
        self.confirm()
        res=self.req('open');self.assertEqual(res.status_code,200);self.assertNotIn('SECRET FULL TRANSCRIPT',res.text)
        self.assertIn('SECRET FULL TRANSCRIPT',self.req('open','admin').text)
        self.assertIn('Original creator',res.text);self.assertNotIn('Written agreement ref',res.text)
        key=res.json()['data']['history_id']
        self.assertTrue(cc.imported_allowed(self.catalog,self.db,'member',key))
        self.assertTrue(cc.imported_youtube(self.db,'member',key))
        with self.db('member') as c:self.assertIsNone(c.execute('SELECT audio FROM lessons WHERE id=?',(key,)).fetchone()[0])
        cc.review(self.catalog,VID,'admin','restricted','','',False)
        self.assertFalse(cc.imported_allowed(self.catalog,self.db,'member',key))
        self.assertTrue(self.req('open').json()['restricted_preview'])
        with self.db('member') as c:self.assertIn('SECRET FULL TRANSCRIPT',c.execute('SELECT data FROM lessons WHERE id=?',(key,)).fetchone()[0])
        self.assertEqual(self.req('publish',body={'id':key}).status_code,403)
        with self.catalog() as c:self.assertIn('SECRET FULL TRANSCRIPT',c.execute('SELECT data FROM lessons WHERE id=?',(LESSON,)).fetchone()[0])
    def test_legacy_approved_and_unavailable(self):
        with self.catalog() as c:
            init(c);c.execute('INSERT INTO public_lessons VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',(LESSON,'admin','admin',LESSON,'YouTube','Video',json.dumps(self.data),None,'General',time.time(),0,'approved','rev'))
        self.api_status=403
        data=self.req('open').json()
        self.assertTrue(data['restricted_preview']);self.assertIsNone(data['data']['youtube_url'])
        self.assertNotIn('transcript',data['data'])
        feed=self.client.get('/api/community/feed').json()
        self.assertIsNone(feed['items'][0]['youtube_id'])
        self.assertTrue(feed['items'][0]['preview_only'])
        self.assertEqual(self.req('approve').status_code,403)
    def test_url_parsing_and_non_youtube(self):
        self.assertEqual(cc.video_id('https://youtu.be/'+VID+'?x=3'),VID)
        self.assertEqual(cc.video_id('https://www.youtube.com/watch?v='+VID),VID)
        self.assertIsNone(cc.video_id('https://youtube.com.evil.test/watch?v='+VID))
        self.assertEqual(cc.source('YouTube',{'media_source':'omny'}),(False,None))
        self.assertTrue(cc.imported_allowed(self.catalog,self.db,'member',OTHER))

if __name__=='__main__':unittest.main()
