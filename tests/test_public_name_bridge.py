import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient

import chat_room
from web_access import member_actor


class BridgeTests(unittest.TestCase):
    def test_account_bound_rename(self):
        app=FastAPI()
        actor=member_actor("one","Original")

        @app.middleware("http")
        async def session(request, call_next):
            request.state.actor=actor
            return await call_next(request)

        app.include_router(chat_room.router)
        client=TestClient(app)
        client.cookies.set(chat_room.CHAT_COOKIE,chat_room._encode("token","Original"))
        with patch.object(chat_room,"upstream",return_value={"name":"Alex Phung"}) as api:
            path="/api/chat/display-name"
            data={"name":"Alex Phung"}
            self.assertEqual(client.post(path,json=data).status_code,409)
            api.assert_not_called()
            response=client.post(path,json=data,headers={"X-Speaky-Account":actor.owner})
            self.assertEqual(response.json(),data)
            api.assert_called_once_with("POST","display-name",body=data,token="token")
