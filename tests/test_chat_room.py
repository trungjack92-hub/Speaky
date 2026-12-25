"""Offline contract tests; no live account or production data is accessed."""
import unittest
from unittest.mock import patch
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import chat_room

ID = "448E0369-3CC2-4846-97ED-F9FDFED0B7F2"
MESSAGE = {"id": ID, "name": "Mia", "points": 110, "text": "<script>literal text</script>",
           "replyTo": "Jack", "markedHelpful": False, "myReaction": "heart",
           "reactionCounts": {"heart": 2, "thanks": 1, "unknown": 8}, "email": "private@example.invalid"}
TOKEN = "mock-server-token"


class ChatRoomTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(chat_room.router)
        self.client = TestClient(app, base_url="https://testserver")
        self.calls = []
        self.messages = [dict(MESSAGE)]
        self.next_error = None
        self.log_out_error = False
        self.original_upstream = chat_room.upstream
        self.patch = patch.object(chat_room, "upstream", side_effect=self.upstream)
        self.patch.start()

    def tearDown(self):
        self.patch.stop()
        self.client.close()

    def upstream(self, method, path, *, body=None, token=None, **kwargs):
        self.calls.append((method, path, body, token))
        if self.next_error:
            err = self.next_error
            self.next_error = None
            raise err
        if path == "login":
            return {"name": "Jack", "token": TOKEN, "private": "not returned"}
        if path == "messages?reactions=2":
            return self.messages
        if path == "logout" and self.log_out_error:
            raise HTTPException(503, "Unavailable")
        return {"ok": True, "token": "must not be returned"}

    def login(self):
        response = self.client.post("/api/chat/login", json={"email":"jack@example.invalid","password":"example-password"})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json(),{"authenticated":True,"name":"Jack"})
        return response

    def test_requires_account(self):
        self.assertEqual(self.client.get("/api/chat/session").json(), {"authenticated":False,"name":None})
        self.assertEqual(self.client.get("/api/chat/messages").status_code,401)
        self.assertEqual(self.client.post("/api/chat/helpful",json={"id":ID}).status_code,401)
        self.assertEqual(self.calls,[])

    def test_login_cookie_and_response(self):
        response=self.login()
        cookie=response.headers["set-cookie"].lower()
        self.assertIn("httponly",cookie)
        self.assertIn("secure",cookie)
        self.assertIn("samesite=strict",cookie)
        self.assertNotIn(TOKEN,response.text)
        self.assertEqual(self.client.get("/api/chat/session").json(),{"authenticated":True,"name":"Jack"})

    def test_message_contract_and_private_data(self):
        self.login()
        response=self.client.get("/api/chat/messages")
        self.assertEqual(response.status_code,200)
        self.assertEqual(self.calls[-1],("GET","messages?reactions=2",None,TOKEN))
        data=response.json()[0]
        self.assertEqual(data["id"], ID)
        self.assertEqual(data["points"], 110)
        self.assertEqual(data["reactionCounts"], {"heart":2,"thanks":1})
        self.assertEqual(data["text"], MESSAGE["text"])
        self.assertNotIn("email",data)

    def test_ai_companion_contract(self):
        bot={**MESSAGE,"name":"Alex [AI]","points":0,"isAI":True,"markedHelpful":False}
        self.messages=[bot]
        self.login()
        result=self.client.get("/api/chat/messages").json()[0]
        self.assertTrue(result["isAI"])
        self.assertIsNone(result["markedHelpful"])
        self.assertEqual(result["points"],0)

    def test_write_contract_preserves_id_and_reply(self):
        self.login()
        body={"id":ID,"text":"Hello!","replyTo":"Mia"}
        for _ in range(2):
            response=self.client.post("/api/chat/messages",json=body)
            self.assertEqual(response.json(),{"ok":True})
            self.assertEqual(self.calls[-1],("POST","messages",body,TOKEN))
        for path in ["helpful","reports","blocks"]:
            self.assertEqual(self.client.post("/api/chat/"+path,json={"id":ID}).status_code,200)
            self.assertEqual(self.calls[-1],("POST",path,{"id":ID},TOKEN))
        for reaction in ["heart","thanks","laugh","wow","sad","clap",""]:
            self.assertEqual(self.client.post("/api/chat/reactions",json={"id":ID,"reaction":reaction}).status_code,200)
            self.assertEqual(self.calls[-1],("POST","reactions",{"id":ID,"reaction":reaction},TOKEN))

    def test_bad_payload_and_origin(self):
        self.login()
        before=len(self.calls)
        self.assertEqual(self.client.post("/api/chat/messages",json={"id":ID,"text":" "}).status_code,422)
        self.assertEqual(self.client.post("/api/chat/messages",json={"id":ID,"text":"😀"*1001}).status_code,422)
        self.assertEqual(self.client.post("/api/chat/reactions",json={"id":ID,"reaction":"invalid"}).status_code,422)
        self.assertEqual(self.client.post("/api/chat/helpful",json={"id":"wrong"}).status_code,422)
        self.assertEqual(self.client.post("/api/chat/helpful",json={"id":ID},headers={"Origin":"https://evil.invalid"}).status_code,403)
        self.assertEqual(self.client.post("/api/chat/logout",json={},headers={"Sec-Fetch-Site":"same-site"}).status_code,403)
        self.assertEqual(len(self.calls),before)

    def test_expired_token_clears_session(self):
        self.login()
        self.next_error=HTTPException(401,"Expired")
        response=self.client.get("/api/chat/messages")
        self.assertEqual(response.status_code,401)
        self.assertIn("max-age=0",response.headers["set-cookie"].lower())
        self.assertFalse(self.client.get("/api/chat/session").json()["authenticated"])

    def test_tampered_cookie_rejected(self):
        self.login()
        cookie=self.client.cookies.get(chat_room.CHAT_COOKIE)
        self.client.cookies.clear()
        self.client.cookies.set(chat_room.CHAT_COOKIE,cookie[:-1]+("0" if cookie[-1]!="0" else "1"))
        before=len(self.calls)
        self.assertEqual(self.client.get("/api/chat/messages").status_code,401)
        self.assertEqual(len(self.calls),before)

    def test_register_and_logout(self):
        body={"email":"jack@example.invalid","name":"Jack","password":"example-password"}
        data=self.client.post("/api/chat/register",json=body)
        self.assertEqual(data.json(),{"ok":True})
        self.assertEqual(self.calls[-1],("POST","register",body,None))
        self.login()
        self.assertEqual(self.client.post("/api/chat/logout",json={}).json(),{"ok":True})
        self.assertEqual(self.calls[-1],("POST","logout",{},TOKEN))
        self.assertFalse(self.client.get("/api/chat/session").json()["authenticated"])

    def test_remote_logout_unavailable_still_clears_browser_cookie(self):
        self.login()
        self.log_out_error=True
        self.assertEqual(self.client.post("/api/chat/logout",json={}).json(),{"ok":True,"remoteLogout":False})
        self.assertFalse(self.client.get("/api/chat/session").json()["authenticated"])

    def test_empty_feed_is_empty_not_sample_data(self):
        self.login()
        self.messages=[]
        self.assertEqual(self.client.get("/api/chat/messages").json(),[])

    def test_redirects_disallowed(self):
        redirect = chat_room.NoRedirect().redirect_request(None,None,302,"Found",{},"https://evil.invalid")
        self.assertIsNone(redirect)
        # A caller cannot select arbitrary upstream URLs.
        with self.assertRaises(RuntimeError):
            self.original_upstream("GET","https://evil.invalid")


if __name__ == "__main__":
    unittest.main()
