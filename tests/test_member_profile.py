import tempfile
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from member_profile import router_for
from web_access import AccessRegistry, member_actor, GUEST, ADMIN


class ProfileTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        app = FastAPI()
        app.include_router(router_for(AccessRegistry(directory.name)))
        self.actor = member_actor("one", "Sam")

        @app.middleware("http")
        async def session(request, call_next):
            request.state.actor = self.actor
            return await call_next(request)

        self.client = TestClient(app)
        self.url = "/api/me/profile"
        self.headers = {"X-Speaky-Account": self.actor.owner}
        self.data = dict(nickname="Hà", language="Tiếng Việt", level="B1",
                         bio="Xin chào", goal="Speak confidently")

    def save(self, **changes):
        return self.client.post(self.url, headers=self.headers, json=self.data | changes)

    def test_private_and_persistent(self):
        self.assertEqual(self.save().status_code, 200)
        self.actor = member_actor("two", "Sam")
        self.assertEqual(self.client.get(self.url).json()["bio"], "")
        self.assertEqual(self.save().status_code, 409)
        self.actor = member_actor("one", "New name")
        result = self.client.get(self.url)
        self.assertIn("no-store", result.headers["cache-control"])
        self.assertEqual(result.json(), dict(self.data, accountKey=self.actor.owner, name="New name"))
        self.assertEqual(self.save(bio="").status_code, 200)
        self.assertEqual(self.client.get(self.url).json()["bio"], "")

    def test_invalid_fields(self):
        for change in [dict(level="C3"), dict(bio="x"*281), dict(owner="other"), dict(credits=100)]:
            self.assertEqual(self.save(**change).status_code, 422)

    def test_member_only(self):
        for self.actor in [GUEST, ADMIN]:
            self.assertEqual(self.client.get(self.url).status_code, 403)
            self.assertEqual(self.save().status_code, 403)
