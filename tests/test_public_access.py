"""Offline public-mode integration: real web middleware, isolated temporary SQLite,
mock upstream bearer identity only. No production sessions or provider calls."""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient


class PublicAccessTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            "SPEAKY_USERNAME":"jackn",
            "SPEAKY_PASSWORD":"test-only-long-password-123", "SPEAKY_SESSION_SECRET":"x"*48,
            "RAILWAY_VOLUME_MOUNT_PATH":self.tmp.name,
        })
        self.env.start()
        # No public access variable: Railway must now open Home by default.
        os.environ.pop("SPEAKY_PUBLIC_ACCESS",None)
        spec=importlib.util.spec_from_file_location("speaky_public_test",Path(__file__).resolve().parents[1]/"main.py")
        self.main=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.main)
        self.mock=patch.object(self.main,"verified_member",side_effect=lambda r: (
            {"profileId":r.cookies["test-member"],"name":r.cookies["test-member"].title(),
             "expiresAt":int(time.time())+3600} if r.cookies.get("test-member") in ("alice","bob") else None
        ));self.mock.start()
        self.clients=[TestClient(self.main.app,base_url="https://testserver") for _ in range(4)]
        self.guest,self.admin,self.alice,self.bob=self.clients
        self.alice.cookies.set("test-member","alice");self.bob.cookies.set("test-member","bob")
        self.assertEqual(self.admin.post("/login",data={"username":"jackn","password":"test-only-long-password-123"},follow_redirects=False).status_code,303)
        self.admin_key="a"*32;self.alice_key="b"*32;self.bob_key="c"*32
        for owner,key in [("admin",self.admin_key),(self.main.member_actor("alice","Alice").owner,self.alice_key),(self.main.member_actor("bob","Bob").owner,self.bob_key)]:
            with self.main.db_for(owner) as db:
                db.execute("INSERT INTO lessons VALUES(?,?,?,?,?,?)",(key,"YouTube","Lesson "+owner[:5],1,json.dumps({"youtube_id":"abcdefghijk","clip_start":0,"clip_end":100,"transcript":"private content","usage":{"cost":5}}),None))

    def tearDown(self):
        for c in self.clients:c.close()
        self.mock.stop();self.env.stop();self.tmp.cleanup()

    def test_discovery_permissions_read_only_and_existing_lesson(self):
        m=self.main
        vid='Abcdefghijk'
        now=time.time()
        class Provider:
            def fetch(_,topic,when):
                return [{'video_id':vid,'title':'Original title','channel':'Channel','duration':120}] if topic=='News' else []
        m.discovery.run_due(Provider(),now)
        payload={'video_id':vid,'topic':'News'}
        route='/api/admin/discovery/select'
        with patch.object(m,'request_youtube_thinking') as text_ai,patch.object(m,'youtube_lesson') as video_ai,patch('auto_discovery.requests.get') as youtube:
            for client in (self.guest,self.alice,self.admin):
                response=client.get('/api/discovery')
                self.assertEqual(response.status_code,200)
                self.assertEqual(response.json()['categories'][0]['items'][0]['title'],'Original title')
                self.assertNotIn(self.admin_key,response.text)
            self.assertEqual(self.guest.post(route,json=payload).status_code,401)
            self.assertEqual(self.alice.post(route,json=payload).status_code,403)
            self.assertEqual(self.admin.post(route,json={**payload,'topic':'not found'}).status_code,404)
            response=self.admin.post(route,json=payload)
            self.assertEqual(response.json(),{'url':'https://www.youtube.com/watch?v='+vid,'topic':'News'})
            with m.db_for('admin') as conn:
                conn.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps({'youtube_id':vid,'segments':[{'text':'Existing caption'}]}),self.admin_key))
            self.assertEqual(self.admin.post(route,json=payload).json(),{'history_id':self.admin_key})
            self.assertEqual(len(self.admin.get('/api/history').json()),1)
            text_ai.assert_not_called();video_ai.assert_not_called();youtube.assert_not_called()

    def test_smart_upgrade_admin_only_additive_publication_and_import(self):
        m=self.main
        phrase='get back to you'
        data={'segments':[{'id':'1','start':0,'end':4,'text':'Let me get back to you.'}],
              'transcript':'Let me get back to you.','youtube_id':'abcdefghijk','clip_start':0,'clip_end':100,
              'analysis':{'vocabulary':[{'phrase':phrase,'meaning':'reply later'}], 'grammar':[{'title':'Keep'}]},
              'related_context':{'vi':{'blocks':[{'text':'Keep context'}]}},'usage':{'cost':5}}
        comparison={'ordinary':'answer you later','ordinary_focus':'Direct answer later.',
                    'source_focus':'Return to the conversation.','difference':'Both are natural; get back suggests recontact.',
                    'word_choices':[{'term':'get back','reason':'Signals returning.'}]}
        with m.db_for('admin') as conn:
            conn.execute('UPDATE lessons SET data=?,audio=? WHERE id=?',(json.dumps(data),b'keep-audio',self.admin_key))
        self.assertEqual(self.admin.post('/api/community/publish',json={'id':self.admin_key,'topics':['News','Science']}).status_code,200)
        imported=self.alice.post('/api/community/open',json={'id':self.admin_key}).json()['data']['history_id']
        with m.db_for('admin') as conn:
            original_pub=conn.execute('SELECT * FROM public_lessons WHERE id=?',(self.admin_key,)).fetchone()
        path='/api/admin/lesson-upgrade'
        self.assertEqual(self.alice.get(path).status_code,403)
        self.assertEqual(self.alice.post(path,json={}).status_code,403)
        self.assertEqual(self.alice.post(path+'/stop',json={}).status_code,403)
        self.assertEqual(self.guest.post(path,json={}).status_code,401)
        self.assertEqual(self.admin.post(path,json={'ids':[self.alice_key]}).status_code,404)
        def finish():
            for _ in range(200):
                state=self.admin.get(path).json()
                if state['job']['status']!='running':return state
                time.sleep(.01)
            self.fail('upgrade job timed out')
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m,'request_youtube_thinking',return_value=({},[0,0,0])) as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            self.assertEqual(finish()['job']['failed'],1)
            self.assertEqual(ai.call_count,1)
        with m.db_for('admin') as conn:
            self.assertEqual(json.loads(conn.execute('SELECT data FROM lessons WHERE id=?',(self.admin_key,)).fetchone()[0]),data)
            self.assertEqual(conn.execute('SELECT * FROM public_lessons WHERE id=?',(self.admin_key,)).fetchone(),original_pub)
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m,'request_youtube_thinking',return_value=({phrase:comparison},[1,1,2])) as ai:
            self.assertEqual(self.admin.post(path,json={}).status_code,200)
            state=finish();self.assertEqual(state['job']['partial'],1)
            self.assertEqual(state['lessons'][0]['data_version'],'000000000')
            self.assertEqual(state['lessons'][0]['status'],'review')
            self.assertFalse(state['lessons'][0]['available'])
            self.assertEqual(self.admin.post(path,json={}).json()['total'],0)
            ai.assert_called_once()
        with m.db_for('admin') as conn:
            raw,audio=conn.execute('SELECT data,audio FROM lessons WHERE id=?',(self.admin_key,)).fetchone()
            saved=json.loads(raw);self.assertEqual(audio,b'keep-audio')
            self.assertEqual(saved['analysis']['vocabulary'][0].pop('thinking'),comparison)
            self.assertEqual(saved,data)
            public=conn.execute('SELECT * FROM public_lessons WHERE id=?',(self.admin_key,)).fetchone()
            self.assertEqual(public[:6]+public[7:],original_pub[:6]+original_pub[7:])
            self.assertNotIn('usage',json.loads(public[6]))
            self.assertEqual(conn.execute('SELECT count(*) FROM smart_upgrade_backups').fetchone()[0],2)
        alice_lesson=self.alice.get('/api/history/'+imported).json()['data']
        self.assertEqual(alice_lesson['analysis']['vocabulary'][0]['thinking'],comparison)
        reopened=self.alice.post('/api/community/open',json={'id':self.admin_key}).json()
        self.assertEqual(reopened['data']['history_id'],imported)
        self.assertEqual(len(self.alice.get('/api/history').json()),2)

    def test_smart_upgrade_provider_recovery_and_safe_error(self):
        m=self.main
        phrase='get back to you'
        data={'youtube_id':'abcdefghijk','clip_start':0,'clip_end':5,
              'segments':[{'id':'1','start':0,'end':4,'text':'Let me get back to you.'}],
              'transcript_source':'gemini_audio',
              'analysis':{'overview':{'summary':'Follow-up','takeaway':'Reply later'},
                          'vocabulary':[{'phrase':phrase,'meaning':'reply later'}],'grammar':[],
                          'segment_translations':[{'id':'1','translation':'Tôi sẽ trả lời sau.'}]}}
        comparison={'ordinary':'answer you later','ordinary_focus':'Direct answer later.',
                    'source_focus':'Return to the conversation.','difference':'Both are natural; get back suggests recontact.',
                    'word_choices':[{'term':'get back','reason':'Signals returning.'}]}
        def provider_error(status, code=None):
            # Instantiate without requiring an SDK HTTP-response constructor.
            error=Exception.__new__(m.APIStatusError)
            Exception.__init__(error,'PRIVATE_BODY_DO_NOT_LEAK')
            error.status_code=status;error.code=code
            return error
        with m.db_for('admin') as conn:
            conn.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(data),self.admin_key))
        path='/api/admin/lesson-upgrade'
        def finish():
            for _ in range(200):
                state=self.admin.get(path).json()
                if state['job']['status']!='running':return state
                time.sleep(.01)
            self.fail('upgrade job timed out')
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m,'request_youtube_thinking',side_effect=provider_error(401)) as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            state=finish();self.assertEqual(state['job']['failed'],1)
            detail=state['job']['errors'][0]['detail']
            self.assertIn('HTTP 401',detail);self.assertIn('OPENAI_API_KEY',detail)
            self.assertNotIn('PRIVATE_BODY_DO_NOT_LEAK',detail)
            ai.assert_called_once()
        with m.db_for('admin') as conn:
            self.assertEqual(json.loads(conn.execute('SELECT data FROM lessons WHERE id=?',(self.admin_key,)).fetchone()[0]),data)
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m,'request_youtube_thinking',side_effect=provider_error(429,'insufficient_quota')) as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            state=finish();self.assertIn('HTTP 429',state['job']['errors'][0]['detail'])
            ai.assert_called_once()
        # A rejected 503 is retried once; successful response is saved atomically.
        import threading
        def no_provider_wait(seconds):
            if threading.current_thread().name!='speaky-lesson-upgrade':
                original_sleep(seconds)
        original_sleep=time.sleep
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m.time,'sleep',side_effect=no_provider_wait),patch.object(m,'request_youtube_thinking',side_effect=[provider_error(503),({phrase:comparison},[1,1,2])]) as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            state=finish();self.assertEqual(ai.call_count,2);self.assertEqual(state['job']['upgraded'],1)
            self.assertEqual(state['lessons'][0]['data_version'],'000000002')
        with m.db_for('admin') as conn:
            saved=json.loads(conn.execute('SELECT data FROM lessons WHERE id=?',(self.admin_key,)).fetchone()[0])
            self.assertEqual(saved['segments'],data['segments'])
            self.assertEqual(saved['analysis']['vocabulary'][0]['thinking'],comparison)

    def test_smart_upgrade_keeps_partial_and_retries_only_missing(self):
        m=self.main
        a,b='feel it in your chest','set in stone'
        data={'youtube_id':'abcdefghijk','segments':[{'id':'1','start':0,'end':5,'text':'You can feel it in your chest.'},{'id':'2','start':5,'end':10,'text':'Nothing is set in stone.'}],
              'analysis':{'vocabulary':[{'phrase':a,'meaning':'feel vibrations'},{'phrase':b,'meaning':'fixed'}]}}
        first={'ordinary':'feel the vibration physically','ordinary_focus':'Literal sensation.','source_focus':'Specific bodily location.','difference':'The source is concrete; both can be natural.','word_choices':[{'term':'chest','reason':'Specifies where.'}]}
        second={'ordinary':'definitely fixed','ordinary_focus':'Direct description.','source_focus':'Metaphor of stone.','difference':'Stone evokes difficulty changing it.','word_choices':[{'term':'stone','reason':'Suggests permanence.'}]}
        with m.db_for('admin') as conn:
            conn.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(data),self.admin_key))
        self.assertEqual(self.admin.post('/api/community/publish',json={'id':self.admin_key}).status_code,200)
        path='/api/admin/lesson-upgrade';detail=path+'/lesson/'+self.admin_key
        self.assertEqual(self.alice.get(detail).status_code,403)
        def finish():
            for _ in range(200):
                state=self.admin.get(detail).json()
                if state['job']['status']!='running':return state
                time.sleep(.01)
            self.fail('job timed out')
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m,'request_youtube_thinking',side_effect=[({a:first},[1,1,2]),RuntimeError('retry failed'),({b:second},[1,1,2])]) as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            state=finish();self.assertEqual(state['job']['partial'],1);self.assertEqual(state['pending'],1)
            self.assertEqual(state['vocabulary'][0]['thinking'],first);self.assertNotIn('thinking',state['vocabulary'][1])
            self.assertEqual(ai.call_args_list[1].args[0],[b])
            published=self.alice.post('/api/community/open',json={'id':self.admin_key}).json()['data']
            self.assertEqual(published['analysis']['vocabulary'][0]['thinking'],first)
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            state=finish();self.assertEqual(state['job']['partial'],1);self.assertEqual(state['pending'],0)
            self.assertEqual(state['lesson_version']['data_version'],'000000000')
            self.assertEqual(ai.call_args_list[2].args[0],[b]);self.assertEqual(state['vocabulary'][1]['thinking'],second)
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).json()['total'],0)
            self.assertEqual(ai.call_count,3)
        self.assertEqual(self.admin.get('/api/history/'+self.admin_key).json()['data']['segments'],data['segments'])

    def test_version_control_legacy_certification_and_public_sync(self):
        m=self.main
        import lesson_versions as v
        data={'youtube_id':'abcdefghijk','clip_start':0,'clip_end':10,
              'transcript_source':'gemini_audio',
              'segments':[{'id':'1','start':1,'end':9,'text':'We can build it together.'}],
              'analysis':{'overview':{'summary':'Teamwork','takeaway':'Cooperate'},
                          'vocabulary':[],'grammar':[],
                          'segment_translations':[{'id':'1','translation':'Chúng ta có thể cùng xây dựng.'}]}}
        with m.db_for('admin') as conn:
            conn.execute('UPDATE lessons SET data=?,audio=? WHERE id=?',(json.dumps(data),b'audio',self.admin_key))
        route='/api/history/'+self.admin_key
        before=self.admin.get(route).json()['data']['lesson_version']
        detail='/api/admin/lesson-upgrade/lesson/'+self.admin_key
        self.assertTrue(self.admin.get(detail).json()['available'])
        self.assertEqual(self.alice.get(detail).status_code,403)
        self.assertRegex(before['lesson_code'],r'^[A-Z0-9]{9}$')
        self.assertEqual(before['data_version'],v.LEGACY)
        self.assertEqual(before['status'],'update')
        self.assertEqual(self.admin.get('/api/history').json()[0]['lesson_version'],before)
        with m.db_for('admin') as conn:
            self.assertEqual(json.loads(conn.execute('SELECT data FROM lessons WHERE id=?',(self.admin_key,)).fetchone()[0]),data)
        self.assertEqual(self.admin.post('/api/community/publish',json={'id':self.admin_key}).status_code,200)
        imported=self.alice.post('/api/community/open',json={'id':self.admin_key}).json()['data']['history_id']
        before_import=self.alice.get('/api/history/'+imported).json()['data']['lesson_version']
        path='/api/admin/lesson-upgrade'
        with patch.object(m,'request_youtube_thinking') as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            for _ in range(200):
                result=self.admin.get(path).json()
                if result['job']['status']=='complete':break
                time.sleep(.01)
            self.assertEqual(result['job']['upgraded'],1)
            ai.assert_not_called()
        after=self.admin.get(route).json()['data']['lesson_version']
        self.assertEqual(after['lesson_code'],before['lesson_code'])
        self.assertEqual(after['data_version'],v.DATA_TARGET)
        self.assertEqual(after['status'],'current')
        self.assertFalse(self.admin.get(detail).json()['available'])
        self.assertEqual(after['release_code'],'000000007')
        self.assertEqual(after['target_version'],'000000002')
        self.assertEqual(after['release_code'],v.RELEASE)
        self.assertEqual(self.admin.post(path,json={}).json()['total'],0)
        imported_data=self.alice.get('/api/history/'+imported).json()['data']
        self.assertEqual(imported_data['lesson_version']['lesson_code'],before_import['lesson_code'])
        self.assertEqual(imported_data['lesson_version']['data_version'],v.DATA_TARGET)
        self.assertEqual(imported_data['segments'],data['segments'])
        with m.db_for('admin') as conn:
            raw,audio=conn.execute('SELECT data,audio FROM lessons WHERE id=?',(self.admin_key,)).fetchone()
            stored=json.loads(raw);self.assertEqual(stored.pop(v.STAMP),v.DATA_TARGET)
            self.assertEqual(stored,data);self.assertEqual(audio,b'audio')
        # New lessons receive current metadata only when all checks pass.
        with patch.object(m,'db',lambda:m.db_for('admin')):
            fresh=dict(data)
            key=m.store_lesson('YouTube','New lesson',fresh)
            self.assertEqual(fresh['lesson_version']['data_version'],v.DATA_TARGET)
            self.assertEqual(fresh['lesson_version']['lesson_code'],v.lesson_code(key))
            invalid={**data,'analysis':{**data['analysis'],'segment_translations':[]}}
            m.store_lesson('YouTube','Older captions',invalid)
            self.assertEqual(invalid['lesson_version']['data_version'],v.LEGACY)
            self.assertEqual(invalid['lesson_version']['status'],'review')

    def test_v24_only_missing_comparisons_and_legacy_source(self):
        m=self.main
        import lesson_versions as v
        a,b='clear plan','get back to you'
        base={'simple':'a plan that is clear','difference':'Compact adjective placement.','custom':'keep'}
        partial={'ordinary':'answer you later','custom':'keep partial'}
        data={'youtube_id':'abcdefghijk','clip_start':0,'clip_end':10,'transcript_source':'supadata_native',
              'segments':[{'id':'1','start':0,'end':5,'text':'Make a clear plan.'},{'id':'2','start':5,'end':9,'text':'Let me get back to you.'}],
              'analysis':{'overview':{'summary':'Plan','takeaway':'Follow up'},'grammar':[],
                          'segment_translations':[{'id':'1','translation':'Lập kế hoạch.'},{'id':'2','translation':'Tôi sẽ trả lời sau.'}],
                          'vocabulary':[{'phrase':a,'thinking':base},{'phrase':b,'thinking':partial}]}}
        with m.db_for('admin') as conn:
            conn.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(data),self.admin_key))
        detail='/api/admin/lesson-upgrade/lesson/'+self.admin_key
        path='/api/admin/lesson-upgrade'
        before=self.admin.get(detail).json()
        self.assertEqual(before['pending'],1)
        self.assertEqual(before['lesson_version']['components']['captions']['note'],'legacy_source')
        self.assertEqual(before['lesson_version']['components']['vocabulary']['optional_missing'],1)
        update={'ordinary':'answer you later','difference':'Get back stresses returning to the conversation.'}
        with patch.dict(os.environ,{'OPENAI_API_KEY':'test-only'}),patch.object(m,'request_youtube_thinking',return_value=({b:update},[1,1,2])) as ai:
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).status_code,200)
            for _ in range(200):
                after=self.admin.get(detail).json()
                if after['job']['status']!='running':break
                time.sleep(.01)
            self.assertEqual(after['pending'],0)
            self.assertEqual(after['lesson_version']['data_version'],v.DATA_TARGET)
            self.assertEqual(after['vocabulary'][0]['thinking'],base)
            self.assertEqual(after['vocabulary'][1]['thinking'],{**partial,**update})
            self.assertEqual(ai.call_args.args[0],[b])
            self.assertEqual(ai.call_args.kwargs['existing'],{b:partial})
            self.assertEqual(self.admin.post(path,json={'ids':[self.admin_key]}).json()['total'],0)
            ai.assert_called_once()
        with m.db_for('admin') as conn:
            saved=json.loads(conn.execute('SELECT data FROM lessons WHERE id=?',(self.admin_key,)).fetchone()[0])
            self.assertEqual(saved.pop(v.STAMP),v.DATA_TARGET)
            self.assertEqual(saved['analysis']['vocabulary'][1].pop('thinking'),{**partial,**update})
            saved['analysis']['vocabulary'][1]['thinking']=partial
            self.assertEqual(saved,data)
            # Ready legacy data requires certification only, even without API credentials.
            data['analysis']['vocabulary'][1]['thinking']=update
            conn.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(data),self.admin_key))
        with patch.object(m,'request_youtube_thinking') as ai:
            outcome=m._upgrade_one(self.admin_key,'vi')
            self.assertTrue(outcome['changed']);self.assertFalse(outcome['review_required'])
            ai.assert_not_called()
        # Bad timing still blocks certification, but never triggers comparison AI.
        data['segments'][1]['end']=11
        with m.db_for('admin') as conn:
            conn.execute('UPDATE lessons SET data=? WHERE id=?',(json.dumps(data),self.admin_key))
        self.assertFalse(self.admin.get(detail).json()['available'])
        self.assertEqual(self.admin.get(detail).json()['lesson_version']['status'],'review')
        self.assertFalse(m.youtube_thinking_ready({'simple':a,'difference':'Duplicate'},a))
        self.assertIsNone(m.merge_youtube_thinking(partial,{'ordinary':'respond at another time','difference':'Different alternative'},b))

    def test_thinking_request_uses_focused_saved_context(self):
        from types import SimpleNamespace
        m=self.main
        cues=[{'text':'Unrelated material '+str(i)} for i in range(500)]
        cues[250]={'text':'Nothing is set in stone.'}
        with patch.object(m,'OpenAI') as ai:
            ai.return_value.responses.create.return_value=SimpleNamespace(status='completed',usage=None,output_text='{"items":[]}')
            token=m.actor_context.set(m.Actor('admin','admin','Admin'))
            try:m.request_youtube_thinking(['set in stone'],cues,'English','test-model')
            finally:m.actor_context.reset(token)
            raw=ai.return_value.responses.create.call_args.kwargs['input']
            self.assertIn('return a JSON object:',raw)
            task=json.loads(raw.split('return a JSON object: ',1)[1])
            self.assertIn('Nothing is set in stone.',task['caption_contexts'][0]['context'])
            self.assertNotIn('Unrelated material 0 ',task['caption_contexts'][0]['context'])
            self.assertLess(len(json.dumps(task)),500)

    def test_comparison_http400_compatibility_and_safe_details(self):
        m=self.main
        from types import SimpleNamespace
        def rejected(param, code='unsupported_parameter'):
            exc=Exception.__new__(m.APIStatusError)
            Exception.__init__(exc,'PRIVATE_PROVIDER_BODY')
            exc.status_code=400
            exc.code=code
            exc.param=param
            return exc
        task={'phrases':['get back to you'],'caption_contexts':[{'phrase':'get back to you','context':'Let me get back to you.'}]}
        response=SimpleNamespace(status='completed',output_text='{"items":[]}')
        for param,removed,retained in [('reasoning.effort','reasoning','text'),('text.format','text','reasoning')]:
            with patch.object(m,'OpenAI') as ai:
                create=ai.return_value.responses.create
                create.side_effect=[rejected(param),response]
                actual=m.comparison_response('test-model','Return JSON only',task)
                self.assertIs(actual,response)
                first,second=[c.kwargs for c in create.call_args_list]
                self.assertEqual(first['model'],second['model'])
                self.assertEqual(first['input'],second['input'])
                self.assertIn('return a JSON object:',second['input'])
                self.assertIn(removed,first);self.assertNotIn(removed,second)
                self.assertIn(retained,second)
        # Invalid input is not automatically retried; diagnostics are allowlisted.
        with patch.object(m,'OpenAI') as ai:
            create=ai.return_value.responses.create
            create.side_effect=rejected('input','invalid_value')
            with self.assertRaises(m.APIStatusError) as error:
                m.comparison_response('test-model','Return JSON only',task)
            create.assert_called_once()
            public,retry=m._comparison_error(error.exception,'vi')
            self.assertFalse(retry);self.assertIn('invalid_value',public.detail)
            self.assertIn('input',public.detail)
            self.assertNotIn('PRIVATE_PROVIDER_BODY',public.detail)
        unsafe=rejected('PRIVATE_PARAM','PRIVATE_CODE')
        public,retry=m._comparison_error(unsafe,'vi')
        self.assertNotIn('PRIVATE_',public.detail)
        self.assertFalse(retry)

    def test_smart_upgrade_stop_after_current(self):
        from smart_lesson_upgrade import UpgradeJobs
        import threading
        jobs=UpgradeJobs();started=threading.Event();release=threading.Event();calls=[]
        def worker(key):
            calls.append(key);started.set();release.wait(3);return True
        jobs.start(['one','two'],worker)
        self.assertTrue(started.wait(2));self.assertTrue(jobs.stop()['stop_requested']);release.set()
        for _ in range(200):
            status=jobs.snapshot()
            if status['status']!='running':break
            time.sleep(.01)
        self.assertEqual(status['status'],'stopped');self.assertEqual(calls,['one'])

    def test_companion_topics_only_approved_grounded_vocab(self):
        from public_feed import init
        m = self.main
        data = {"segments":[{"text":"We need to step up and work together."}],
                "analysis":{"vocabulary":[{"phrase":"step up","category":"Phrasal verb","meaning":"take action"},
                                           {"phrase":"invented quote","meaning":"wrong"}]},
                "transcript":"private full transcript"}
        with m.db_for("admin") as db:
            init(db)
            for key,title,status,kind,stamp in [
                ("a"*32,"Older lesson","approved","YouTube",1),
                ("d"*32,"Newest lesson","approved","YouTube",2),
                ("b"*32,"Pending lesson","pending","YouTube",3),
                ("c"*32,"Other kind","approved","say",4)]:
                db.execute("""INSERT INTO public_lessons
                    (id,owner,author,source_id,kind,title,data,topic,published,status,revision)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                    (key,"admin","Admin",key,kind,title,json.dumps(data),"General",stamp,status,"rev"))
        path = "/api/community/companion-topics"
        with patch.dict(os.environ,{"SPEAKY_WEB_ADMIN_BRIDGE_SECRET":"x"*48}):
            self.assertEqual(self.guest.get(path).status_code,403)
            self.assertEqual(self.admin.get(path).status_code,403)
            r = self.guest.get(path,headers={"X-Speaky-Companion-Secret":"x"*48})
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.headers["cache-control"],"no-store")
        items = r.json()["items"]
        self.assertEqual([x["title"] for x in items],["Newest lesson","Older lesson"])
        self.assertEqual(items[0]["vocabulary"],[{"phrase":"step up","category":"Phrasal verb","meaning":"take action"}])
        self.assertNotIn("private full transcript",r.text)
        self.assertNotIn("Pending lesson",r.text)

    def test_new_lesson_repairs_missing_comparisons_before_saving(self):
        from types import SimpleNamespace
        m=self.main
        phrase="get back to you"
        caption={"id":"1","start":0,"end":4,"text":"Let me get back to you."}
        comparison={"ordinary":"answer you later","ordinary_focus":"Direct answer later.",
                    "source_focus":"Return to the conversation.","difference":"Both are natural; get back suggests recontact.",
                    "word_choices":[{"term":"get back","reason":"Signals returning."}]}
        base={"title":"Video","overview":{"summary":"A reply"},"vocabulary":[{"phrase":phrase,"meaning":"reply later"}],
              "segment_translations":[{"id":"1","translation":"Trả lời sau."}]}
        def response(obj):
            return SimpleNamespace(status="completed",usage=SimpleNamespace(input_tokens=5,output_tokens=10,total_tokens=15),output_text=json.dumps(obj))
        path="/api/youtube"
        req={"url":"https://www.youtube.com/watch?v=abcdefghijk","start":0,"end":30}
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only","GEMINI_API_KEY":"test-only"}), \
             patch.object(m,"select_youtube_transcript",return_value=([caption],{"transcript_source":"gemini_audio"})) as provider, \
             patch.object(m,"OpenAI") as ai, patch.object(m.video_titles,"original_title",return_value="Video"):
            calls=ai.return_value.responses.create
            calls.side_effect=[response(base),response({"items":[{"phrase":phrase,"thinking":comparison}]})]
            r=self.admin.post(path,json=req)
            self.assertEqual(r.status_code,200,r.text)
            provider.assert_called_once()
            self.assertEqual(calls.call_count,2)
            self.assertIn("REQUIRED thinking object",calls.call_args_list[0].kwargs["instructions"])
            self.assertEqual(json.loads(calls.call_args_list[1].kwargs["input"].split("return a JSON object: ",1)[1])["phrases"],[phrase])
            lesson=r.json();self.assertTrue(lesson["vocabulary_thinking_auto_attempted"])
            self.assertEqual(lesson["usage"]["total"],30)
            stored=self.admin.get("/api/history/"+lesson["history_id"]).json()["data"]
            self.assertEqual(stored["analysis"]["vocabulary"][0]["thinking"]["ordinary"],"answer you later")
            self.assertEqual(stored["segments"][0]["text"],caption["text"])
            calls.reset_mock();provider.reset_mock()
            calls.side_effect=[response({**base,"vocabulary":[{"phrase":phrase,"thinking":comparison}]})]
            r=self.admin.post(path,json=req)
            self.assertEqual(r.status_code,200,r.text)
            calls.assert_called_once();provider.assert_called_once()
            self.assertEqual(r.json()["analysis"]["vocabulary"][0]["thinking"]["ordinary"],"answer you later")

    def test_old_admin_lesson_auto_repair_persists_attempt(self):
        from types import SimpleNamespace
        m=self.main
        phrase="get back to you"
        data={"segments":[{"id":"1","start":0,"end":4,"text":"Let me get back to you."}],
              "analysis":{"vocabulary":[{"phrase":phrase,"meaning":"reply later"}]}}
        with m.db_for("admin") as db:
            db.execute("UPDATE lessons SET data=? WHERE id=?",(json.dumps(data),self.admin_key))
        path="/api/history/"+self.admin_key+"/youtube-vocabulary-thinking?auto=true"
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"}),patch.object(m,"OpenAI") as ai:
            calls=ai.return_value.responses.create
            calls.return_value=SimpleNamespace(status="completed",usage=None,output_text=json.dumps({"items":[]}))
            self.assertEqual(self.admin.post(path).status_code,502)
            calls.assert_called_once()
            self.assertEqual(self.admin.post(path).status_code,200)
            calls.assert_called_once()
            stored=self.admin.get("/api/history/"+self.admin_key).json()["data"]
            self.assertTrue(stored["vocabulary_thinking_auto_attempted"])

    def test_vocabulary_thinking_without_optional_why(self):
        m=self.main
        phrase="get back to you"
        segments=[{"id":"1","start":33,"end":37,"text":"Let me get back to you."}]
        thinking={"ordinary":"answer you later","ordinary_focus":"Directly mentions answering later.",
                  "source_focus":"Suggests returning to the conversation after checking.",
                  "difference":"Both are natural; the source is a conventional way to defer a response.",
                  "word_choices":[{"term":"get back","reason":"Signals returning to an earlier exchange."}]}
        generated=m.youtube_vocabulary_chunks([{"phrase":phrase,"thinking":thinking}],segments)
        self.assertEqual(generated[0]["thinking"]["ordinary"],"answer you later")
        self.assertEqual(generated[0]["thinking"]["why"],"")
        self.assertTrue(m.youtube_thinking_complete(generated[0]["thinking"],phrase))
        self.assertIsNone(m.youtube_thinking({**thinking,"ordinary":phrase},phrase))
        partial=m.youtube_thinking({**thinking,"source_focus":"","word_choices":[]},phrase)
        self.assertIsNotNone(partial)
        self.assertFalse(m.youtube_thinking_complete(partial,phrase))

    def test_detailed_vocabulary_comparison_and_legacy_upgrade(self):
        from types import SimpleNamespace
        m=self.main
        phrase="push the corners of the box"
        segments=[{"id":"1","start":2,"end":7,"text":"You have to push the corners of the box."}]
        legacy={"simple":"Go beyond the limits","simple_focus":"Direct","source_focus":"Imagery",
                "difference":"More vivid.","why":"Describes innovation."}
        detail={"ordinary":"go beyond the usual limits","ordinary_focus":"Direct description of exceeding limits.",
                "source_focus":"Treats constraints as a physical box.",
                "word_choices":[{"term":"push","reason":"Suggests testing or pressing against a boundary, not necessarily crossing it."},
                    {"term":"corners","reason":"Evokes the furthest points of the box."},
                    {"term":"invented term","reason":"Do not show this."}],
                "difference":"Go beyond is natural, but emphasizes crossing a boundary. The source metaphor emphasizes testing how far the boundary can move.",
                "why":"In this context the imagery makes experimentation concrete."}
        self.assertIsNotNone(m.youtube_thinking(legacy,phrase))
        self.assertFalse(m.youtube_thinking_complete(legacy,phrase))
        normal=m.youtube_thinking(detail,phrase)
        self.assertTrue(m.youtube_thinking_complete(normal,phrase))
        self.assertEqual([x["term"] for x in normal["word_choices"]],["push","corners"])
        self.assertFalse(m.youtube_thinking_complete({**detail,"ordinary":phrase},phrase))
        self.assertFalse(m.youtube_thinking_complete({**detail,"word_choices":[{"term":"invented","reason":"Unattested"}]},phrase))
        words=[{"phrase":phrase,"meaning":"Test boundaries","thinking":legacy}]
        generated=m.youtube_vocabulary_chunks([{"phrase":phrase,"thinking":detail}],segments)
        self.assertEqual(generated[0]["thinking"],normal)
        with m.db_for("admin") as db:
            db.execute("UPDATE lessons SET data=? WHERE id=?",(json.dumps({"segments":segments,"analysis":{"vocabulary":words}}),self.admin_key))
        route="/api/history/"+self.admin_key+"/youtube-vocabulary-thinking"
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"}),patch.object(m,"OpenAI") as ai:
            ai.return_value.responses.create.return_value=SimpleNamespace(status="completed",usage=None,output_text=json.dumps({"items":[{"phrase":phrase,"thinking":detail},{"phrase":"not in video","thinking":detail}]}))
            self.assertEqual(self.guest.post(route).status_code,401)
            self.assertEqual(self.alice.post(route).status_code,404)
            r=self.admin.post(route);self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(r.json()["updated"],0)
            self.assertEqual(r.json()["vocabulary"][0]["thinking"],legacy)
            self.assertTrue(self.admin.post(route).json()["cached"])
            ai.return_value.responses.create.assert_not_called()
        stored=self.admin.get("/api/history/"+self.admin_key).json()["data"]
        self.assertEqual(stored["segments"],segments)
        self.assertEqual(stored["analysis"]["vocabulary"][0]["phrase"],phrase)
        self.assertEqual(stored["analysis"]["vocabulary"][0]["meaning"],"Test boundaries")

    def test_expression_coach_monologue_and_saved_lesson(self):
        from types import SimpleNamespace
        m=self.main
        segments=[{"id":"1","start":2,"end":5,"text":"We need a clear roadmap."},
                  {"id":"2","start":5,"end":9,"text":"Start with the most urgent task."},
                  {"id":"3","start":10,"end":12,"text":"Unclear words","uncertain":True}]
        raw=[{"title":"Plan the work","transfer":"Begin with the goal and then prioritise.",
              "steps":[{"segment_ids":["1"],"role":"Aim","explanation":"Introduce the goal.",
                        "imagery":"A roadmap conveys planned direction.","frame":"We need a clear plan for ...",
                        "phrases":[{"phrase":"clear roadmap","effect":"Concrete image","example":"We need a clear roadmap for the project."},
                                   {"phrase":"made up phrase","effect":"Not present","example":"Example"}]},
                       {"segment_ids":["2"],"role":"Action","explanation":"Give a practical next step.","phrases":[]}]}]
        checked=m.expression_coach_passages(raw,segments)
        self.assertEqual(checked[0]["quote"],"We need a clear roadmap. Start with the most urgent task.")
        self.assertEqual(checked[0]["range"],{"start":2,"end":9})
        self.assertEqual(len(checked[0]["steps"][0]["phrases"]),1)
        self.assertEqual(m.expression_coach_passages([{**raw[0],"steps":[{**raw[0]["steps"][0],"segment_ids":["1","3"]}]}],segments),[])
        self.assertEqual(m.expression_coach_passages([{**raw[0],"steps":[{**raw[0]["steps"][0],"segment_ids":["3"]}]}],segments),[])
        with m.db_for("admin") as db:
            db.execute("UPDATE lessons SET data=? WHERE id=?",(json.dumps({"segments":segments}),self.admin_key))
        route="/api/history/"+self.admin_key+"/youtube-expression-coach"
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"}),patch.object(m,"OpenAI") as ai:
            ai.return_value.responses.create.return_value=SimpleNamespace(status="completed",usage=None,output_text=json.dumps({"expression_coaching":raw}))
            self.assertEqual(self.guest.post(route).status_code,401)
            self.assertEqual(self.alice.post(route).status_code,404)
            r=self.admin.post(route);self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(r.json()["expression_coaching"],checked)
            self.assertTrue(self.admin.post(route).json()["cached"])
            ai.return_value.responses.create.assert_called_once()
        self.assertEqual(m.quota_kind(route),"ai")
        self.assertEqual(self.admin.get("/api/history/"+self.admin_key).json()["data"]["analysis"]["expression_coaching"],checked)

    def test_gemini_only_and_hidden_speaker_labels(self):
        m=self.main
        raw=[{"id":"1","start":2,"end":5,"text":"[SPEAKER_00] We need a plan"},
             {"id":"2","start":5.1,"end":7,"text":"[SPEAKER_00] before the meeting."},
             {"id":"3","start":8,"end":10,"text":"[SPEAKER_01] Then we can start."}]
        audio=[{"id":"1","start":1,"end":6,"text":"We need a plan before the meeting."},
               {"id":"2","start":7,"end":9,"text":"Then we can start."}]
        grouped=m.merge_subtitle_sentences(raw)
        self.assertEqual([x["text"] for x in grouped],["We need a plan before the meeting.","Then we can start."])
        self.assertEqual([x["speaker"] for x in grouped],["00","01"])
        self.assertEqual(m.listening_caption_text("[SPEAKER_00] Hello [SPEAKER_01] there"),"Hello there")
        with patch.dict(os.environ,{"SUPADATA_API_KEY":"unused","GEMINI_API_KEY":"test"}), \
             patch.object(m,"load_gemini_youtube_captions",return_value=(audio,False,"test")) as gemini:
            selected,info=m.select_youtube_transcript("abcdefghijk",0,12)
            gemini.assert_called_once_with("abcdefghijk",0,12)
            self.assertEqual(selected,audio)
            self.assertEqual(info["transcript_source"],"gemini_audio")
            self.assertTrue(info["transcript_timing_estimated"])
            gemini.side_effect=ValueError("unavailable")
            with self.assertRaises(m.HTTPException) as err:
                m.select_youtube_transcript("abcdefghijk",0,12)
            self.assertEqual(err.exception.status_code,502)
        with patch.dict(os.environ,{"GEMINI_API_KEY":"test"}), \
             patch.object(m,"omny_gemini_segments",return_value=audio) as gemini, \
             patch.object(m,"OpenAI") as openai:
            selected,info=m.select_omny_transcript(b"synthetic",0,12)
            self.assertEqual(selected,audio)
            self.assertEqual(info["transcript_source"],"gemini_audio")
            gemini.assert_called_once()
            gemini.side_effect=ValueError("unavailable")
            with self.assertRaises(m.HTTPException) as err:
                m.select_omny_transcript(b"other synthetic audio",0,12)
            self.assertEqual(err.exception.status_code,502)
            openai.assert_not_called()
        with patch.dict(os.environ,{"GEMINI_API_KEY":"","SUPADATA_API_KEY":"unused"}):
            for f,args in ((m.select_youtube_transcript,("abcdefghijk",0,12)),(m.select_omny_transcript,(b"test",0,12))):
                with self.assertRaises(m.HTTPException) as err:
                    f(*args)
                self.assertEqual(err.exception.status_code,503)
        self.assertFalse(hasattr(m,"load_youtube_captions"))
        self.assertEqual(self.admin.post("/api/youtube/timeline?prefer_player=true",json={"url":"https://www.youtube.com/watch?v=abcdefghijk"}).json()["timeline_source"],"youtube_player")

    def test_caption_grouping_preserves_source_words(self):
        m=self.main
        def cue(i,a,b,text,**kwargs):
            return dict(id=str(i),start=a,end=b,text=text,speaker='',**kwargs)
        raw=[
            cue(1,8,11,'We are ready.'),
            cue(2,11,13,'We need to check'),
            cue(3,13.5,15,'the new equipment.'),
            cue(4,19,20,'After that'),
            cue(5,23,24,'we will review'),
            cue(6,24,44,'the final results'),
            cue(7,44,48,'and discuss them.'),
        ]
        selected=m.select_native_caption_range(raw,10,46)
        self.assertEqual((selected[0]['start'],selected[-1]['end']),(10,46))
        self.assertTrue(selected[0]['edge_partial'] and selected[-1]['edge_partial'])
        self.assertEqual(raw[0]['start'],8)
        rows=m.merge_subtitle_sentences(selected)
        self.assertEqual(' '.join(x['text'] for x in rows),' '.join(x['text'] for x in raw))
        self.assertEqual(rows[1]['text'],'We need to check the new equipment.')
        self.assertEqual([(x['start'],x['end']) for x in rows[1]['source_cues']],[(11,13),(13.5,15)])
        self.assertEqual(len(rows),6,'no merging across long gap, long caption, or clip edge')
        # No merge across explicit changes of speaker or overlapping native cues.
        grouped=m.merge_subtitle_sentences([cue(1,1,3,'First'),cue(2,2,4,'Second'),cue(3,4,5,'Third',speaker_change=True)])
        self.assertEqual(len(grouped),3)

    def test_guest_and_private_data(self):
        root=self.guest.get("/",follow_redirects=False)
        self.assertEqual(root.status_code,200)
        self.assertIn("Community Chat",root.text)
        self.assertTrue(self.main.PUBLIC_ACCESS)
        self.assertIn("Browse Speaky without signing in",self.guest.get("/login").text)
        self.assertEqual(self.guest.get("/api/auth/session").json()["role"],"guest")
        self.assertEqual(self.guest.get("/api/community/feed").json()["items"],[])
        for path in ("/api/history","/api/vocabulary","/api/chat/messages","/api/ai-settings"):
            self.assertIn(self.guest.get(path).status_code,(401,403))
        self.assertEqual(self.guest.post("/api/youtube",json={}).status_code,401)
        for client, key, other in [(self.alice,self.alice_key,self.bob_key),(self.bob,self.bob_key,self.alice_key)]:
            self.assertEqual(client.get("/api/auth/session").json()["role"],"member")
            self.assertEqual([r["id"] for r in client.get("/api/history").json()],[key])
            for forbidden in (other,self.admin_key):
                self.assertEqual(client.get("/api/history/"+forbidden).status_code,404)
            self.assertEqual(client.get("/api/admin/members").status_code,403)
            self.assertEqual(client.get("/api/ai-settings").status_code,403)
        self.assertEqual(self.admin.get("/api/auth/session").json()["role"],"admin")

    def test_restore_original_title_and_publish(self):
        route = "/api/history/" + self.admin_key + "/restore-video-title"
        with patch.object(self.main.video_titles, "_youtube_title", return_value="Original Video Title") as lookup:
            self.assertEqual(self.guest.post(route,json={}).status_code,401)
            self.assertEqual(self.alice.post(route,json={}).status_code,404)
            self.assertEqual(self.admin.get("/api/history").json()[0]["title"],"Lesson admin")
            result=self.admin.post(route,json={})
            self.assertEqual(result.json(),{"id":self.admin_key,"title":"Original Video Title","restored":True})
            lookup.assert_called_once_with("abcdefghijk")
            self.assertEqual(self.admin.post(route,json={}).json()["title"],"Original Video Title")
            lookup.assert_called_once()
        saved=self.admin.get("/api/history/"+self.admin_key).json()
        self.assertEqual(saved["title"],"Original Video Title")
        self.assertEqual(saved["data"]["title"],"Original Video Title")
        self.assertEqual(saved["data"]["transcript"],"private content")
        self.assertEqual(saved["data"]["clip_end"],100)
        self.assertEqual(self.alice.get("/api/history").json()[0]["title"][:6],"Lesson")
        self.assertEqual(self.guest.get("/api/community/feed").json()["items"],[])
        self.assertEqual(self.admin.post("/api/community/publish",json={"id":self.admin_key,"topic":"General"}).json()["status"],"approved")
        self.assertEqual(self.guest.get("/api/community/feed").json()["items"][0]["title"],"Original Video Title")
        with patch.object(self.main.video_titles, "_youtube_title", side_effect=ValueError("unavailable")):
            missing=self.alice.post("/api/history/"+self.alice_key+"/restore-video-title",json={}).json()
            self.assertFalse(missing["restored"])
            self.assertEqual(missing["title"],self.alice.get("/api/history").json()[0]["title"])

    def test_unified_video_five_minute_limit_and_atomic_history(self):
        from types import SimpleNamespace
        batch_id="d"*32
        root={"url":"https://www.youtube.com/watch?v=abcdefghijk","batch_id":batch_id,
              "batch_start":0,"batch_end":211}
        first={**root,"start":0,"end":180}
        second={**root,"start":180,"end":211}
        def captions(vid,start,end):
            # Synthetic speech only; no video/provider requests in this test.
            text="The green bicycle is ready." if start==0 else "The blue bicycle is ready."
            return [{"id":"1","start":start+1.25,"end":min(end,start+4.5),"text":text}], {
                "transcript_source":"gemini_audio" if start==0 else "supadata_native",
                "native_cue_timing":start!=0,"transcript_timing_estimated":start==0}
        def response(**kwargs):
            tag="First" if "green" in kwargs["input"] else "Second"
            return SimpleNamespace(status="completed",usage=SimpleNamespace(input_tokens=10,output_tokens=20,total_tokens=30),
              output_text=json.dumps({"title":"AI lesson topic","overview":{"summary":tag,"takeaway":tag,"topics":[tag]},
                "vocabulary":[{"phrase":"bicycle","meaning":"A vehicle"}],
                "segment_translations":[{"id":"1","translation":tag}],
                "quick_lesson":{"summary":tag,"steps":[{"segment_id":"1","title":tag,"detail":tag}]}}))
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only","GEMINI_API_KEY":"test-only"}), \
                patch.object(self.main,"select_youtube_transcript",side_effect=captions) as provider, \
                patch.object(self.main,"OpenAI",return_value=SimpleNamespace(responses=SimpleNamespace(create=response))), \
                patch.object(self.main.video_titles,"original_title",return_value="Original Video"):
            self.assertEqual(self.alice.post("/api/youtube",json=first).status_code,403)
            self.assertEqual(self.admin.post("/api/youtube",json={**first,"batch_end":301}).status_code,422)
            self.assertEqual(self.admin.post("/api/youtube",json=second).status_code,409)
            self.assertEqual(self.admin.post("/api/youtube",json=first).json(),{"batch_pending":True})
            self.assertEqual(len(self.admin.get("/api/history").json()),1)
            self.assertEqual(self.admin.post("/api/youtube",json=first).json(),{"batch_pending":True})
            self.assertEqual(provider.call_count,1)
            with patch.object(self.main,"select_youtube_transcript",side_effect=self.main.HTTPException(502,"temporary failure")):
                self.assertEqual(self.admin.post("/api/youtube",json=second).status_code,502)
            self.assertEqual(len(self.admin.get("/api/history").json()),1)
            r=self.admin.post("/api/youtube",json=second)
            self.assertEqual(r.status_code,200,r.text)
            data=r.json()
            self.assertEqual(data["history_id"],batch_id)
            self.assertEqual((data["clip_start"],data["clip_end"]),(0,211))
            self.assertEqual([x["id"] for x in data["segments"]],["1","2"])
            self.assertEqual([x["start"] for x in data["segments"]],[1.25,181.25])
            self.assertEqual([x["id"] for x in data["analysis"]["segment_translations"]],["1","2"])
            self.assertEqual([x["segment_id"] for x in data["analysis"]["quick_lesson"]["steps"]],["1","2"])
            self.assertEqual(len(data["analysis"]["vocabulary"]),1)
            self.assertEqual(data["transcript_source"],"mixed")
            self.assertEqual(data["usage"]["total"],60)
            self.assertEqual(data["title"],"Original Video")
            self.assertEqual(provider.call_count,2)
            self.assertEqual(self.admin.post("/api/youtube",json=second).json()["history_id"],batch_id)
            self.assertEqual(provider.call_count,2)
            self.assertEqual(len(self.admin.get("/api/history").json()),2)
            self.assertEqual(self.admin.get("/api/history/"+batch_id).json()["data"]["segments"],data["segments"])
            self.assertEqual(self.admin.post("/api/community/publish",json={"id":batch_id,"topic":"General"}).status_code,200)
            self.assertEqual(self.guest.get("/api/community/feed").json()["items"][0]["duration"],211)
            imported=self.alice.post("/api/community/open",json={"id":batch_id}).json()["data"]
            self.assertEqual(imported["clip_end"],211)
            self.assertEqual(len(imported["segments"]),2)

    def test_gemini_retry_whole_interval_and_diagnostics(self):
        m=self.main
        def result(rows):
            return {"language":"en","audio_available":True,"timebase":"clip_relative_seconds","segments":rows}
        def cue(a,b,text):
            return {"start":a,"end":b,"text":text,"uncertain":False}
        raw=result([cue(-1.5,7,"The first stage is ready."),cue(5.1,12,"The next stage is ready."),cue(295,301,"The final stage is ready.")])
        valid=m.validate_gemini_youtube_transcript(raw,180,480)
        self.assertEqual([x["text"] for x in valid],[x["text"] for x in raw["segments"]])
        self.assertEqual(valid[0]["start"],180)
        self.assertEqual(valid[-1]["end"],480)
        self.assertEqual(valid[0]["end"],valid[1]["start"])
        with self.assertRaises(m.GeminiTranscriptError):
            m.validate_gemini_youtube_transcript(result([cue(0,10,"First."),cue(2,12,"Next.")]),0,300)
        with patch.dict(os.environ,{"GEMINI_API_KEY":"test-only"}),patch.object(m,"load_gemini_youtube_captions",side_effect=[m.GeminiTranscriptError("Gemini transcript is not valid JSON"),(valid,False,"gemini-test")]) as provider:
            rows,info=m.select_youtube_transcript("abcdefghijk",180,480)
            self.assertEqual(rows,valid)
            self.assertEqual(info["transcript_source"],"gemini_audio")
            self.assertEqual([c.args for c in provider.call_args_list],[("abcdefghijk",180,480)]*2)
            provider.reset_mock();provider.side_effect=m.gemini_http_error(429)
            with self.assertRaises(m.HTTPException) as err:
                m.select_youtube_transcript("abcdefghijk",180,480)
            self.assertIn("HTTP 429",err.exception.detail)
            provider.assert_called_once()
            provider.reset_mock();provider.side_effect=m.GeminiTranscriptError("Gemini segment 2: excessive timestamp overlap")
            with self.assertRaises(m.HTTPException) as err:
                m.select_youtube_transcript("abcdefghijk",180,480)
            self.assertIn("excessive timestamp overlap",err.exception.detail)
            self.assertEqual(provider.call_count,2)

    def test_gemini_long_clip_edge_recovery(self):
        m=self.main
        def cue(a,b,text="A bicycle is ready."):
            return {"start":a,"end":b,"text":text,"uncertain":False}
        def validate(cues,start=0,end=442,origin="clip_relative_seconds"):
            return m.validate_gemini_youtube_transcript({"language":"en","audio_available":True,
                "timebase":origin,"segments":cues},start,end)
        # 142 earlier cues and a final estimated cue extending past 7:22.
        prefix=[cue(i*3,i*3+2) for i in range(142)]
        final=cue(438,448,"The final bicycle is ready.")
        rows=validate(prefix+[final])
        self.assertEqual(len(rows),143)
        self.assertEqual((rows[-1]["start"],rows[-1]["end"]),(438,442))
        self.assertEqual(rows[-1]["text"],final["text"])
        self.assertEqual(m.gemini_edge_info(rows),{"caption_edge_clipped":1,"caption_edge_excluded":0})
        # Entirely outside speech must not be shifted into the selected video.
        rows=validate(prefix+[cue(435,441),cue(444,448,"Not confirmed inside the clip.")])
        self.assertEqual(len(rows),143)
        self.assertEqual(rows[-1]["end"],441)
        self.assertEqual(m.gemini_edge_info(rows)["caption_edge_excluded"],1)
        rows=validate([cue(98,99),cue(101,106),cue(535,546)],100,542,"video_absolute_seconds")
        self.assertEqual([(x["start"],x["end"]) for x in rows],[(101,106),(535,542)])
        self.assertEqual(m.gemini_edge_info(rows),{"caption_edge_clipped":1,"caption_edge_excluded":1})
        # A mildly overlong, ordered suffix is excluded, not squeezed
        # into the selected clip. All usable cue times/words stay intact.
        rows=validate(prefix+[cue(435,441),cue(443,444),cue(445,446),cue(447,448)])
        self.assertEqual(len(rows),143)
        self.assertEqual(rows[-1]["end"],441)
        self.assertEqual(m.gemini_edge_info(rows)["caption_edge_excluded"],3)
        # 2:22 selection with a short silence before the end (old guard failed).
        short=[cue(0,3,"First caption."),cue(125,135,"Last spoken words."),
               cue(142.1,143,"Outside one."),cue(143.1,144,"Outside two."),cue(144.1,145,"Outside three.")]
        rows=validate(short,0,142)
        self.assertEqual([r["text"] for r in rows],["First caption.","Last spoken words."])
        self.assertEqual(rows[-1]["end"],135)
        self.assertEqual(m.gemini_edge_info(rows)["caption_edge_excluded"],3)
        # A crossing final cue followed by a slightly overlapping outside cue.
        rows=validate([cue(0,3),cue(139,143),cue(142.5,144)],0,142)
        self.assertEqual(rows[-1]["end"],142)
        self.assertEqual(m.gemini_edge_info(rows),{"caption_edge_clipped":1,"caption_edge_excluded":1})
        # Segment 36: a valid prefix followed by outside-only cues after a
        # long gap, with overlaps, repeated endpoints, and out-of-order times.
        # None of those cues can be allowed back into the learning content.
        prefix36=[cue(i*3,i*3+2,f"Bicycle number {i} is ready.") for i in range(35)]
        outside=[cue(142,145,"Outside A."),cue(142,145,"Outside duplicate."),
                 cue(143,144,"Outside B."),cue(142,143,"Outside C.")]
        outside += [cue(180+i*3,182+i*3,"Outside later.") for i in range(12)]
        rows=validate(prefix36+outside,0,142)
        self.assertEqual(rows, [dict(r,excluded_edge_cues=len(outside)) if i==0 else r
                               for i,r in enumerate(validate(prefix36,0,142))])
        self.assertEqual(m.gemini_edge_info(rows)["caption_edge_excluded"],len(outside))
        # Non-zero selected range with absolute timestamps, not re-based twice.
        absolute=[cue(100,104,"First."),cue(145,150,"Last."),cue(242,270,"Outside.")]
        rows=validate(absolute,100,242,"video_absolute_seconds")
        self.assertEqual([(r["start"],r["end"]) for r in rows],[(100,104),(145,150)])
        self.assertEqual(m.gemini_edge_info(rows)["caption_edge_excluded"],1)
        # Keep the absolute-timestamp example for the API metadata assertion.
        rows=validate([cue(98,99),cue(101,106),cue(535,546)],100,542,"video_absolute_seconds")
        for invalid in (
            prefix+[cue(438,480)],  # severe drift
            prefix+[cue(444,447),cue(438,441)],  # returns inside after tail
            prefix+[cue(440,438)],  # reversed
            [cue(444,448),cue(445,449)],  # no usable in-range speech
            [cue(0,4),cue(444,448),cue(10,14)],  # returns inside after suffix
            prefix+[cue(443,441)],  # invalid interval, even at edge
            prefix+[cue(438,480),cue(444,448)],  # crossing cue drifts too far
        ):
            with self.assertRaises(m.GeminiTranscriptError):validate(invalid)
        from unittest.mock import patch
        with patch.dict(os.environ,{"GEMINI_API_KEY":"test-only"}),patch.object(m,"load_gemini_youtube_captions",return_value=(rows,False,"gemini-test")) as provider:
            returned,info=m.select_youtube_transcript("abcdefghijk",100,542)
            self.assertEqual(returned,rows)
            self.assertEqual(info["caption_edge_excluded"],1)
            provider.assert_called_once_with("abcdefghijk",100,542)

    def test_public_topics_suggestion_override_and_permissions(self):
        m=self.main
        with m.db_for("admin") as db:
            db.execute("UPDATE lessons SET title=?,data=? WHERE id=?",("SpaceX rocket news",json.dumps({"analysis":{"community_topics":["News","Technology","Not allowed"]}}),self.admin_key))
        history=self.admin.get("/api/history").json()
        self.assertEqual(history[0]["topics"],["News","Technology"])
        self.assertEqual(self.admin.post("/api/community/publish",json={"id":self.admin_key}).status_code,200)
        item=self.guest.get("/api/community/feed").json()["items"][0]
        self.assertEqual(item["topics"],["News","Technology"])
        self.assertEqual(self.alice.post("/api/community/topics",json={"id":self.admin_key,"topics":["Travel"]}).status_code,404)
        self.assertEqual(self.admin.post("/api/community/topics",json={"id":self.admin_key,"topics":["Travel","Sports"]}).status_code,200)
        updated=self.guest.get("/api/community/feed").json()["items"][0]
        self.assertEqual(updated["topics"],["Travel","Sports"])
        self.assertEqual(updated["status"],"approved")
        self.assertEqual(self.admin.post("/api/community/topics",json={"id":self.admin_key,"topics":["Invalid"]}).status_code,422)
        self.assertEqual(self.admin.get("/api/history").json()[0]["topics"],["News","Technology"])
        from lesson_topics import suggested_topics
        self.assertIn("Food & Drink",suggested_topics("Cà phê và ẩm thực",{}))

    def test_single_pass_video_full_range_and_role_limits(self):
        from types import SimpleNamespace
        root={"url":"https://www.youtube.com/watch?v=abcdefghijk","start":0,"end":300}
        def captions(vid,start,end):
            return [{"id":"1","start":start+1.25,"end":start+4.5,"text":"The green bicycle is ready."},
                    {"id":"2","start":end-4.5,"end":end-1.25,"text":"The blue bicycle is ready."}], {
                    "transcript_source":"gemini_audio","native_cue_timing":False,"transcript_timing_estimated":True}
        def response(**kwargs):
            self.assertIn("green bicycle",kwargs["input"])
            self.assertIn("blue bicycle",kwargs["input"])
            return SimpleNamespace(status="completed",usage=SimpleNamespace(input_tokens=10,output_tokens=20,total_tokens=30),
                output_text=json.dumps({"title":"AI topic","community_topics":["Sports","Daily Life"],"overview":{"summary":"Both bicycles"},"vocabulary":[],
                    "segment_translations":[{"id":"1","translation":"First"},{"id":"2","translation":"Second"}]}))
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only","GEMINI_API_KEY":"test-only"}), \
             patch.object(self.main,"select_youtube_transcript",side_effect=captions) as provider, \
             patch.object(self.main,"OpenAI") as ai, \
             patch.object(self.main.video_titles,"original_title",return_value="Original Video"):
            ai.return_value.responses.create.side_effect=response
            self.assertEqual(self.alice.post("/api/youtube",json={**root,"end":301}).status_code,422)
            self.assertEqual(self.guest.post("/api/youtube",json=root).status_code,401)
            with patch.object(self.main.omny_media,"episode_url",return_value="https://omny.fm/shows/demo/episode"):
                self.assertEqual(self.admin.post("/api/youtube",json={**root,"end":301,"url":"https://omny.fm/shows/demo/episode"}).status_code,422)
            provider.assert_not_called()
            r=self.admin.post("/api/youtube",json=root)
            self.assertEqual(r.status_code,200,r.text)
            data=r.json()
            provider.assert_called_once_with("abcdefghijk",0,300)
            ai.return_value.responses.create.assert_called_once()
            self.assertEqual((data["clip_start"],data["clip_end"]),(0,300))
            self.assertEqual([x["start"] for x in data["segments"]],[1.25,295.5])
            self.assertEqual(len(data["analysis"]["segment_translations"]),2)
            self.assertEqual(data["analysis"]["community_topics"],["Sports","Daily Life"])
            self.assertEqual(len(self.admin.get("/api/history").json()),2)
            self.assertEqual(self.admin.post("/api/community/publish",json={"id":data["history_id"],"topic":"General"}).status_code,200)
            self.assertEqual(self.guest.get("/api/community/feed").json()["items"][0]["duration"],300)
            for client in (self.alice,self.admin):
                provider.reset_mock()
                ai.return_value.responses.create.reset_mock()
                r=client.post("/api/youtube",json={**root,"start":180,"end":480})
                self.assertEqual(r.status_code,200,r.text)
                provider.assert_called_once_with("abcdefghijk",180,480)
                ai.return_value.responses.create.assert_called_once()
                self.assertEqual((r.json()["clip_start"],r.json()["clip_end"]),(180,480))
            podcast_url="https://omny.fm/shows/demo/episode"
            asset={"audio":b"synthetic","duration":600,"media_source":"omny","media_url":podcast_url,"media_title":"Podcast"}
            with patch.object(self.main.omny_media,"get_asset",return_value=asset), \
                 patch.object(self.main.omny_media,"clip_saved_audio",return_value=b"selected clip") as clip, \
                 patch.object(self.main,"select_omny_transcript",side_effect=lambda audio,start,end:captions(None,start,end)) as transcript:
                for client in (self.alice,self.admin):
                    request={"url":podcast_url,"omny_asset":"a"*32,"start":180,"end":480}
                    self.assertEqual(client.post("/api/youtube",json={**request,"end":481}).status_code,422)
                    clip.reset_mock();transcript.reset_mock();ai.return_value.responses.create.reset_mock()
                    r=client.post("/api/youtube",json=request)
                    self.assertEqual(r.status_code,200,r.text)
                    clip.assert_called_once_with(b"synthetic",180,480)
                    transcript.assert_called_once_with(b"selected clip",180,480)
                    ai.return_value.responses.create.assert_called_once()
                    self.assertEqual((r.json()["clip_start"],r.json()["clip_end"]),(180,480))
                    preview="/api/omny/preview/"+("a"*32)
                    self.assertEqual(client.get(preview+"?start=180&end=481").status_code,422)
                    valid=client.get(preview+"?start=180&end=480")
                    self.assertEqual(valid.status_code,200,valid.text)
                    self.assertEqual(valid.content,b"selected clip")

    def test_admin_long_video_job_and_gemini_access_diagnostics(self):
        from types import SimpleNamespace
        from threading import Event
        m=self.main
        entered,release=Event(),Event()
        root={"url":"https://www.youtube.com/watch?v=abcdefghijk&t=132s","start":74,"end":974}
        def captions(vid,start,end):
            self.assertEqual(m.actor_context.get().role,"admin")
            entered.set()
            if not release.wait(5):raise RuntimeError("test timed out")
            return [{"id":"1","start":start+1,"end":start+4,"text":"The first bicycle is ready."},
                    {"id":"2","start":end-4,"end":end-1,"text":"The last bicycle is ready."}],{
                    "transcript_source":"gemini_audio","transcript_timing_estimated":True}
        response=SimpleNamespace(status="completed",usage=SimpleNamespace(input_tokens=10,output_tokens=20,total_tokens=30),
              output_text=json.dumps({"title":"AI title","overview":{"summary":"Both bicycles"},"vocabulary":[],
                      "segment_translations":[{"id":"1","translation":"First"},{"id":"2","translation":"Last"}]}))
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only","GEMINI_API_KEY":"test-only"}), \
             patch.object(m,"select_youtube_transcript",side_effect=captions) as provider, \
             patch.object(m,"OpenAI") as ai, patch.object(m.video_titles,"original_title",return_value="Original Video"):
            ai.return_value.responses.create.return_value=response
            self.assertEqual(self.alice.post("/api/youtube",json=root).status_code,422)
            self.assertEqual(self.alice.post("/api/admin/video-jobs",json=root).status_code,403)
            res=self.admin.post("/api/admin/video-jobs",json=root);self.assertEqual(res.status_code,200,res.text)
            job=res.json()["id"];path="/api/admin/video-jobs/"+job
            try:
                self.assertTrue(entered.wait(3))
                self.assertEqual(self.admin.get(path).json()["status"],"running")
                self.assertEqual(self.admin.post("/api/admin/video-jobs",json=root).status_code,409)
                self.assertEqual(self.alice.get(path).status_code,403)
            finally:release.set()
            for _ in range(100):
                done=self.admin.get(path).json()
                if done["status"]!="running":break
                time.sleep(.02)
            self.assertEqual(done["status"],"complete",done)
            data=done["lesson"]
            self.assertEqual((data["clip_start"],data["clip_end"]),(74,974))
            provider.assert_called_once_with("abcdefghijk",74,974)
            ai.return_value.responses.create.assert_called_once()
            self.assertEqual(self.admin.post("/api/community/publish",json={"id":data["history_id"]}).status_code,200)
            self.assertEqual(self.guest.get("/api/community/feed").json()["items"][0]["duration"],900)
            # Direct admin API is also exempt; ordinary members remain server-side limited.
            provider.reset_mock();ai.return_value.responses.create.reset_mock()
            res=self.admin.post("/api/youtube",json={**root,"end":674})
            self.assertEqual(res.status_code,200,res.text)
            provider.assert_called_once_with("abcdefghijk",74,674)
            ai.return_value.responses.create.assert_called_once()

        denied=SimpleNamespace(ok=False,status_code=403,json=lambda:{"error":{"message":"SECRET_DO_NOT_LEAK","details":[{"reason":"API_KEY_SERVICE_BLOCKED"}]}})
        with patch.dict(os.environ,{"GEMINI_API_KEY":" test-key "}),patch.object(m.requests,"get",return_value=denied) as check:
            self.assertEqual(self.alice.get("/api/admin/gemini-caption-check").status_code,403)
            check.assert_not_called()
            result=self.admin.get("/api/admin/gemini-caption-check").json()
            self.assertFalse(result["ok"])
            self.assertIn("API_KEY_SERVICE_BLOCKED",result["detail"])
            self.assertNotIn("SECRET_DO_NOT_LEAK",result["detail"])
            self.assertEqual(check.call_args.kwargs["headers"]["x-goog-api-key"],"test-key")
            self.assertFalse(m.gemini_http_error(403,denied).retryable)
            with patch.object(m,"load_gemini_youtube_captions",side_effect=m.gemini_http_error(403,denied)) as caption:
                with self.assertRaises(m.HTTPException) as error:m.select_youtube_transcript("abcdefghijk",0,420)
                caption.assert_called_once()
                self.assertNotIn("Retry the whole selection",error.exception.detail)
        raw={"language":"en","audio_available":True,"timebase":"clip_relative_seconds",
             "segments":[{"start":i*2,"end":i*2+1,"text":"A bicycle is ready.","uncertain":False} for i in range(400)]}
        self.assertEqual(len(m.validate_gemini_youtube_transcript(raw,100,1000)),400)
        self.assertGreater(m.gemini_caption_budget(900),m.gemini_caption_budget(300))

    def test_five_minute_podcast_extractor(self):
        media=self.main.omny_media
        # Synthetic frames exercise range/byte limits, without an audio source.
        header=bytes.fromhex("ff fB e0 00")
        length,duration,_=media._frame_header(header)
        frame=header+bytes(length-4)
        import math
        frames=math.ceil(302/duration)
        payload=frame*frames
        selected=media.clip_saved_audio(payload,1,301)
        self.assertGreater(len(selected),8_000_000)
        self.assertLessEqual(len(selected),media.MAX_CLIP_BYTES)
        self.assertAlmostEqual(len(selected)/length*duration,300,delta=2*duration)
        with self.assertRaises(media.OmnyError):
            media.clip_saved_audio(payload,0,301)

    def test_video_context_cited_cached_and_private(self):
        from types import SimpleNamespace
        path="/api/history/"+self.admin_key+"/youtube-context?lang=en"
        text="Context about a synthetic bicycle video."
        answer=SimpleNamespace(status="completed",usage=SimpleNamespace(input_tokens=11,output_tokens=22,total_tokens=33),output=[
            {"type":"web_search_call","status":"completed"},
            {"type":"message","content":[{"type":"output_text","text":text,"annotations":[
                {"type":"url_citation","url":"https://example.org/bicycles","title":"Bicycle context","end_index":len(text)},
                {"type":"url_citation","url":"javascript:alert(1)","title":"invalid","end_index":len(text)}
            ]}]}
        ])
        with patch.dict(os.environ,{"OPENAI_API_KEY":"test-only"}), \
                patch.object(self.main.video_titles,"original_title",return_value="Public bicycle video"), \
                patch.object(self.main,"OpenAI") as ai:
            ai.return_value.responses.create.return_value=answer
            self.assertEqual(self.guest.post(path,json={}).status_code,401)
            self.assertEqual(self.alice.post(path,json={}).status_code,404)
            self.assertEqual(self.admin.post(path.replace("lang=en","lang=bad"),json={}).status_code,400)
            result=self.admin.post(path,json={})
            self.assertEqual(result.status_code,200,result.text)
            context=result.json()
            self.assertEqual(len(context["blocks"][0]["citations"]),1)
            self.assertEqual(context["blocks"][0]["citations"][0]["url"],"https://example.org/bicycles")
            kwargs=ai.return_value.responses.create.call_args.kwargs
            self.assertEqual(kwargs["tools"],[{"type":"web_search"}])
            self.assertEqual(kwargs["tool_choice"],"required")
            self.assertNotIn("private content",kwargs["input"])
            self.assertEqual(self.admin.post(path,json={}).json(),context)
            ai.return_value.responses.create.assert_called_once()
            saved=self.admin.get("/api/history/"+self.admin_key).json()["data"]
            self.assertEqual(saved["related_context"]["en"],context)
            self.assertEqual(saved["transcript"],"private content")
            ai.return_value.responses.create.return_value=SimpleNamespace(status="completed",output=[])
            self.assertEqual(self.admin.post(path.replace("lang=en","lang=vi"),json={}).status_code,422)
            self.assertNotIn("vi",self.admin.get("/api/history/"+self.admin_key).json()["data"]["related_context"])

    def test_admin_username_login_and_bridge_are_server_authorized(self):
        import chat_room
        with patch.dict(os.environ,{"SPEAKY_WEB_ADMIN_BRIDGE_SECRET":"a"*64}), patch.object(chat_room,"upstream",return_value={"token":"test-issued-token","name":"Existing Admin"}) as upstream:
            self.assertEqual(self.guest.post("/api/chat/admin-session",json={}).status_code,401)
            self.assertEqual(self.alice.post("/api/chat/admin-session",json={}).status_code,403)
            self.assertEqual(self.guest.post("/api/auth/admin-login",json={"username":"jackn","password":"wrong"}).status_code,401)
            self.assertEqual(self.guest.post("/api/auth/admin-login",json={"username":"jackn","password":"test-only-long-password-123"},headers={"Origin":"https://evil.invalid"}).status_code,403)
            valid=self.guest.post("/api/auth/admin-login",json={"username":"jackn","password":"test-only-long-password-123"})
            self.assertEqual(valid.status_code,200)
            self.assertIn("httponly",valid.headers["set-cookie"].lower())
            self.assertEqual(self.guest.get("/api/auth/session").json()["role"],"admin")
            self.assertTrue(self.guest.get("/api/auth/session").json()["adminChatLinked"])
            session=self.guest.post("/api/chat/admin-session",json={})
            self.assertEqual(session.status_code,200)
            self.assertEqual(session.json(),{"authenticated":True,"name":"Existing Admin"})
            self.assertNotIn("test-issued-token",session.text)
            upstream.assert_called_once_with("POST","web-admin-session",body={},token="a"*64,timeout=10)
            self.assertEqual(self.guest.get("/api/chat/session").json(),{"authenticated":True,"name":"Existing Admin"})

    def test_public_chat_guest_read_only(self):
        import chat_room
        message={"id":"448E0369-3CC2-4846-97ED-F9FDFED0B7F2","name":"Mia","points":110,
                 "text":"Hello world","email":"private@example.invalid","markedHelpful":True,
                 "myReaction":"heart","reactionCounts":{"heart":2}}
        with patch.object(chat_room,"_public_cache",(0,None)), patch.object(chat_room,"upstream",return_value=[message]) as upstream:
            response=self.guest.get("/api/chat/public-messages")
            self.assertEqual(response.status_code,200)
            item=response.json()[0]
            self.assertEqual(item["text"],"Hello world")
            self.assertNotIn("email",item);self.assertIsNone(item["markedHelpful"]);self.assertIsNone(item["myReaction"])
            self.assertEqual(item["reactionCounts"],{"heart":2})
            self.assertEqual(self.guest.get("/api/chat/public-messages").status_code,200)
            upstream.assert_called_once_with("GET","public-messages")
            self.assertEqual(self.guest.get("/api/chat/messages").status_code,401)
            for route in ("messages","helpful","reactions","blocks","reports"):
                self.assertEqual(self.guest.post("/api/chat/"+route,json={"id":message["id"],"text":"Guest"}).status_code,401)

    def test_publish_approve_import_and_suspend(self):
        def post(client,action,key):
            return client.post("/api/community/"+action,json={"id":key})
        self.assertEqual(post(self.admin,"publish",self.admin_key).status_code,200)
        item=self.guest.get("/api/community/feed").json()["items"][0]
        self.assertFalse(item["can_manage"]);self.assertNotIn("transcript",str(item))
        self.assertEqual(post(self.guest,"open",self.admin_key).status_code,401)
        imported=post(self.alice,"open",self.admin_key).json()["data"]
        self.assertNotEqual(imported["history_id"],self.admin_key);self.assertNotIn("usage",imported)
        self.assertEqual(self.bob.get("/api/history/"+imported["history_id"]).status_code,404)
        self.assertEqual(self.alice.get("/api/history/"+imported["history_id"]).status_code,200)
        self.assertEqual(post(self.alice,"open",self.admin_key).json()["data"]["history_id"],imported["history_id"])
        self.assertEqual(post(self.alice,"publish",self.alice_key).json()["status"],"pending")
        self.assertEqual(post(self.bob,"open",self.alice_key).status_code,404)
        self.assertEqual(post(self.alice,"approve",self.alice_key).status_code,403)
        self.assertEqual(post(self.admin,"approve",self.alice_key).status_code,200)
        self.assertEqual(len(self.guest.get("/api/community/feed").json()["items"]),2)
        self.assertEqual(post(self.bob,"open",self.alice_key).status_code,200)
        self.assertEqual(post(self.bob,"unpublish",self.alice_key).status_code,404)
        self.assertEqual(post(self.admin,"unpublish",self.alice_key).status_code,200)
        self.assertEqual(self.alice.get("/api/history/"+self.alice_key).status_code,200)
        owner=self.main.member_actor("alice","Alice").owner
        self.assertEqual(self.admin.post("/api/admin/member-status",json={"id":owner,"suspended":True}).status_code,200)
        self.assertEqual(self.alice.get("/api/history").status_code,403)
        self.assertTrue(self.alice.get("/api/auth/session").json()["suspended"])
        self.assertEqual(self.admin.post("/api/admin/member-status",json={"id":owner,"suspended":False}).status_code,200)
        self.assertEqual(self.alice.get("/api/history").status_code,200)

    def test_quota_admin_unlimited(self):
        actor=self.main.member_actor("alice","Alice")
        for _ in range(10):self.assertTrue(self.main.web_registry.reserve(actor,"ai"))
        self.assertFalse(self.main.web_registry.reserve(actor,"ai"))
        self.assertEqual(self.alice.post("/api/youtube",json={}).status_code,429)
        for _ in range(100):self.assertTrue(self.main.web_registry.reserve(self.main.Actor("admin","admin","jackn"),"ai"))
        self.assertNotEqual(self.admin.post("/api/youtube",json={}).status_code,429)


if __name__=="__main__":unittest.main()
