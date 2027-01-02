"""Only approved publications may have a public discussion. Never expose History."""
import os
from contextlib import closing
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from typing import Literal
from chat_room import upstream, admin_bridge_configured, verified_member
from community_feed import _check_json
from public_feed import init

ID = r"^[a-f0-9]{32}$"


class Action(BaseModel):
    action: Literal["post","helpful","delete"]
    id: str = Field(pattern=ID)
    text: str | None = Field(default=None,max_length=2000)
    parent: str | None = Field(default=None,pattern=ID)


def build_router(catalog_db, personal_db, clip_feed=None):
    router=APIRouter(prefix="/api/discussion")

    def resolve(request, key, *, local=False):
        a=request.state.actor
        if local and a.role=="guest":raise HTTPException(401,"Sign in to learn")
        with closing(catalog_db()) as db, db:
            init(db)
            if local:
                row=db.execute("SELECT id FROM public_lessons WHERE owner=? AND source_id=? AND status='approved' AND kind='YouTube'",(a.owner,key)).fetchone()
                if row:return row[0]
            else:
                row=db.execute("SELECT id FROM public_lessons WHERE id=? AND status='approved' AND kind='YouTube'",(key,)).fetchone()
                if row:return row[0]
                if clip_feed and any(item["thread"] == key for item in clip_feed()):
                    return key
                raise HTTPException(404,"Published video not found")
        with closing(personal_db(a.owner)) as db:
            if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_imports'").fetchone():return None
            imported=db.execute("SELECT publication_id FROM community_imports WHERE lesson_id=?",(key,)).fetchone()
        if not imported:return None
        try:return resolve(request,imported[0])
        except HTTPException as exc:
            if exc.status_code==404:return None
            raise

    def dispatch(request, key, payload):
        if not admin_bridge_configured():
            raise HTTPException(503,"Discussion bridge is not configured")
        a=request.state.actor
        profile=None
        if a.role=="member":
            identity=verified_member(request)
            if not identity:raise HTTPException(401,"Sign in again")
            profile=identity["profileId"]
        return upstream("POST","web-lesson-discussion",token=os.environ["SPEAKY_WEB_ADMIN_BRIDGE_SECRET"],
                        body={**payload,"lesson":key,"role":a.role,"profile":profile})

    @router.get("/local/{key}")
    def local_thread(request: Request,key: str):
        import re
        if not re.fullmatch(ID,key):raise HTTPException(404,"Lesson not found")
        return {"publication":resolve(request,key,local=True)}

    @router.get("/thread/{key}")
    def thread(request: Request,key: str):
        return dispatch(request,resolve(request,key),{"action":"list"})

    @router.post("/thread/{key}")
    def mutate(request: Request,key: str,body: Action):
        if request.state.actor.role not in ("member","admin"):raise HTTPException(401,"Sign in to participate")
        _check_json(request)
        return dispatch(request,resolve(request,key),body.model_dump())

    return router
