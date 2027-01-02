"""Web roles, request-local database scope and conservative public-pilot quotas."""
import hashlib
import os
import re
import sqlite3
import threading
import time
from collections import deque
from contextlib import closing
from contextvars import ContextVar
from dataclasses import dataclass
from pathlib import Path

from fastapi import HTTPException


@dataclass(frozen=True)
class Actor:
    role: str
    owner: str = ""
    name: str = ""


GUEST = Actor("guest")
ADMIN = Actor("admin", "admin", "jackn")
actor_context = ContextVar("speaky_actor", default=ADMIN)


def member_actor(profile_id, name):
    # Never make filesystem paths from account emails, display names or user input.
    if not isinstance(profile_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", profile_id):
        raise HTTPException(502, "Invalid community profile")
    if not isinstance(name, str) or not 0 < len(name) <= 200:
        raise HTTPException(502, "Invalid community name")
    return Actor("member", hashlib.sha256(("speaky-profile-v1:" + profile_id).encode()).hexdigest(), name)


def database_path(base, owner):
    base = Path(base)
    if owner == "admin":
        return base / "vocabulary.db"
    if not re.fullmatch(r"[0-9a-f]{64}", owner):
        raise HTTPException(403, "A personal account is required")
    folder = base / "members" / owner
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "vocabulary.db"


class AccessRegistry:
    def __init__(self, base):
        self.path = Path(base) / "web_access.db"

    def db(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.path, timeout=15)
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS members (
                owner TEXT PRIMARY KEY, name TEXT NOT NULL,
                first_seen INTEGER NOT NULL, suspended INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS member_profiles (
                owner TEXT PRIMARY KEY, nickname TEXT NOT NULL, bio TEXT NOT NULL,
                language TEXT NOT NULL, level TEXT NOT NULL, goal TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS quotas (
                day INTEGER NOT NULL, owner TEXT NOT NULL, kind TEXT NOT NULL, count INTEGER NOT NULL,
                PRIMARY KEY(day, owner, kind)
            );
        """)
        return conn

    def display_name(self, actor):
        if actor.role != "member":
            return actor.name
        with closing(self.db()) as db:
            row = db.execute("SELECT nickname FROM member_profiles WHERE owner=?",
                             (actor.owner,)).fetchone()
        return (row and row[0].strip()) or actor.name

    def active(self, actor):
        if actor.role != "member":
            return actor.role == "admin"
        with closing(self.db()) as conn, conn:
            conn.execute("INSERT OR IGNORE INTO members(owner,name,first_seen) VALUES (?,?,?)",
                         (actor.owner, actor.name, int(time.time())))
            row = conn.execute("SELECT suspended,name FROM members WHERE owner=?", (actor.owner,)).fetchone()
            if row and row[1] != actor.name:
                conn.execute("UPDATE members SET name=? WHERE owner=?", (actor.name, actor.owner))
        return bool(row and not row[0])

    def reserve(self, actor, kind):
        if actor.role == "admin":
            return True
        if actor.role != "member":
            return False
        day = int(time.time()) // 86400
        def limit(name, default):
            try:
                return max(1, min(100000, int(os.getenv(name, str(default)))))
            except ValueError:
                return default
        per_user, total_limit = ((limit("SPEAKY_MEMBER_AI_DAILY", 10), limit("SPEAKY_GLOBAL_AI_DAILY", 50))
                                 if kind == "ai" else (limit("SPEAKY_MEMBER_TIMELINE_DAILY", 20), limit("SPEAKY_GLOBAL_TIMELINE_DAILY", 200)))
        with closing(self.db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute("DELETE FROM quotas WHERE day<?", (day - 7,))
            total, personal = conn.execute(
                """SELECT COALESCE(SUM(count),0),
                   COALESCE(SUM(CASE WHEN owner=? THEN count ELSE 0 END),0)
                   FROM quotas WHERE day=? AND kind=?""", (actor.owner, day, kind)).fetchone()
            if personal >= per_user or total >= total_limit:
                return False
            conn.execute("""INSERT INTO quotas VALUES(?,?,?,1)
                ON CONFLICT(day,owner,kind) DO UPDATE SET count=count+1""", (day, actor.owner, kind))
        return True

    def list_members(self):
        day = int(time.time()) // 86400
        with closing(self.db()) as conn, conn:
            rows = conn.execute("""SELECT m.owner,m.name,m.first_seen,m.suspended,
                COALESCE(q.count,0) FROM members m LEFT JOIN quotas q
                ON q.owner=m.owner AND q.day=? AND q.kind='ai' ORDER BY m.first_seen DESC LIMIT 500""", (day,)).fetchall()
        return [{"id": x[0], "name": x[1], "first_seen": x[2], "suspended": bool(x[3]), "ai_today": x[4]} for x in rows]

    def suspend(self, owner, suspended):
        if not re.fullmatch(r"[0-9a-f]{64}", owner):
            raise HTTPException(422, "Invalid member")
        with closing(self.db()) as conn, conn:
            res = conn.execute("UPDATE members SET suspended=? WHERE owner=?", (int(suspended), owner))
            if res.rowcount != 1:
                raise HTTPException(404, "Member not found")


class RateLimit:
    def __init__(self):
        self.lock = threading.Lock()
        self.attempts = {}

    def allow(self, key, *, limit, window):
        now = time.monotonic()
        with self.lock:
            for old in list(self.attempts):
                if not self.attempts[old] or self.attempts[old][-1] < now-600:
                    del self.attempts[old]
            if len(self.attempts) >= 4096 and key not in self.attempts:
                return False
            queue = self.attempts.setdefault(key, deque())
            while queue and queue[0] < now-window:
                queue.popleft()
            if len(queue) >= limit:
                return False
            queue.append(now)
        return True


AI_ROUTES = {"/api/analyse", "/api/everyday", "/api/sketch-art", "/api/sketch-refine",
             "/api/grammar/generate", "/api/conversation", "/api/youtube",
             "/api/explain-selection", "/api/ask-ai"}
AI_HISTORY = re.compile(r"^/api/history/[^/]+/(youtube-context|youtube-mindmap|youtube-vocabulary|youtube-vocabulary-thinking|youtube-answer-coach|youtube-expression-coach|answer-infographic|listening-explain)$")


def quota_kind(path):
    if path == "/api/youtube/timeline":
        return "timeline"
    return "ai" if path in AI_ROUTES or AI_HISTORY.fullmatch(path) else None
