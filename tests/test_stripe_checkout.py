import hashlib
import hmac
import json
import os
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
import premium_membership_v1 as pay
from web_access import AccessRegistry, member_actor


class StripeTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.user = member_actor("one", "Member")
        access = AccessRegistry(tmp.name)
        access.active(self.user)
        self.registry = pay.Membership(access)
        app = FastAPI()
        app.include_router(pay.router_for(self.registry))

        @app.middleware("http")
        async def actor(request, call_next):
            request.state.actor = self.user
            return await call_next(request)

        self.client = TestClient(app)
        env = patch.dict(os.environ, {
            "SPEAKY_STRIPE_LIVE_ENABLED": "1",
            "SPEAKY_STRIPE_LIVE_SECRET_KEY": "sk_live_dummy",
            "SPEAKY_STRIPE_LIVE_WEBHOOK_SECRET": "whsec_dummy",
            "SPEAKY_PAYMENT_RETURN_ORIGIN": "https://example.invalid",
        })
        env.start()
        self.addCleanup(env.stop)
        mock = patch.object(pay, "stripe_request", side_effect=self.stripe)
        self.api = mock.start()
        self.addCleanup(mock.stop)
        self.mode = "live"

    def stripe(self, config, method, path, data=None, idem=None):
        if method == "POST":
            self.assertEqual(data["line_items[0][price_data][unit_amount]"], "490")
            self.order = idem
            self.session = dict(id="cs_"+self.mode+"_fixture", mode="payment", livemode=self.mode=="live",
                                metadata={"speaky_order":idem}, amount_total=490, currency="aud",
                                client_reference_id=idem, payment_status="unpaid",
                                url="https://checkout.stripe.com/example")
        return self.session

    def buy(self):
        return self.client.post("/api/membership/checkout",
            headers={"X-Speaky-Account":self.user.owner,"X-Speaky-Mode":self.mode},
            json={"request_id":"a"*32,"package":"starter"})

    def notify(self, secret=b"whsec_dummy"):
        raw=json.dumps({"type":"checkout.session.completed","livemode":self.mode=="live",
                        "data":{"object":{"id":self.session["id"]}}}).encode()
        stamp=str(int(time.time()))
        sig=hmac.new(secret,stamp.encode()+b"."+raw,hashlib.sha256).hexdigest()
        return self.client.post(pay.WEBHOOK,content=raw,headers={"stripe-signature":f"t={stamp},v1={sig}"})

    def test_webhook_then_return(self):
        self.assertEqual(self.buy().status_code,200)
        self.assertEqual(self.buy().status_code,200)
        self.assertEqual(self.api.call_count,1)
        self.session["payment_status"]="paid"
        self.assertEqual(self.notify(b"invalid").status_code,400)
        for _ in range(2):
            self.assertEqual(self.notify().status_code,200)
        self.assertTrue(self.client.post("/api/membership/orders/"+self.order).json()["paid"])
        self.assertEqual(self.registry.summary(self.user.owner)["credits"],10)

    def test_return_then_webhook_and_owner(self):
        self.buy()
        path="/api/membership/orders/"+self.order
        self.assertFalse(self.client.post(path).json()["paid"])
        self.session["payment_status"]="paid"
        self.assertTrue(self.client.post(path).json()["paid"])
        self.notify()
        self.assertEqual(self.registry.summary(self.user.owner)["credits"],10)
        self.user=member_actor("two","Other")
        self.assertEqual(self.client.post(path).status_code,404)

    def test_reject_mismatch(self):
        self.buy()
        self.session["payment_status"]="paid"
        for field,value in [("currency","usd"),("amount_total",1),("livemode",False),("metadata",{})]:
            with patch.dict(self.session,{field:value}):
                self.assertEqual(self.notify().status_code,409)
        self.assertEqual(self.registry.summary(self.user.owner)["credits"],0)

    def test_disabled_and_wrong_mode(self):
        self.mode="test"
        self.assertEqual(self.buy().status_code,409)
        with patch.dict(os.environ,{"SPEAKY_STRIPE_LIVE_SECRET_KEY":"sk_test_dummy"}):
            self.assertEqual(self.buy().status_code,503)
        self.api.assert_not_called()

    def test_sandbox(self):
        self.mode="test"
        with patch.dict(os.environ,{"SPEAKY_STRIPE_LIVE_ENABLED":"0","SPEAKY_STRIPE_TEST_ENABLED":"1",
            "SPEAKY_STRIPE_TEST_SECRET_KEY":"sk_test_dummy","SPEAKY_STRIPE_TEST_WEBHOOK_SECRET":"whsec_dummy"}):
            self.assertEqual(self.buy().status_code,200)
            self.session["payment_status"]="paid"
            self.assertEqual(self.notify().status_code,200)
            summary=self.registry.summary(self.user.owner)
            self.assertEqual((summary["credits"],summary["testCredits"]),(0,10))
