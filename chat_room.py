"""Bridge the existing Speaky iOS community API to the Web, without copying its database."""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import socket
import time
import threading
from typing import Literal
from urllib.error import HTTPError, URLError
from urllib.request import Request as UpstreamRequest, HTTPRedirectHandler, build_opener

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

router = APIRouter(prefix="/api/chat")
# Fixed, first-party upstream from the iOS 15 ChatAPI source. Never accept a URL from the browser.
UPSTREAM = "https://speaky-backend.onrender.com"
CHAT_COOKIE = "speaky_chat_session"
ADMIN_COOKIE = "speaky_session"
SESSION_TTL = 7 * 86400
MAX_RESPONSE = 4 * 1024 * 1024
SECRET = (os.getenv("SPEAKY_SESSION_SECRET", "").encode() or secrets.token_bytes(32))
SECRET = hmac.new(SECRET, b"speaky-chat-session-v1", hashlib.sha256).digest()
UUID_PATTERN = r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
REACTIONS = ("heart", "thanks", "laugh", "wow", "sad", "clap")
# Only the documented iOS endpoints are reachable through the proxy.
ROUTES = {
    ("POST", "display-name"),
    ("POST", "web-social-session"), ("POST", "register"), ("POST", "login"), ("POST", "logout"), ("POST", "web-admin-session"), ("POST", "web-lesson-discussion"),
    ("GET", "session"), ("GET", "public-messages"), ("GET", "messages?reactions=2"), ("POST", "messages"), ("POST", "helpful"),
    ("POST", "reactions"), ("POST", "reports"), ("POST", "blocks"),
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Do not forward login bodies or bearer credentials to any redirect target.
        return None


def upstream(method, path, *, body=None, token=None, timeout=12):
    if (method, path) not in ROUTES:
        raise RuntimeError("Unsupported chat API operation")
    headers = {"Accept": "application/json", "Cache-Control": "no-cache"}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    if token:
        headers["Authorization"] = "Bearer " + token
    request = UpstreamRequest(UPSTREAM + "/" + path, data=data, headers=headers, method=method)
    try:
        with build_opener(NoRedirect()).open(request, timeout=timeout) as response:
            raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                raise HTTPException(502, "Chat response is too large.")
            return json.loads(raw) if raw.strip() else None
    except HTTPError as exc:
        # Avoid echoing arbitrary upstream text or secrets to the browser.
        code = exc.code
        exc.close()
        messages = {
            400: "The chat server rejected the request. Check the details and try again.",
            401: "Chat credentials are invalid or your session expired.",
            403: "This chat action is not allowed.",
            404: "The requested chat item was not found.",
            409: "This chat request conflicts with an existing account or action.",
            422: "The chat server could not validate the request.",
            429: "Too many chat requests. Please wait and try again.",
        }
        if code in messages:
            raise HTTPException(code, messages[code]) from None
        raise HTTPException(502, "The community server is temporarily unavailable.") from None
    except (URLError, TimeoutError, socket.timeout, ValueError, UnicodeError, OSError):
        raise HTTPException(503, "Could not connect to the community server. Try again shortly.") from None


def _secure(request):
    return bool(os.getenv("RAILWAY_ENVIRONMENT_ID") or os.getenv("RAILWAY_PROJECT_ID")
                or os.getenv("RAILWAY_VOLUME_MOUNT_PATH") or request.url.scheme == "https")


def _encode(token, name, admin_binding=None):
    claims={"token": token, "name": name, "exp": int(time.time()) + SESSION_TTL}
    if admin_binding:claims["admin_binding"]=admin_binding
    raw = json.dumps(claims,
                     ensure_ascii=False, separators=(",", ":")).encode()
    body = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    signature = hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()
    return body + "." + signature


def _session(request):
    cookie = request.cookies.get(CHAT_COOKIE, "")
    if not cookie or len(cookie) > 3900:
        return None
    try:
        body, signature = cookie.split(".", 1)
        if not hmac.compare_digest(signature, hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()):
            return None
        session = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if session["exp"] <= time.time() or not _valid_token(session["token"]) or not _valid_name(session["name"]):
            return None
        return session
    except (ValueError, KeyError, TypeError, UnicodeError):
        return None



def bound_admin_chat(request):
    """A signed chat token created by the admin bridge for this exact admin session."""
    session=_session(request)
    admin_cookie=request.cookies.get(ADMIN_COOKIE,"")
    binding=session.get("admin_binding") if session else None
    return bool(admin_cookie and isinstance(binding,str) and
                hmac.compare_digest(binding,hashlib.sha256(admin_cookie.encode()).hexdigest()))

def conflicting_chat_session(request):
    # Legacy/malformed/normal chat cookies must never inherit a separate admin role.
    return bool(request.cookies.get(CHAT_COOKIE)) and not bound_admin_chat(request)

def clear_admin_cookie(response,request):
    response.delete_cookie(ADMIN_COOKIE,path="/",httponly=True,secure=_secure(request),samesite="strict")
    return response

# Stable identity is available only from the Render service with the bearer token.
# A short server-side cache avoids introspecting on every lesson API request.
_identity_cache = {}
_identity_lock = threading.Lock()

def verified_member(request):
    s = _session(request)
    if not s:
        return None
    key = hashlib.sha256(s["token"].encode()).hexdigest()
    now = time.time()
    with _identity_lock:
        cached = _identity_cache.get(key)
        if cached and cached[0] > now:
            return cached[1]
    try:
        value = upstream("GET", "session", token=s["token"])
    except HTTPException as exc:
        if exc.status_code in (401,403):
            return None
        raise
    if (not isinstance(value, dict) or not isinstance(value.get("profileId"), str)
            or not _valid_name(value.get("name")) or type(value.get("expiresAt")) is not int
            or value["expiresAt"] <= now):
        raise HTTPException(502, "Invalid community identity response")
    with _identity_lock:
        for old in list(_identity_cache):
            if _identity_cache[old][0] <= now:
                _identity_cache.pop(old, None)
        if len(_identity_cache) < 2048:
            _identity_cache[key] = (min(now+30, value["expiresAt"]), value)
    return value

def forget_member(session):
    if session:
        key = hashlib.sha256(session["token"].encode()).hexdigest()
        with _identity_lock:
            _identity_cache.pop(key, None)

def _valid_token(value):
    return isinstance(value, str) and 0 < len(value) <= 2048 and value.isascii() and not any(c.isspace() or ord(c) < 33 or ord(c) > 126 for c in value)


def _valid_name(value):
    return isinstance(value, str) and 0 < len(value) <= 200 and bool(value.strip())


def _reply(data, status=200):
    return JSONResponse(data, status_code=status, headers={"Cache-Control": "no-store"})


def clear_chat_cookie(response, request):
    response.delete_cookie(CHAT_COOKIE, path="/", httponly=True, secure=_secure(request), samesite="strict")
    return response


def end_web_chat_session(request, response):
    """Outer Web logout clears the chat cookie; attempt server logout without blocking on an outage."""
    session = _session(request)
    forget_member(session)
    if session:
        try:
            upstream("POST", "logout", body={}, token=session["token"], timeout=3)
        except HTTPException:
            pass
    return clear_chat_cookie(response, request)


def _check_mutation(request):
    # Same-origin protection independently of the existing outer Web login middleware.
    origin = request.headers.get("origin")
    host = request.headers.get("host", "")
    if request.headers.get("sec-fetch-site") in ("cross-site", "same-site") or (origin and origin not in ("https://" + host, "http://" + host)):
        raise HTTPException(403, "Invalid origin")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "JSON is required")


def _auth_session(request):
    s = _session(request)
    if not s:
        raise HTTPException(401, "Sign in to your community account.")
    return s


def _authorized(request, method, path, body=None):
    s = _auth_session(request)
    try:
        return upstream(method, path, body=body, token=s["token"])
    except HTTPException as exc:
        if exc.status_code == 401:
            forget_member(s)
            return clear_chat_cookie(_reply({"detail": exc.detail}, 401), request)
        raise


class Login(BaseModel):
    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def trim_email(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Email is required")
        return value


class Register(Login):
    name: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value):
        if not value.strip():
            raise ValueError("Name is required")
        return value.strip()


class MessageID(BaseModel):
    id: str = Field(pattern=UUID_PATTERN)


class NewMessage(MessageID):
    text: str = Field(min_length=1, max_length=2000)
    replyTo: str | None = Field(default=None, max_length=200)

    @field_validator("text")
    @classmethod
    def valid_text(cls, value):
        value = value.strip()
        if not value or len(value.encode("utf-16-le")) // 2 > 2000:
            raise ValueError("Write 1–2000 characters")
        return value


class Reaction(MessageID):
    reaction: Literal["", "heart", "thanks", "laugh", "wow", "sad", "clap"]


@router.get("/session")
def chat_session(request: Request):
    s = _session(request)
    actor = getattr(request.state, "actor", None)
    name = actor.name if actor and actor.role == "member" else s["name"] if s else None
    return _reply({"authenticated": bool(s), "name": name})


class DisplayName(BaseModel):
    name: str = Field(min_length=2, max_length=30)


@router.post("/display-name")
def change_display_name(request: Request, body: DisplayName):
    actor = request.state.actor
    session = _session(request)
    if actor.role != "member" or not session:
        raise HTTPException(403, "Member sign-in required")
    if request.headers.get("X-Speaky-Account") != actor.owner:
        raise HTTPException(409, "Account changed. Reload before editing.")
    token = session["token"]
    try:
        result = upstream("POST", "display-name", body={"name":body.name}, token=token)
    except HTTPException as exc:
        if exc.status_code == 409:
            raise HTTPException(409, "Tên đã được dùng. Choose a different name.") from None
        if exc.status_code == 400:
            raise HTTPException(400, "Use 2–30 letters, numbers, spaces or - _ . '") from None
        raise
    if not isinstance(result, dict) or not _valid_name(result.get("name")):
        raise HTTPException(502, "Unexpected display name response")
    with _identity_lock:
        _identity_cache.pop(hashlib.sha256(token.encode()).hexdigest(), None)
    return _reply({"name":result["name"]})


@router.post("/register")
def chat_register(request: Request, body: Register):
    _check_mutation(request)
    upstream("POST", "register", body=body.model_dump())
    return clear_admin_cookie(end_web_chat_session(request,_reply({"ok": True})),request)


@router.post("/login")
def chat_login(request: Request, body: Login):
    _check_mutation(request)
    data = upstream("POST", "login", body=body.model_dump())
    forget_member(_session(request))
    return clear_admin_cookie(_issue_chat_cookie(request, data),request)


def admin_bridge_configured():
    return bool(re.fullmatch(r"[0-9a-f]{64}",os.getenv("SPEAKY_WEB_ADMIN_BRIDGE_SECRET","")))


def connect_web_admin(request: Request):
    # Caller (main.py) MUST authenticate the signed outer admin cookie first.
    _check_mutation(request)
    if not admin_bridge_configured():
        raise HTTPException(503,"Admin chat mapping is not configured. Sign in with your existing community email.")
    try:
        data=upstream("POST","web-admin-session",body={},token=os.environ["SPEAKY_WEB_ADMIN_BRIDGE_SECRET"],timeout=10)
    except HTTPException as exc:
        # Never relay the secret or let the browser choose the target account.
        raise HTTPException(503,"Admin chat connection unavailable. Check the bridge configuration or use your community email.") from exc
    admin_cookie=request.cookies.get(ADMIN_COOKIE,"")
    if not admin_cookie:raise HTTPException(403,"Administrator sign-in required.")
    return _issue_chat_cookie(request,data,hashlib.sha256(admin_cookie.encode()).hexdigest())


def _issue_chat_cookie(request, data, admin_binding=None):
    if not isinstance(data, dict) or not _valid_token(data.get("token")) or not _valid_name(data.get("name")):
        raise HTTPException(502, "Unexpected community login response.")
    cookie = _encode(data["token"], data["name"],admin_binding)
    if len(cookie) > 3800:
        raise HTTPException(502, "Community session is too large.")
    response = _reply({"authenticated": True, "name": data["name"]})
    response.set_cookie(CHAT_COOKIE, cookie, max_age=SESSION_TTL, path="/",
                        httponly=True, secure=_secure(request), samesite="strict")
    return response


@router.post("/logout")
def chat_logout(request: Request):
    _check_mutation(request)
    def finish(response):
        response=clear_chat_cookie(response,request)
        return response if bound_admin_chat(request) else clear_admin_cookie(response,request)
    s = _session(request)
    forget_member(s)
    if not s:
        return finish(_reply({"ok": True}))
    try:
        upstream("POST", "logout", body={}, token=s["token"], timeout=5)
    except HTTPException as exc:
        if exc.status_code != 401:
            return finish(_reply({"ok": True, "remoteLogout": False}))
    return finish(_reply({"ok": True}))


@router.get("/messages")
def chat_messages(request: Request):
    data = _authorized(request, "GET", "messages?reactions=2")
    if isinstance(data, JSONResponse):
        return data
    return _reply(_safe_messages(data))


def _safe_messages(data, *, public=False):
    if not isinstance(data, list):
        raise HTTPException(502, "Unexpected community message response.")
    # Return only fields the iOS client actually receives; never return credentials/private account data.
    messages = []
    seen = set()
    for m in data:
        if not isinstance(m, dict) or not isinstance(m.get("id"), str) or not re.fullmatch(UUID_PATTERN, m["id"]) or not _valid_name(m.get("name")) or not isinstance(m.get("text"), str) or len(m["text"]) > 2000 or type(m.get("points")) is not int or m["points"] < 0:
            continue
        if m["id"].lower() in seen:
            continue
        seen.add(m["id"].lower())
        counts = m.get("reactionCounts")
        messages.append({
            "id": m["id"], "name": m["name"], "points": m["points"], "text": m["text"],
            "isAI": m.get("isAI") is True, "isAdmin": m.get("isAdmin") is True, "replyToAdmin": m.get("replyToAdmin") is True,
            "replyTo": m.get("replyTo") if _valid_name(m.get("replyTo")) else None,
            "markedHelpful": None if public or m.get("isAI") is True else m.get("markedHelpful") if type(m.get("markedHelpful")) is bool else None,
            "myReaction": None if public else m.get("myReaction") if m.get("myReaction") in REACTIONS else None,
            "reactionCounts": {k: counts[k] for k in REACTIONS if type(counts.get(k)) is int and counts[k] > 0} if isinstance(counts, dict) else None,
        })
    if data and not messages:
        raise HTTPException(502, "Unexpected community message fields.")
    return messages


# Share only the upstream's dedicated public feed; never borrow a member's token
# or fall back to their authenticated archive. Short shared cache limits polling.
_public_lock = threading.Lock()
_public_cache = (0.0, None)


@router.get("/public-messages")
def public_chat_messages():
    global _public_cache
    with _public_lock:
        expiry, messages = _public_cache
        if messages is None or time.monotonic() >= expiry:
            messages = _safe_messages(upstream("GET", "public-messages"), public=True)
            _public_cache = (time.monotonic() + 4, messages)
        return _reply(messages)


def _write(request, path, body):
    _check_mutation(request)
    result = _authorized(request, "POST", path, body.model_dump(exclude_none=True))
    if isinstance(result, JSONResponse):
        return result
    return _reply({"ok": True})


@router.post("/messages")
def chat_send(request: Request, body: NewMessage):
    return _write(request, "messages", body)


@router.post("/helpful")
def chat_helpful(request: Request, body: MessageID):
    return _write(request, "helpful", body)


@router.post("/reactions")
def chat_react(request: Request, body: Reaction):
    return _write(request, "reactions", body)


@router.post("/reports")
def chat_report(request: Request, body: MessageID):
    return _write(request, "reports", body)


@router.post("/blocks")
def chat_block(request: Request, body: MessageID):
    return _write(request, "blocks", body)
