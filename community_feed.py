"""Private Web pilot: explicitly publish saved lessons without exposing private History.

The existing Web gate is a single trusted-owner login, not a multi-user identity
system. These routes must remain behind that gate. Community CP and Render API
are deliberately independent. No public access or member author impersonation.
"""
import json
import math
import re
import time
from contextlib import closing
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from lesson_topics import clean_topics, suggested_topics

LESSON_ID = r"^[0-9a-f]{32}$"
KINDS = ("YouTube", "say", "reaction")
Topic = Literal["General", "Food & Drink", "Travel", "News", "Sports", "Music", "Technology", "Workplace", "Australian English", "Daily Life", "Entertainment", "Business", "Science"]
AUTHOR = "Speaky Admin"


class PublishLesson(BaseModel):
    id: str = Field(pattern=LESSON_ID)
    topic: Topic = "General"
    topics: list[Topic] | None = Field(default=None, min_length=1, max_length=3)


def _init(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS community_publications (
        lesson_id TEXT PRIMARY KEY, topic TEXT NOT NULL,
        published REAL NOT NULL, opens INTEGER NOT NULL DEFAULT 0
    )""")


def _check_json(request):
    host = request.headers.get("host", "")
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") in ("cross-site", "same-site") or (
        origin and origin not in ("https://" + host, "http://" + host)
    ):
        raise HTTPException(403, "Invalid origin")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "JSON is required")


def _metadata(row):
    key, kind, title, raw, topic, published, opens = row
    try:
        data = json.loads(raw)
    except (TypeError, ValueError):
        data = {}
    data = data if isinstance(data, dict) else {}
    vid = data.get("youtube_id") if kind == "YouTube" else None
    if not isinstance(vid, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{11}", vid):
        vid = None
    start, end = data.get("clip_start"), data.get("clip_end")
    duration = None
    if kind == "YouTube" and all(type(x) in (int, float) and math.isfinite(x) for x in (start, end)) and 0 < end - start <= 300:
        duration = round(end-start)
    # Private-pilot rows may encode multiple selected topics in the existing TEXT field.
    stored=[]
    if isinstance(topic,str) and topic.startswith("["):
        try: stored=clean_topics(json.loads(topic))
        except (TypeError,ValueError): pass
        topic=stored[0] if stored else "General"
    return {"id": key, "kind": kind, "title": (title or "Untitled")[:300],
            "author": AUTHOR, "topic": topic, "topics": stored or clean_topics(data.get("community_topics")) or suggested_topics(title,data,topic), "published": published, "opens": opens,
            "youtube_id": vid, "duration": duration}


def build_router(database, access_allowed):
    router = APIRouter(prefix="/api/community")
    def require(request):
        if not access_allowed(request):
            raise HTTPException(401, "Private Web owner sign-in required")

    @router.get("/feed")
    def feed(request: Request):
        require(request)
        with closing(database()) as conn, conn:
            _init(conn)
            rows = conn.execute("""SELECT l.id,l.kind,l.title,l.data,p.topic,p.published,p.opens
                FROM community_publications p JOIN lessons l ON l.id=p.lesson_id
                WHERE l.kind IN ('YouTube','say','reaction')
                ORDER BY p.published DESC LIMIT 500""").fetchall()
        return {"items": [_metadata(row) for row in rows], "limit": 500}

    @router.post("/publish")
    def publish(request: Request, body: PublishLesson):
        require(request)
        _check_json(request)
        with closing(database()) as conn, conn:
            _init(conn)
            row = conn.execute("SELECT kind,title,data FROM lessons WHERE id=?", (body.id,)).fetchone()
            if not row or row[0] not in KINDS:
                raise HTTPException(404, "An eligible saved lesson was not found")
            try: data=json.loads(row[2])
            except (TypeError,ValueError): data={}
            selected=clean_topics(body.topics) or suggested_topics(row[1],data,body.topic)
            encoded=selected[0] if len(selected)==1 else json.dumps(selected)
            conn.execute("""INSERT INTO community_publications (lesson_id,topic,published)
                VALUES (?,?,?) ON CONFLICT(lesson_id) DO UPDATE SET topic=excluded.topic""",
                         (body.id, encoded, time.time()))
        return {"ok": True}

    @router.post("/unpublish")
    def unpublish(request: Request, body: PublishLesson):
        require(request)
        _check_json(request)
        with closing(database()) as conn, conn:
            _init(conn)
            conn.execute("DELETE FROM community_publications WHERE lesson_id=?", (body.id,))
        return {"ok": True}

    @router.post("/open")
    def open_lesson(request: Request, body: PublishLesson):
        require(request)
        _check_json(request)
        with closing(database()) as conn, conn:
            _init(conn)
            row = conn.execute("""SELECT l.kind,l.title,l.data
                FROM community_publications p JOIN lessons l ON l.id=p.lesson_id
                WHERE l.id=? AND l.kind IN ('YouTube','say','reaction')""", (body.id,)).fetchone()
            if not row:
                raise HTTPException(404, "This lesson is no longer published")
            data = json.loads(row[2])
            if not isinstance(data, dict):
                raise HTTPException(422, "Invalid saved lesson")
            conn.execute("UPDATE community_publications SET opens=opens+1 WHERE lesson_id=?", (body.id,))
        return {"kind": row[0], "title": row[1], "data": {**data, "history_id": body.id}}

    return router
