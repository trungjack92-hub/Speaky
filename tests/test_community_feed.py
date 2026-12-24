"""Tests of private feed publication and non-destructive lesson access."""
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
from community_feed import build_router

A, B, C = "a"*32, "b"*32, "c"*32


class CommunityFeedTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name)/"test.db"
        with self.db() as conn:
            conn.execute("CREATE TABLE lessons (id TEXT PRIMARY KEY, kind TEXT, title TEXT, created REAL, data TEXT, audio BLOB)")
            conn.executemany("INSERT INTO lessons VALUES (?,?,?,?,?,?)", [
                (A, "YouTube", "First lesson", 1, json.dumps({"youtube_id": "abcdefghijk", "clip_start": 10, "clip_end": 100, "analysis": {"private": "full lesson body"}}), None),
                (B, "say", "Second lesson", 2, json.dumps({"answer":"private until published"}), None),
                (C, "Audio", "Personal recording", 3, "{}", b"private audio"),
            ])
        app = FastAPI()
        app.include_router(build_router(self.db, lambda r: r.cookies.get("owner") == "yes"))
        self.client = TestClient(app)
        self.client.cookies.set("owner", "yes")

    def db(self):
        return sqlite3.connect(self.path)

    def tearDown(self):
        self.client.close()
        self.temp.cleanup()

    def publish(self, key=A, topic="General"):
        return self.client.post("/api/community/publish", json={"id": key, "topic": topic})

    def feed(self):
        r = self.client.get("/api/community/feed")
        self.assertEqual(r.status_code, 200)
        return r.json()["items"]

    def test_empty_and_no_history_exposure(self):
        self.assertEqual(self.feed(), [])
        self.assertEqual(self.client.post("/api/community/open",json={"id":A}).status_code,404)
        self.assertEqual(self.client.post("/api/community/open",json={"id":B}).status_code,404)

    def test_publish_selected_metadata_and_open(self):
        self.assertEqual(self.publish(A, "Workplace").status_code,200)
        items=self.feed(); self.assertEqual(len(items),1)
        item=items[0]
        self.assertEqual(item["author"],"Speaky Admin")
        self.assertEqual(item["topic"],"Workplace")
        self.assertEqual(item["duration"],90)
        self.assertEqual(item["youtube_id"],"abcdefghijk")
        self.assertNotIn("data",item)
        self.assertNotIn("analysis",item)
        self.assertNotIn("private",str(item))
        self.assertEqual(item["opens"],0)
        opened=self.client.post("/api/community/open",json={"id":A})
        self.assertEqual(opened.status_code,200)
        self.assertEqual(opened.json()["data"]["history_id"],A)
        self.assertEqual(opened.json()["data"]["analysis"],{"private":"full lesson body"})
        self.assertEqual(self.feed()[0]["opens"],1)
        # Re-publish remains idempotent; neither duplicates nor resets opens.
        self.publish(A,"Australian English")
        self.assertEqual(len(self.feed()),1)
        self.assertEqual(self.feed()[0]["opens"],1)
        self.assertEqual(self.feed()[0]["topic"],"Australian English")

    def test_unpublish_keeps_lesson_and_deleted_history_disappears(self):
        self.publish(A); self.publish(B)
        self.assertEqual(len(self.feed()),2)
        self.assertEqual(self.client.post("/api/community/unpublish",json={"id":A}).status_code,200)
        self.assertEqual(len(self.feed()),1)
        self.assertEqual(self.client.post("/api/community/open",json={"id":A}).status_code,404)
        with self.db() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM lessons").fetchone()[0],3)
            conn.execute("DELETE FROM lessons WHERE id=?",(B,))
        self.assertEqual(self.feed(),[])
        self.assertEqual(self.client.post("/api/community/open",json={"id":B}).status_code,404)

    def test_legacy_audio_never_published(self):
        self.assertEqual(self.publish(C).status_code,404)
        self.assertEqual(self.feed(),[])

    def test_validation_and_cross_origin(self):
        self.assertEqual(self.publish("wrong").status_code,422)
        self.assertEqual(self.publish(A,"unknown").status_code,422)
        self.assertEqual(self.publish("f"*32).status_code,404)
        self.assertEqual(self.client.post("/api/community/publish",json={"id":A},headers={"Origin":"https://other.invalid"}).status_code,403)
        self.assertEqual(self.client.post("/api/community/publish",json={"id":A},headers={"Sec-Fetch-Site":"same-site"}).status_code,403)
        self.assertEqual(self.feed(),[])

    def test_no_access_without_owner_login(self):
        self.client.cookies.clear()
        for path in ("publish","open","unpublish"):
            self.assertEqual(self.client.post("/api/community/"+path,json={"id":A}).status_code,401)
        self.assertEqual(self.client.get("/api/community/feed").status_code,401)

if __name__ == "__main__":
    unittest.main()
