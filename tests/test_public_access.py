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
