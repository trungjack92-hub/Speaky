"""Public metadata, explicit publication snapshots, per-member lesson imports."""
import json
import os
import hmac
import time
import uuid
from contextlib import closing
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from community_feed import PublishLesson, KINDS, _check_json, _metadata
from lesson_topics import clean_topics, suggested_topics
import copyright_checker_v1 as copyright
import copyright_checker_v2 as copyright_v2
import copyright_checker_v21 as copyright_v21
import copyright_auto_review_v22 as copyright_auto


def init(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS public_lessons (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, author TEXT NOT NULL, source_id TEXT NOT NULL,
        kind TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, audio BLOB,
        topic TEXT NOT NULL, published REAL NOT NULL, opens INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL, revision TEXT NOT NULL
    )""")
    conn.execute("CREATE TABLE IF NOT EXISTS public_feed_migrations (name TEXT PRIMARY KEY)")
    if not conn.execute("SELECT 1 FROM public_feed_migrations WHERE name='private-v1'").fetchone():
        if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_publications'").fetchone():
            # Migrate only previously explicitly published lessons, not all History.
            conn.execute("""INSERT OR IGNORE INTO public_lessons
                (id,owner,author,source_id,kind,title,data,audio,topic,published,opens,status,revision)
                SELECT p.lesson_id,'admin','Speaky Admin',l.id,l.kind,COALESCE(l.title,'Untitled'),l.data,l.audio,
                p.topic,p.published,p.opens,'pending',lower(hex(randomblob(16)))
                FROM community_publications p JOIN lessons l ON l.id=p.lesson_id
                WHERE l.kind IN ('YouTube','say','reaction')""")
        conn.execute("INSERT OR IGNORE INTO public_feed_migrations VALUES('private-v1')")


def build_public_router(catalog_db, personal_db, grounded_vocabulary, video_version_info=None, auto_review=None):
    router = APIRouter(prefix="/api/community")

    def actor(request, *, member=False, admin=False):
        a = request.state.actor
        if admin and a.role != "admin":
            raise HTTPException(403, "Administrator only")
        if member and a.role not in ("member","admin"):
            raise HTTPException(401, "Sign in to learn")
        return a

    @router.get("/feed")
    def feed(request: Request):
        a = actor(request)
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            rows = conn.execute("""SELECT id,kind,title,data,topic,published,opens,author,owner,status
                FROM public_lessons WHERE status='approved' OR owner=? OR ?='admin'
                ORDER BY published DESC LIMIT 500""",(a.owner,a.role)).fetchall()
        items=[]
        with closing(catalog_db()) as conn,conn:
            for row in rows:
                item=_metadata(row[:7])
                try:
                    source_data=json.loads(row[3]);mode,_=copyright.policy(conn,row[1],source_data)
                    item['vocabulary_preview']=bool(copyright_auto.public_cards(conn,row[0],source_data,mode))
                    item['reviewed_material']=item['vocabulary_preview'] or (mode=='embed_only' and bool(copyright_auto.public_sections(conn,row[0],source_data)))
                except (ValueError,TypeError):mode='unavailable'
                item.update(author=row[7],status=row[9],can_manage=a.role=="admin" or row[8]==a.owner,
                            can_approve=a.role=="admin" and row[9]=="pending",preview_only=mode not in ('full','not_applicable'))
                if mode=='unavailable' and a.role!='admin':item['youtube_id']=None
                items.append(item)
        return {"items":items,"limit":500}

    @router.get("/companion-topics")
    def companion_topics(request: Request):
        # Server-to-server only. Never read a user's private History or expose full captions.
        secret = os.getenv("SPEAKY_WEB_ADMIN_BRIDGE_SECRET", "").strip()
        supplied = request.headers.get("x-speaky-companion-secret", "")
        if len(secret) < 32 or not hmac.compare_digest(secret.encode(), supplied.encode()):
            raise HTTPException(403, "Companion bridge unavailable")
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            rows = conn.execute("""SELECT id,title,data FROM public_lessons
                WHERE status='approved' AND kind='YouTube'
                ORDER BY published DESC, id DESC LIMIT 10""").fetchall()
        items = []
        for key, title, raw in rows:
            try:
                data = json.loads(raw)
                if not isinstance(data, dict): continue
                with closing(catalog_db()) as conn,conn:
                    mode,_=copyright.policy(conn,'YouTube',data)
                if mode not in ('full','not_applicable'):continue
                analysis = data.get("analysis")
                segments = data.get("segments")
                if not isinstance(analysis, dict) or not isinstance(segments, list): continue
                entries = grounded_vocabulary(analysis.get("vocabulary"), segments)
                vocab = []
                for entry in entries:
                    phrase = entry["phrase"].strip()
                    if not 1 <= len(phrase) <= 70 or len(phrase.split()) > 6: continue
                    meaning = entry.get("meaning")
                    category = entry.get("category")
                    vocab.append({"phrase": phrase,
                                  "meaning": meaning[:180] if isinstance(meaning, str) else "",
                                  "category": category[:40] if isinstance(category, str) else ""})
                    if len(vocab) == 12: break
                if vocab:
                    items.append({"id": key, "title": str(title)[:180], "vocabulary": vocab})
                if len(items) == 3: break
            except (ValueError, TypeError, KeyError):
                continue
        return JSONResponse({"items": items}, headers={"Cache-Control": "no-store"})

    @router.post("/publish")
    def publish(request: Request, body: PublishLesson):
        a=actor(request,member=True);_check_json(request)
        with closing(personal_db(a.owner)) as conn:
            source=conn.execute("SELECT kind,title,data,audio FROM lessons WHERE id=?", (body.id,)).fetchone()
        if not source or source[0] not in KINDS:
            raise HTTPException(404,"An eligible personal lesson was not found")
        try:
            data=json.loads(source[2])
            if not isinstance(data,dict): raise ValueError
            for key in ("usage","estimated_openai_usd"):
                data.pop(key,None)
            topics=clean_topics(body.topics) or suggested_topics(source[1],data,body.topic)
            data["community_topics"]=topics
            raw=json.dumps(data,ensure_ascii=False)
        except (ValueError,TypeError):
            raise HTTPException(422,"Invalid saved lesson") from None
        # A previously imported copy cannot be republished to bypass a restriction.
        if a.role!='admin' and not copyright.imported_allowed(catalog_db,personal_db,a.owner,body.id,refresh=True):
            raise HTTPException(403,'Publication permission required.')
        copyright.refresh_for(catalog_db,source[0],data,force=a.role=='admin')
        published_audio=None if copyright.source(source[0],data)[0] else source[3]
        with closing(catalog_db()) as conn,conn:
            mode,_=copyright.policy(conn,source[0],data)
        if len(raw.encode())>8*1024*1024 or (published_audio and len(published_audio)>25*1024*1024):
            raise HTTPException(413,"Lesson is too large to publish in this release")
        status="approved" if a.role=="admin" else "pending"
        rev=uuid.uuid4().hex
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            existing=conn.execute("SELECT owner FROM public_lessons WHERE id=?",(body.id,)).fetchone()
            if existing and existing[0]!=a.owner:
                raise HTTPException(409,"Publication ID is already in use")
            conn.execute("""INSERT INTO public_lessons
                (id,owner,author,source_id,kind,title,data,audio,topic,published,status,revision)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET author=excluded.author,kind=excluded.kind,title=excluded.title,
                data=excluded.data,audio=excluded.audio,topic=excluded.topic,status=excluded.status,
                revision=excluded.revision""",
                (body.id,a.owner,"Speaky Admin" if a.role=="admin" else a.name,body.id,source[0],
                 source[1] or "Untitled",raw,published_audio,topics[0],time.time(),status,rev))
        review_state='not_applicable'
        if auto_review and status=='approved' and mode=='embed_only':
            try:auto_review(body.id);review_state='complete'
            except Exception:review_state='pending'
        return {"ok":True,"status":status,"preview_only":mode not in ("full","not_applicable"),"auto_review":review_state}

    @router.post("/topics")
    def update_topics(request: Request, body: PublishLesson):
        a=actor(request,member=True);_check_json(request)
        topics=clean_topics(body.topics)
        if not topics: raise HTTPException(422,"Select one to three topics")
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            row=conn.execute("SELECT data FROM public_lessons WHERE id=? AND (owner=? OR ?='admin')",(body.id,a.owner,a.role)).fetchone()
            if not row: raise HTTPException(404,"Publication not found")
            data=json.loads(row[0])
            data["community_topics"]=topics
            conn.execute("UPDATE public_lessons SET data=?,topic=? WHERE id=?",
                         (json.dumps(data,ensure_ascii=False),topics[0],body.id))
        return {"ok":True,"topics":topics}

    @router.post("/approve")
    def approve(request: Request, body: PublishLesson):
        actor(request,admin=True);_check_json(request)
        with closing(catalog_db()) as conn,conn:
            init(conn)
            row=conn.execute("SELECT kind,data FROM public_lessons WHERE id=? AND status='pending'",(body.id,)).fetchone()
        if not row:raise HTTPException(404,"Pending lesson not found")
        copyright.refresh_for(catalog_db,row[0],json.loads(row[1]),force=True)
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            res=conn.execute("UPDATE public_lessons SET status='approved' WHERE id=? AND status='pending'",(body.id,))
            if res.rowcount!=1:raise HTTPException(404,"Pending lesson not found")
        if auto_review and row[0]=='YouTube':
            try:auto_review(body.id)
            except Exception:pass
        return {"ok":True}

    @router.post("/unpublish")
    def unpublish(request: Request, body: PublishLesson):
        a=actor(request,member=True);_check_json(request)
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            res=conn.execute("DELETE FROM public_lessons WHERE id=? AND (owner=? OR ?='admin')",(body.id,a.owner,a.role))
            if res.rowcount!=1:raise HTTPException(404,"Publication not found")
        return {"ok":True}

    @router.post("/open")
    def open_lesson(request: Request, body: PublishLesson):
        a=actor(request,member=True);_check_json(request)
        with closing(catalog_db()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE");init(conn)
            row=conn.execute("""SELECT owner,source_id,kind,title,data,audio,revision FROM public_lessons
                WHERE id=? AND (status='approved' OR owner=? OR ?='admin')""",(body.id,a.owner,a.role)).fetchone()
        if not row:raise HTTPException(404,"Published lesson not found")
        owner,source,kind,title,raw,audio,revision=row
        data=json.loads(raw)
        if not isinstance(data,dict):raise HTTPException(422,"Invalid published lesson")
        copyright.refresh_for(catalog_db,kind,data)
        with closing(catalog_db()) as conn,conn:
            mode,rights=copyright.policy(conn,kind,data)
        if a.role!='admin' and mode not in ('full','not_applicable'):
            with closing(catalog_db()) as conn,conn:
                return copyright_v21.project(conn,body.id,kind,title,data,mode,rights)
        for key in ('usage','estimated_openai_usd'):
            data.pop(key,None)
        if copyright.source(kind,data)[0]:audio=None
        attribution=copyright.public_attribution(rights)
        if attribution:data['public_attribution']=attribution
        with closing(personal_db(a.owner)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            own=db.execute("SELECT id FROM lessons WHERE id=?",(source,)).fetchone() if owner==a.owner else None
            if own:key=source
            else:
                db.execute("""CREATE TABLE IF NOT EXISTS community_imports (
                    publication_id TEXT, revision TEXT, lesson_id TEXT,
                    PRIMARY KEY(publication_id,revision))""")
                old=db.execute("""SELECT i.lesson_id FROM community_imports i JOIN lessons l ON l.id=i.lesson_id
                    WHERE i.publication_id=? AND i.revision=?""",(body.id,revision)).fetchone()
                if old:key=old[0]
                else:
                    key=uuid.uuid4().hex
                    clean={**data,"history_id":key}
                    db.execute("INSERT INTO lessons VALUES (?,?,?,?,?,?)",(key,kind,title,time.time(),json.dumps(clean,ensure_ascii=False),audio))
                    db.execute("INSERT OR REPLACE INTO community_imports VALUES(?,?,?)",(body.id,revision,key))
        with closing(catalog_db()) as conn, conn:
            conn.execute("UPDATE public_lessons SET opens=opens+1 WHERE id=? AND revision=?",(body.id,revision))
        if kind=="YouTube" and video_version_info:
            from lesson_versions import summary
            data["lesson_version"]=summary(video_version_info(key,data))
        return {"kind":kind,"title":title,"data":{**(copyright_v2.member_view(data,a.role) if kind=="YouTube" else data),"history_id":key}}

    return router
