"""Optional internal Render->Railway credit bridge; uses the existing Web ledger."""
import hmac
import os
import re
import time
from contextlib import closing
from typing import Literal
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, StrictInt
from web_access import member_actor

PATH="/api/membership/internal/ios"

class Operation(BaseModel):
    op: Literal["summary","reserve","refund"]
    profile_id: str=Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")
    name: str=Field(min_length=1,max_length=200)
    request_id: str=Field(default="",pattern=r"^([a-f0-9]{32})?$")
    cost: StrictInt=0

def apply(registry, data):
    actor=member_actor(data.profile_id,data.name)
    key="use:ios:"+data.request_id
    if data.op=="refund":
        if not data.request_id:
            raise HTTPException(422,"Invalid reservation")
        registry.refund(actor.owner,key)
        return {"ok":True}
    if not registry.access.active(actor):
        raise HTTPException(403,"Member suspended")
    if data.op=="summary":
        return {k:v for k,v in registry.summary(actor.owner).items() if k in ("credits","premium")}
    if not data.request_id or data.cost not in (0,1,2):
        raise HTTPException(422,"Invalid reservation")
    with closing(registry.db()) as db,db:
        db.execute("BEGIN IMMEDIATE")
        registry.member(db,actor.owner)
        existing=db.execute("SELECT owner,delta FROM premium_ledger WHERE id=?",(key,)).fetchone()
        if existing:
            if existing!=(actor.owner,-data.cost) or db.execute("SELECT 1 FROM premium_ledger WHERE id=?",("refund:"+key,)).fetchone():
                raise HTTPException(409,"Reservation already resolved")
        else:
            if registry.balance(db,actor.owner)<max(1,data.cost):
                raise HTTPException(402,"Premium credits required")
            if data.cost:
                registry.entry(db,key,actor.owner,"live",-data.cost,"AI iOS lesson")
    return {"ok":True}

def router_for(registry):
    router=APIRouter()
    @router.post(PATH)
    def operation(request:Request,body:Operation):
        secret=os.getenv("SPEAKY_IOS_CREDIT_BRIDGE_SECRET","")
        scheme,_,token=request.headers.get("authorization","").partition(" ")
        if os.getenv("SPEAKY_IOS_CREDITS_ENABLED")!="1" or not re.fullmatch(r"[a-f0-9]{64}",secret):
            raise HTTPException(503,"iOS credit bridge disabled")
        if scheme!="Bearer" or not hmac.compare_digest(token.encode(),secret.encode()):
            raise HTTPException(403,"Invalid credit bridge")
        return apply(registry,body)
    return router
