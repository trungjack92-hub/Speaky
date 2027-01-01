import os
import tempfile
import unittest
from unittest.mock import patch
from fastapi import HTTPException,FastAPI
from fastapi.testclient import TestClient
from web_access import AccessRegistry,member_actor
from premium_membership_v1 import Membership
import social_login_v2 as social
import ios_credit_bridge_v2 as ios

class UnifiedTests(unittest.TestCase):
    def test_single_use_state(self):
        state,verifier=social.new_state("google",None)
        with self.assertRaises(HTTPException):social.consume(state,"wrong")
        self.assertEqual(social.consume(state,state),("google",verifier,None))
        with self.assertRaises(HTTPException):social.consume(state,state)
    def test_google_identity(self):
        with patch.object(social,"request_json",side_effect=[{"access_token":"test-token"},{"sub":"123","email_verified":True,"name":"A","email":"a@example.com"}]):
            self.assertEqual(social.provider_identity("google",dict(client="c",secret="x",redirect="https://a.com"),"code","pkce")["subject"],"123")
        with patch.object(social,"request_json",side_effect=[{"access_token":"test-token"},{"sub":"123","email_verified":False}]):
            with self.assertRaises(HTTPException):social.provider_identity("google",dict(client="c",secret="x",redirect="https://a.com"),"code","pkce")
    def test_facebook_app_mismatch(self):
        with patch.object(social,"request_json",side_effect=[{"access_token":"test-token"},{"data":{"is_valid":True,"app_id":"other","type":"USER"}}]):
            with self.assertRaises(HTTPException):social.provider_identity("facebook",dict(client="c",secret="x",redirect="https://a.com",version="v27.0"),"code","pkce")
    def test_shared_wallet(self):
        with tempfile.TemporaryDirectory() as d:
            access=AccessRegistry(d);r=Membership(access)
            actor=member_actor("alice","Alice");access.active(actor);r.adjust(actor.owner,"a"*32,5,"pilot")
            body=dict(op="reserve",profile_id="alice",name="Alice",request_id="b"*32,cost=2)
            ios.apply(r,ios.Operation(**body));ios.apply(r,ios.Operation(**body))
            self.assertEqual(r.summary(actor.owner)["credits"],3)
            r.debit(actor.owner,1,"/api/youtube")
            self.assertEqual(r.summary(actor.owner)["credits"],2)
            for _ in range(2):ios.apply(r,ios.Operation(**{**body,"op":"refund"}))
            self.assertEqual(r.summary(actor.owner)["credits"],4)
            with self.assertRaises(HTTPException):ios.apply(r,ios.Operation(**body))
            access.suspend(actor.owner,True)
            with self.assertRaises(HTTPException):ios.apply(r,ios.Operation(**{**body,"op":"summary"}))
    def test_bridge_auth(self):
        with tempfile.TemporaryDirectory() as d,patch.dict(os.environ,{"SPEAKY_IOS_CREDITS_ENABLED":"1","SPEAKY_IOS_CREDIT_BRIDGE_SECRET":"a"*64}):
            app=FastAPI();app.include_router(ios.router_for(Membership(AccessRegistry(d))))
            c=TestClient(app)
            body={"op":"summary","profile_id":"alice","name":"Alice"}
            self.assertEqual(c.post(ios.PATH,json=body).status_code,403)
            self.assertEqual(c.post(ios.PATH,json=body,headers={"Authorization":"Bearer "+"a"*64}).json()["credits"],0)
if __name__=="__main__":unittest.main()
