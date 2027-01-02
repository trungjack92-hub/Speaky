"""Web credit ledger and mode-isolated Stripe Checkout. Existing community identity is authoritative."""
import hashlib
import hmac
import json
import os
import re
import time
import uuid
from contextlib import closing
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, StrictInt
from starlette.concurrency import run_in_threadpool

from web_access import quota_kind

PACKAGES = {"starter": (490, 10), "standard": (950, 20), "plus": (1900, 45)}
WEBHOOK = "/api/membership/stripe-webhook"


def charge_for(path, body=None):
    path = path.rstrip("/")
    if path in ("/api/smart-clip", "/api/youtube/timeline"):
        return 0
    if quota_kind(path) != "ai":
        return None
    if path == "/api/youtube":
        if not isinstance(body, dict):
            raise HTTPException(422, "Invalid lesson segment")
        start, end = body.get("start"), body.get("end")
        if type(start) is not int or type(end) is not int or start < 0 or not 0 < end-start <= 300:
            raise HTTPException(422, "Choose a valid segment up to 300 seconds")
        return (end-start+59)//60
    return 1


class Membership:
    def __init__(self, access):
        self.access = access

    def db(self):
        conn = self.access.db()
        conn.executescript("""
          CREATE TABLE IF NOT EXISTS premium_ledger (
            id TEXT PRIMARY KEY, owner TEXT NOT NULL, bucket TEXT NOT NULL,
            delta INTEGER NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS premium_ledger_owner ON premium_ledger(owner,bucket);
          CREATE TABLE IF NOT EXISTS premium_orders (
            id TEXT PRIMARY KEY, owner TEXT NOT NULL, request_id TEXT NOT NULL,
            package TEXT NOT NULL, amount INTEGER NOT NULL, credits INTEGER NOT NULL,
            session TEXT UNIQUE, url TEXT, paid INTEGER NOT NULL DEFAULT 0,
            UNIQUE(owner,request_id)
          );
        """)
        return conn

    @staticmethod
    def balance(conn, owner, bucket="live"):
        return conn.execute("SELECT COALESCE(SUM(delta),0) FROM premium_ledger WHERE owner=? AND bucket=?", (owner,bucket)).fetchone()[0]

    @staticmethod
    def member(conn, owner, active=True):
        row = conn.execute("SELECT suspended FROM members WHERE owner=?", (owner,)).fetchone()
        if row is None or (active and row[0]):
            raise HTTPException(403, "Active member required")

    @staticmethod
    def entry(conn, key, owner, bucket, delta, reason):
        conn.execute("INSERT INTO premium_ledger VALUES (?,?,?,?,?,?)", (key,owner,bucket,delta,reason,int(time.time())))

    def summary(self, owner):
        with closing(self.db()) as conn:
            live, test = self.balance(conn,owner),self.balance(conn,owner,"test")
            rows = conn.execute("SELECT bucket,delta,reason,created FROM premium_ledger WHERE owner=? ORDER BY rowid DESC LIMIT 30",(owner,)).fetchall()
        return {"premium":live>0,"credits":live,"testCredits":test,"transactions":[dict(bucket=r[0],delta=r[1],reason=r[2],created=r[3]) for r in rows]}

    def debit(self, owner, cost, path):
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            self.member(conn,owner)
            balance = self.balance(conn,owner)
            if balance < max(1,cost):
                return None
            if not cost:
                return ""
            key = "use:"+uuid.uuid4().hex
            self.entry(conn,key,owner,"live",-cost,"AI "+path)
            return key

    def refund(self, owner, key):
        if not key:
            return
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT delta FROM premium_ledger WHERE owner=? AND id=? AND bucket='live'",(owner,key)).fetchone()
            if row and key.startswith("use:") and not conn.execute("SELECT 1 FROM premium_ledger WHERE id=?",("refund:"+key,)).fetchone():
                self.entry(conn,"refund:"+key,owner,"live",-row[0],"AI request failed")

    def adjust(self, owner, request_id, delta, reason):
        if type(delta) is not int or not 0<abs(delta)<=500 or not reason.strip():
            raise HTTPException(422,"Invalid credit adjustment")
        key = "admin:"+request_id
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            self.member(conn,owner,False)
            old = conn.execute("SELECT owner,delta,reason FROM premium_ledger WHERE id=?",(key,)).fetchone()
            label = "Admin: "+reason.strip()
            if old:
                if old != (owner,delta,label):
                    raise HTTPException(409,"Adjustment key already used")
            else:
                if self.balance(conn,owner)+delta<0:
                    raise HTTPException(409,"Insufficient credits")
                self.entry(conn,key,owner,"live",delta,label)
        return self.summary(owner)

    def create_order(self, owner, request_id, package, live=False):
        if package not in PACKAGES:
            raise HTTPException(422,"Unknown package")
        amount, credits = PACKAGES[package]
        if live:
            request_id = "live:" + request_id
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            self.member(conn,owner)
            row=conn.execute("SELECT id,package,amount,credits,session,url,paid FROM premium_orders WHERE owner=? AND request_id=?",(owner,request_id)).fetchone()
            if row:
                if row[1]!=package:
                    raise HTTPException(409,"Checkout request already used")
                return row
            key=("live_" if live else "") + uuid.uuid4().hex
            conn.execute("INSERT INTO premium_orders(id,owner,request_id,package,amount,credits) VALUES(?,?,?,?,?,?)",(key,owner,request_id,package,amount,credits))
            return (key,package,amount,credits,None,None,0)

    def bind(self, key, session, url):
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            row=conn.execute("SELECT session FROM premium_orders WHERE id=?",(key,)).fetchone()
            if not row or (row[0] and row[0]!=session):
                raise HTTPException(409,"Checkout mismatch")
            conn.execute("UPDATE premium_orders SET session=?,url=? WHERE id=?",(session,url,key))

    def fulfill(self, session, live=False):
        key=session.get("client_reference_id")
        if not isinstance(key,str) or key.startswith("live_") != live:
            return False
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            row=conn.execute("SELECT owner,amount,credits,session,paid FROM premium_orders WHERE id=?",(key,)).fetchone()
            if not row:
                return False
            owner,amount,credits,bound,paid=row
            if not bound or not valid_session(session,key,amount,live) or session.get("id")!=bound:
                raise HTTPException(409,"Checkout does not match an order")
            if session.get("payment_status")!="paid":
                return False
            if not paid:
                bucket="live" if live else "test"
                self.entry(conn,"stripe-"+bucket+":"+key,owner,bucket,credits,
                           f"Stripe · A${amount/100:.2f}" if live else "Stripe TEST checkout")
                conn.execute("UPDATE premium_orders SET paid=1 WHERE id=?",(key,))
            return True


def stripe_config():
    if os.getenv("SPEAKY_STRIPE_LIVE_ENABLED")=="1":
        key=os.getenv("SPEAKY_STRIPE_LIVE_SECRET_KEY","")
        secret=os.getenv("SPEAKY_STRIPE_LIVE_WEBHOOK_SECRET","")
        origin=os.getenv("SPEAKY_PAYMENT_RETURN_ORIGIN","").rstrip("/")
        parsed=urlsplit(origin)
        if (key.startswith(("sk_live_","rk_live_")) and secret.startswith("whsec_")
                and parsed.scheme=="https" and parsed.hostname and not
                (parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment)):
            return key,secret,origin
        return None
    key=os.getenv("SPEAKY_STRIPE_TEST_SECRET_KEY","")
    secret=os.getenv("SPEAKY_STRIPE_TEST_WEBHOOK_SECRET","")
    origin=os.getenv("SPEAKY_PAYMENT_RETURN_ORIGIN","").rstrip("/")
    parsed=urlsplit(origin)
    if (os.getenv("SPEAKY_STRIPE_TEST_ENABLED")=="1" and key.startswith("sk_test_") and secret.startswith("whsec_")
        and parsed.scheme=="https" and parsed.hostname and not (parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment)):
        return key,secret,origin
    return None


def stripe_request(config, method, path, data=None, idem=None):
    import requests
    headers={"Authorization":"Bearer "+config[0]}
    if idem:
        headers["Idempotency-Key"]="speaky-"+idem
    try:
        r=requests.request(method,"https://api.stripe.com/v1/"+path,headers=headers,data=data,timeout=15,allow_redirects=False)
        if r.status_code!=200:
            raise ValueError("Stripe response")
        result=r.json()
        if not isinstance(result,dict):
            raise ValueError("Stripe response")
        return result
    except Exception:
        raise HTTPException(502,"Stripe checkout unavailable") from None


def valid_session(session,key,amount,live=False):
    return (isinstance(session.get("id"),str) and re.fullmatch(r"cs_live_[A-Za-z0-9_]+" if live else r"cs_test_[A-Za-z0-9_]+",session["id"])
        and session.get("livemode") is live and session.get("mode")=="payment"
        and session.get("client_reference_id")==key and isinstance(session.get("metadata"),dict)
        and session["metadata"].get("speaky_order")==key and session.get("amount_total")==amount
        and session.get("currency")=="aud")


def verify_event(raw, signature, secret, now=None, live=False):
    try:
        pieces=[x.split("=",1) for x in signature.split(",")]
        timestamps=[v for k,v in pieces if k=="t"]
        if len(timestamps)!=1:
            raise ValueError()
        stamp=int(timestamps[0])
        if abs((time.time() if now is None else now)-stamp)>300:
            raise ValueError()
        expected=hmac.new(secret.encode(),str(stamp).encode()+b"."+raw,hashlib.sha256).hexdigest()
        if not any(hmac.compare_digest(v,expected) for k,v in pieces if k=="v1"):
            raise ValueError()
        event=json.loads(raw)
        if not isinstance(event,dict) or event.get("livemode") is not live:
            raise ValueError()
        return event
    except (ValueError,TypeError,UnicodeError):
        raise HTTPException(400,"Invalid Stripe webhook") from None


class Adjustment(BaseModel):
    id: str=Field(pattern=r"^[a-f0-9]{64}$")
    request_id: str=Field(pattern=r"^[a-f0-9-]{32,36}$")
    delta: StrictInt
    reason: str=Field(min_length=1,max_length=120)


class Checkout(BaseModel):
    package: str=Field(max_length=20)
    request_id: str=Field(pattern=r"^[a-f0-9-]{32,36}$")


def router_for(registry):
    router=APIRouter()

    @router.get("/api/membership")
    def membership(request: Request):
        actor=request.state.actor
        if actor.role=="admin":
            return {"premium":True,"unlimited":True}
        if actor.role!="member":
            raise HTTPException(401,"Sign in required")
        config=stripe_config()
        live=bool(config and not config[0].startswith("sk_test_"))
        packages=[dict(id=k,amount=v[0],credits=v[1]) for k,v in PACKAGES.items()]
        return {**registry.summary(actor.owner), "liveCheckout":live and os.getenv("SPEAKY_CHECKOUT_PAUSED")!="1", "packages":packages,
                "testCheckout":bool(config and not live and os.getenv("SPEAKY_CHECKOUT_PAUSED")!="1"),"testPackages":packages if not live else []}

    @router.post("/api/admin/member-credits")
    def adjust(request: Request, body: Adjustment):
        if request.state.actor.role!="admin":
            raise HTTPException(403,"Administrator only")
        return registry.adjust(body.id,body.request_id,body.delta,body.reason)

    @router.post("/api/membership/checkout")
    def checkout(request: Request, body: Checkout):
        if os.getenv("SPEAKY_CHECKOUT_PAUSED")=="1":
            raise HTTPException(503,"New purchases are paused")
        actor=request.state.actor
        if actor.role!="member":
            raise HTTPException(403,"Member required")
        config=stripe_config()
        if not config:
            raise HTTPException(503,"Stripe checkout is not configured")
        live=not config[0].startswith("sk_test_")
        if request.headers.get("X-Speaky-Account") != actor.owner:
            raise HTTPException(409,"Account changed. Reload before purchasing.")
        if request.headers.get("X-Speaky-Mode") != ("live" if live else "test"):
            raise HTTPException(409,"Payment mode changed. Reload before purchasing.")
        key,package,amount,credits,bound,url,paid=registry.create_order(actor.owner,body.request_id,body.package,live)
        if paid:
            raise HTTPException(409,"Checkout already paid")
        if bound and url:
            return {"url":url}
        session=stripe_request(config,"POST","checkout/sessions",{
            "mode":"payment","payment_method_types[0]":"card",
            "success_url":config[2]+"/?membership=success&order="+key,"cancel_url":config[2]+"/?membership=cancel",
            "client_reference_id":key,"metadata[speaky_order]":key,
            "line_items[0][price_data][currency]":"aud","line_items[0][price_data][unit_amount]":str(amount),
            "line_items[0][price_data][product_data][name]":f"FluenBee {credits} AI credits" if live else f"FluenBee TEST {credits} credits",
            "line_items[0][quantity]":"1"},key)
        url=session.get("url")
        if not valid_session(session,key,amount,live) or not isinstance(url,str) or not url.startswith("https://checkout.stripe.com/"):
            raise HTTPException(502,"Invalid Stripe checkout")
        registry.bind(key,session["id"],url)
        return {"url":url}

    @router.post("/api/membership/orders/{key}")
    def reconcile(request: Request, key: str):
        actor=request.state.actor
        if actor.role!="member":
            raise HTTPException(403,"Member required")
        with closing(registry.db()) as db:
            row=db.execute("SELECT session,paid FROM premium_orders WHERE owner=? AND id=?",
                           (actor.owner,key)).fetchone()
        if not row or not row[0]:
            raise HTTPException(404,"Order unavailable")
        live=key.startswith("live_")
        if row[1]:
            return {"paid":True,"live":live}
        config=stripe_config()
        if not config or live != (not config[0].startswith("sk_test_")):
            raise HTTPException(503,"Payment verification unavailable")
        session=stripe_request(config,"GET","checkout/sessions/"+row[0])
        if session.get("id")!=row[0] or session.get("client_reference_id")!=key:
            raise HTTPException(409,"Order mismatch")
        return {"paid":registry.fulfill(session,live),"live":live}

    @router.post(WEBHOOK)
    async def webhook(request: Request):
        config=stripe_config()
        if not config:
            raise HTTPException(503,"Stripe checkout is not configured")
        raw=bytearray()
        async for part in request.stream():
            raw.extend(part)
            if len(raw)>524288:
                raise HTTPException(413,"Webhook too large")
        live=not config[0].startswith("sk_test_")
        event=verify_event(bytes(raw),request.headers.get("stripe-signature",""),config[1],live=live)
        if event.get("type") in ("checkout.session.completed","checkout.session.async_payment_succeeded"):
            data=event.get("data")
            obj=data.get("object") if isinstance(data,dict) else None
            session_id=obj.get("id") if isinstance(obj,dict) else None
            if not isinstance(session_id,str) or not re.fullmatch(r"cs_live_[A-Za-z0-9_]+" if live else r"cs_test_[A-Za-z0-9_]+",session_id):
                raise HTTPException(400,"Invalid Stripe session")
            session=await run_in_threadpool(stripe_request,config,"GET","checkout/sessions/"+session_id)
            if session.get("id")!=session_id:
                raise HTTPException(409,"Stripe session mismatch")
            await run_in_threadpool(registry.fulfill,session,live)
        return {"received":True}

    return router
