"""OAuth authorization-code flow, verified on Railway, linked on Render."""
import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import threading
import time
from urllib.parse import urlencode, urlsplit
from urllib.request import Request as ProviderRequest, build_opener

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from typing import Literal

import chat_room as chat

router=APIRouter(prefix="/api/chat/social")
COOKIE="speaky_oauth_state"
CALLBACK="/api/chat/social/callback"
PENDING={}
LOCK=threading.Lock()
TTL=600


def configuration(provider):
    if provider not in ("google","facebook"):
        return None
    origin=os.getenv("SPEAKY_SOCIAL_ORIGIN","").rstrip("/")
    try:
        p=urlsplit(origin)
        if p.scheme!="https" or not p.hostname or p.username or p.password or p.path or p.query or p.fragment:
            return None
    except ValueError:
        return None
    bridge=os.getenv("SPEAKY_SOCIAL_BRIDGE_SECRET","")
    if not re.fullmatch(r"[a-f0-9]{64}",bridge):
        return None
    prefix="SPEAKY_"+provider.upper()
    client=os.getenv(prefix+"_CLIENT_ID","")
    secret=os.getenv(prefix+"_CLIENT_SECRET","")
    version=os.getenv("SPEAKY_FACEBOOK_GRAPH_VERSION","")
    if not client or not secret or (provider=="facebook" and not re.fullmatch(r"v[0-9]{1,2}\.0",version)):
        return None
    return dict(client=client,secret=secret,redirect=origin+CALLBACK,bridge=bridge,version=version)


def request_json(url, *, data=None, bearer=None):
    headers={"Accept":"application/json"}
    if bearer:
        headers["Authorization"]="Bearer "+bearer
    if data is not None:
        headers["Content-Type"]="application/x-www-form-urlencoded"
    req=ProviderRequest(url,data=urlencode(data).encode() if data is not None else None,headers=headers)
    try:
        with build_opener(chat.NoRedirect()).open(req,timeout=15) as r:
            raw=r.read(128*1024+1)
            if len(raw)>128*1024:
                raise ValueError()
            result=json.loads(raw)
        if not isinstance(result,dict) or "error" in result:
            raise ValueError()
        return result
    except Exception:
        raise HTTPException(502,"Social provider could not verify this sign-in") from None


def provider_identity(provider,cfg,code,verifier):
    fields=dict(client_id=cfg["client"],client_secret=cfg["secret"],code=code,redirect_uri=cfg["redirect"])
    if provider=="google":
        result=request_json("https://oauth2.googleapis.com/token",data={**fields,"grant_type":"authorization_code","code_verifier":verifier})
        access=result.get("access_token")
        if not chat._valid_token(access):
            raise HTTPException(502,"Google token unavailable")
        # Code was exchanged directly using this client secret, exact redirect and PKCE.
        # Identity is fetched server-to-server from Google's OpenID UserInfo endpoint.
        identity=request_json("https://openidconnect.googleapis.com/v1/userinfo",bearer=access)
        if identity.get("email_verified") is not True:
            raise HTTPException(403,"Google email must be verified")
        subject=identity.get("sub")
    else:
        root="https://graph.facebook.com/"+cfg["version"]
        result=request_json(root+"/oauth/access_token?"+urlencode(fields))
        access=result.get("access_token")
        if not chat._valid_token(access):
            raise HTTPException(502,"Facebook token unavailable")
        info=request_json(root+"/debug_token?"+urlencode({"input_token":access}),bearer=cfg["client"]+"|"+cfg["secret"]).get("data")
        if not isinstance(info,dict) or info.get("is_valid") is not True or str(info.get("app_id"))!=cfg["client"] or info.get("type")!="USER":
            raise HTTPException(403,"Invalid Facebook identity")
        proof=hmac.new(cfg["secret"].encode(),access.encode(),hashlib.sha256).hexdigest()
        identity=request_json(root+"/me?"+urlencode({"fields":"id,name,email","appsecret_proof":proof}),bearer=access)
        subject=identity.get("id")
        if subject!=info.get("user_id"):
            raise HTTPException(403,"Facebook identity mismatch")
    if not isinstance(subject,str) or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,255}",subject):
        raise HTTPException(502,"Invalid provider profile")
    name=identity.get("name") or "Member"
    email=identity.get("email") or ""
    if not isinstance(name,str) or not isinstance(email,str):
        raise HTTPException(502,"Invalid provider profile")
    return dict(provider=provider,subject=subject,name=name[:200],email=email[:254])


class Start(BaseModel):
    provider: Literal["google","facebook"]
    link: bool=False


def new_state(provider,link_token):
    state=secrets.token_urlsafe(32)
    verifier=secrets.token_urlsafe(48)
    with LOCK:
        now=time.monotonic()
        for k,v in list(PENDING.items()):
            if v[0]<=now:
                del PENDING[k]
        if len(PENDING)>=1024:
            raise HTTPException(429,"Sign-in is busy. Please try again")
        PENDING[state]=(now+TTL,provider,verifier,link_token)
    return state,verifier


def consume(state,cookie):
    if not state or not cookie or not hmac.compare_digest(state,cookie):
        raise HTTPException(400,"Sign-in state invalid or expired")
    with LOCK:
        row=PENDING.pop(state,None)
    if not row or row[0]<=time.monotonic():
        raise HTTPException(400,"Sign-in state invalid or expired")
    return row[1:]


@router.get("/providers")
def providers():
    return chat._reply({"providers":[p for p in ("google","facebook") if configuration(p)]})


@router.post("/start")
def start(request:Request,body:Start):
    chat._check_mutation(request)
    cfg=configuration(body.provider)
    if not cfg:
        raise HTTPException(503,"Social login not configured")
    link=None
    if body.link:
        session=chat._auth_session(request)
        if not chat.verified_member(request):
            raise HTTPException(401,"Sign in to your existing account first")
        link=session["token"]
    state,verifier=new_state(body.provider,link)
    params=dict(client_id=cfg["client"],redirect_uri=cfg["redirect"],response_type="code",state=state)
    if body.provider=="google":
        params.update(scope="openid email profile",code_challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("="),code_challenge_method="S256",prompt="select_account")
        endpoint="https://accounts.google.com/o/oauth2/v2/auth"
    else:
        params.update(scope="public_profile,email")
        endpoint="https://www.facebook.com/"+cfg["version"]+"/dialog/oauth"
    response=chat._reply({"url":endpoint+"?"+urlencode(params)})
    response.set_cookie(COOKIE,state,max_age=TTL,path=CALLBACK,httponly=True,secure=True,samesite="lax")
    return response


def page(message, status=200):
    # No third-party assets; authorization code and state never rendered.
    body='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>FluenBee sign-in</title><style>body{font:16px system-ui;background:#f4f6f9;color:#183242;max-width:440px;margin:12vh auto;padding:24px}a{display:inline-block;background:#176e89;color:white;border-radius:8px;padding:12px 20px;text-decoration:none}</style><h1>FluenBee</h1><p>'+html.escape(message)+'</p><a href="/">Continue to FluenBee</a></html>'
    response=HTMLResponse(body,status_code=status,headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"})
    response.delete_cookie(COOKIE,path=CALLBACK,httponly=True,secure=True,samesite="lax")
    return response


@router.get("/callback")
def callback(request:Request):
    try:
        query=request.query_params
        provider,verifier,link=consume(query.get("state",""),request.cookies.get(COOKIE,""))
        code=query.get("code","")
        if query.get("error") or not code or len(code)>4096:
            raise HTTPException(400,"Sign-in cancelled or rejected")
        cfg=configuration(provider)
        if not cfg:
            raise HTTPException(503,"Social login not configured")
        identity=provider_identity(provider,cfg,code,verifier)
        if link:
            identity["link_token"]=link
        result=chat.upstream("POST","web-social-session",body=identity,token=cfg["bridge"],timeout=20)
        if link:
            if not isinstance(result,dict) or result.get("linked") is not True:
                raise HTTPException(502,"Could not link social login")
            return page("Social login linked. Your original FluenBee account and learning history are unchanged.")
        issued=chat._issue_chat_cookie(request,result)
        response=page("Signed in successfully.")
        # Transfer only the newly issued first-party chat session cookie.
        for k,v in issued.raw_headers:
            if k.lower()==b"set-cookie":
                response.raw_headers.append((k,v))
        return chat.clear_admin_cookie(response,request)
    except HTTPException as exc:
        return page("This social account conflicts with an existing account. Sign in to your original FluenBee account and choose Link Google/Facebook." if exc.status_code==409 else "Social sign-in could not be completed. Please return to FluenBee and retry.",exc.status_code)
