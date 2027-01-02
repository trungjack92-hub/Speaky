"""Private learning preferences keyed by the authenticated Web account."""
from contextlib import closing
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    nickname: str = Field(max_length=60)
    bio: str = Field(max_length=280)
    language: str = Field(max_length=60)
    level: Literal["", "A1", "A2", "B1", "B2", "C1", "C2"]
    goal: str = Field(max_length=160)


def router_for(access):
    router = APIRouter()

    def member(request, response):
        response.headers["Cache-Control"] = "private, no-store"
        actor = request.state.actor
        if actor.role != "member":
            raise HTTPException(403, "Member account required")
        return actor

    @router.get("/api/me/profile")
    def read_profile(request: Request, response: Response):
        actor = member(request, response)
        with closing(access.db()) as db:
            row = db.execute("SELECT nickname,bio,language,level,goal FROM member_profiles WHERE owner=?",
                             (actor.owner,)).fetchone()
        return dict(zip(Profile.model_fields, row or ("", "", "", "", "")),
                    accountKey=actor.owner, name=actor.name)

    @router.post("/api/me/profile")
    def save_profile(request: Request, response: Response, profile: Profile):
        actor = member(request, response)
        if request.headers.get("X-Speaky-Account") != actor.owner:
            raise HTTPException(409, "Account changed. Reload before editing.")
        with closing(access.db()) as db, db:
            db.execute("""
                INSERT INTO member_profiles(owner,nickname,bio,language,level,goal)
                VALUES (?,?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET
                nickname=excluded.nickname, bio=excluded.bio, language=excluded.language,
                level=excluded.level, goal=excluded.goal
            """, (actor.owner, profile.nickname, profile.bio, profile.language, profile.level, profile.goal))
        return profile

    return router
