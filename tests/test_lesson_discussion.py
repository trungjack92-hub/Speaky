"""Offline route tests: no production data or credentials."""
import sqlite3
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
import lesson_discussion


class DiscussionRoutes(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.path=Path(self.tmp.name)
        self.public="a"*32
        self.private="b"*32
        self.imported="c"*32
        self.pending="d"*32

        def catalogue():return sqlite3.connect(self.path/"catalog.db")
        def personal(owner):return sqlite3.connect(self.path/(owner+".db"))
        with catalogue() as db:
            lesson_discussion.init(db)
            for key,status in [(self.public,"approved"),(self.pending,"pending")]:
                db.execute("INSERT INTO public_lessons VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                           (key,"admin","Admin",key,"YouTube","Public","{}",None,"Sports",1,0,status,"rev"))
        with personal("alice") as db:
            db.execute("CREATE TABLE community_imports(publication_id,revision,lesson_id)")
            db.execute("INSERT INTO community_imports VALUES(?,?,?)",(self.public,"rev",self.imported))
        app=FastAPI()
        @app.middleware("http")
        async def identity(request: Request, next_call):
            role=request.headers.get("x-test-role","guest")
            request.state.actor=SimpleNamespace(role=role,owner="alice" if role=="member" else "admin" if role=="admin" else "")
            return await next_call(request)
        app.include_router(lesson_discussion.build_router(catalogue,personal))
        self.client=TestClient(app)
        self.bridge=patch.object(lesson_discussion,"upstream",return_value={"items":[]})
        self.mock=self.bridge.start()
        self.config=patch.object(lesson_discussion,"admin_bridge_configured",return_value=True);self.config.start()
        self.identity=patch.object(lesson_discussion,"verified_member",return_value={"profileId":"alice-id"});self.identity.start()
        self.env=patch.dict("os.environ",{"SPEAKY_WEB_ADMIN_BRIDGE_SECRET":"a"*64});self.env.start()

    def tearDown(self):
        self.client.close();self.bridge.stop();self.config.stop();self.identity.stop();self.env.stop();self.tmp.cleanup()

    def test_visibility_and_auth(self):
        path="/api/discussion/thread/"
        self.assertEqual(self.client.get(path+self.public).status_code,200)
        body=self.mock.call_args.kwargs["body"]
        self.assertEqual(body["role"],"guest")
        self.assertEqual(self.client.get(path+self.private).status_code,404)
        self.assertEqual(self.client.get(path+self.pending).status_code,404)
        comment={"action":"helpful","id":"e"*32}
        self.assertEqual(self.client.post(path+self.public,json=comment).status_code,401)
        self.assertEqual(self.client.post(path+self.public,json=comment,headers={"x-test-role":"member","Origin":"https://other.invalid"}).status_code,403)
        self.assertEqual(self.client.post(path+self.public,json={**comment,"profile":"admin","role":"admin"},headers={"x-test-role":"member"}).status_code,200)
        self.assertEqual(self.mock.call_args.kwargs["body"]["profile"],"alice-id")
        self.assertEqual(self.mock.call_args.kwargs["body"]["role"],"member")

    def test_local_mapping(self):
        path="/api/discussion/local/"
        self.assertEqual(self.client.get(path+self.public).status_code,401)
        self.assertEqual(self.client.get(path+self.public,headers={"x-test-role":"admin"}).json()["publication"],self.public)
        self.assertIsNone(self.client.get(path+self.public,headers={"x-test-role":"member"}).json()["publication"])
        self.assertEqual(self.client.get(path+self.imported,headers={"x-test-role":"member"}).json()["publication"],self.public)
        self.assertIsNone(self.client.get(path+self.pending,headers={"x-test-role":"admin"}).json()["publication"])


if __name__=="__main__":unittest.main()
