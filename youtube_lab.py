import hashlib
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

router = APIRouter(prefix="/api/lab/youtube", tags=["youtube-lab"])

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data_test"
CACHE_DIR = DATA_DIR / "yt_cache"
USAGE_LOG_FILE = DATA_DIR / "yt_usage.jsonl"
ENV_FILE = BASE_DIR / ".env"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

PROMPT_VERSION = "yt_v5_strict_transcript"


def _load_dotenv_if_present() -> None:
    if not ENV_FILE.exists():
        return
    for raw_line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


_load_dotenv_if_present()

SYSTEM_PROMPT = """You are Speaky, an expert English communication & accent coach for Vietnamese learners, specializing in natural spoken English and Australian English.

CRITICAL GROUNDING RULES:
1. You MUST analyze ONLY the exact transcript provided in the user message. Never import unrelated topics, words, or phrases that are not in the transcript.
2. Every quote in `transcript_segments`, `tone_analysis`, and `alternatives` must come directly from the provided transcript. Do not invent fake timestamps; use "Segment 1", "Segment 2", etc. unless real timestamps appear in the transcript.
3. Do NOT invent fake grammar errors on natural native phrasing. Explain real usage, nuance, register, and Australian/regional context clearly in Vietnamese.
4. Make the analysis rich, thorough, and genuinely useful for a learner studying a real video:
   - `transcript_segments`: break the transcript into 4-8 natural chronological segments with accurate English text (`en`) and natural Vietnamese translation (`vi`).
   - `vocabulary`: extract 6-10 high-value words or key expressions from the transcript with accurate IPA (`/IPA/`), part of speech (`pos`), contextual Vietnamese meaning (`meaning_vi`), and natural example sentences (`example_en`, `example_vi`).
   - `slang_and_phrases`: extract 3-6 idioms, phrasal verbs, collocations, or spoken expressions grounded in the transcript, with Vietnamese explanation and nuance.
   - `native_patterns`: extract 3-5 useful sentence patterns/structures used in the transcript (e.g., questioning frequency/need, hedging/qualifying opinions, framing time & place) with clear Vietnamese usage notes and examples.
   - `tone_analysis`: extract 2-3 key lines from the transcript and compare `direct`, `balanced`, and `diplomatic` versions plus `when_to_use_vi`.
   - `alternatives`: extract 2-3 key lines from the transcript and provide `alternative`, `explanation_vi`, `casual`, `australian_casual`, `professional`, and `diplomatic`.

Return ONLY valid JSON matching this exact structure:
{
  "video_id": "string",
  "accent_and_context": {
    "accent": "Australian English | US English | UK English | Mixed / Unclear",
    "setting": "casual chat | workplace | interview | vlog | podcast | news | other",
    "tone_and_culture_note": "Detailed analysis in Vietnamese"
  },
  "transcript_segments": [
    {
      "speaker": "Speaker A",
      "time_range": "Segment 1",
      "en": "Exact segment from transcript",
      "vi": "Bản dịch tiếng Việt sát nghĩa tự nhiên"
    }
  ],
  "native_patterns": [
    {
      "pattern": "Sentence pattern from transcript",
      "meaning_vi": "Nghĩa tiếng Việt",
      "when_to_use": "Ngữ cảnh và cách dùng trong tiếng Anh giao tiếp",
      "example_en": "Example sentence",
      "example_vi": "Dịch câu ví dụ"
    }
  ],
  "slang_and_phrases": [
    {
      "expression": "Phrase or expression from transcript",
      "type": "slang | idiom | phrasal_verb | collocation | expression",
      "meaning_vi": "Nghĩa tiếng Việt",
      "nuance": "Sắc thái trang trọng / khẩu ngữ / văn hóa Úc",
      "example_en": "Example sentence",
      "example_vi": "Dịch câu ví dụ"
    }
  ],
  "vocabulary": [
    {
      "word": "word or phrase",
      "ipa": "/IPA/",
      "pos": "noun | verb | adj | adv | phrase | expression | idiom",
      "meaning_vi": "Nghĩa sát ngữ cảnh",
      "example_en": "Example sentence",
      "example_vi": "Dịch câu ví dụ"
    }
  ],
  "tone_analysis": [
    {
      "title": "Tiêu đề sắc thái bằng tiếng Việt",
      "original": "Quote from transcript",
      "comment_vi": "Phân tích mức độ trực diện và sắc thái",
      "direct": "Direct phrasing",
      "balanced": "Balanced phrasing",
      "diplomatic": "Diplomatic phrasing",
      "when_to_use_vi": "Khi nào nên dùng"
    }
  ],
  "alternatives": [
    {
      "original": "Quote from transcript",
      "alternative": "Natural alternative",
      "explanation_vi": "Giải thích sắc thái và lý do chọn cách diễn đạt",
      "casual": "Casual version",
      "australian_casual": "Australian casual version",
      "professional": "Professional version",
      "diplomatic": "Diplomatic version"
    }
  ]
}
"""


def extract_youtube_id(url_or_id: str) -> str | None:
    text = (url_or_id or "").strip()
    if re.fullmatch(r"[A-Za-z0-9_-]{11}", text):
        return text
    patterns = [
        r"(?:v=|/v/|/embed/|/shorts/)([A-Za-z0-9_-]{11})",
        r"youtu\.be/([A-Za-z0-9_-]{11})",
    ]
    for pat in patterns:
        m = re.search(pat, text)
        if m:
            return m.group(1)
    return None


@router.get("/transcript")
def fetch_youtube_transcript(url: str = Query(...)):
    vid = extract_youtube_id(url)
    if not vid:
        raise HTTPException(status_code=400, detail="Link hoặc ID YouTube không hợp lệ.")
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError:
        return {
            "video_id": vid,
            "available": False,
            "transcript": "",
            "reason": "Chưa cài youtube-transcript-api; bạn có thể dán transcript trực tiếp vào ô bên dưới.",
        }

    try:
        api = YouTubeTranscriptApi()
        fetched = api.fetch(vid, languages=["en", "en-AU", "en-US", "en-GB"])
        lines = []
        for item in fetched:
            txt = getattr(item, "text", None)
            if txt is None and isinstance(item, dict):
                txt = item.get("text", "")
            if txt:
                lines.append(" ".join(str(txt).split()))
        full_text = " ".join(lines).strip()
        if not full_text:
            return {
                "video_id": vid,
                "available": False,
                "transcript": "",
                "reason": "Video không có phụ đề/transcript công khai; hãy dán transcript thủ công.",
            }
        return {
            "video_id": vid,
            "available": True,
            "transcript": full_text,
            "char_count": len(full_text),
        }
    except Exception as exc:
        return {
            "video_id": vid,
            "available": False,
            "transcript": "",
            "reason": f"Không tự động lấy được phụ đề ({type(exc).__name__}); hãy dán transcript vào ô bên dưới.",
        }


class YouTubeAnalyzeRequest(BaseModel):
    youtube_url: str
    transcript: str
    focus_accent: str = "Australian English"


def _cache_path(video_id: str, transcript: str, provider: str, model: str) -> Path:
    raw = f"{video_id}:{PROMPT_VERSION}:{provider}:{model}:{transcript}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
    return CACHE_DIR / f"{video_id}_{digest}.json"


def _append_usage_log(record: dict[str, Any]) -> None:
    with USAGE_LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")


def _parse_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


def _call_openai(transcript: str, focus_accent: str, model: str) -> tuple[dict[str, Any], dict[str, int]]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=500, detail="Thiếu OPENAI_API_KEY trong môi trường.")
    try:
        from openai import OpenAI
    except ImportError as exc:
        raise HTTPException(status_code=500, detail="Chưa cài thư viện `openai` trong .venv.") from exc

    try:
        client = OpenAI(api_key=api_key)
        user_prompt = (
            f"Focus accent: {focus_accent}\n\n"
            f"TRANSCRIPT TO ANALYZE:\n\"\"\"\n{transcript[:25000]}\n\"\"\""
        )
        resp = client.responses.create(
            model=model,
            instructions=SYSTEM_PROMPT,
            input=user_prompt,
        )
        raw_text = getattr(resp, "output_text", "") or ""
        if not raw_text:
            raise HTTPException(status_code=502, detail="OpenAI không trả về nội dung văn bản.")

        usage_obj = getattr(resp, "usage", None)
        usage = {
            "input_tokens": int(getattr(usage_obj, "input_tokens", 0) or 0),
            "output_tokens": int(getattr(usage_obj, "output_tokens", 0) or 0),
        }
        return _parse_json_object(raw_text), usage
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Lỗi gọi OpenAI ({model}): {type(exc).__name__}: {exc}") from exc


def _call_gemini(transcript: str, focus_accent: str, model: str) -> tuple[dict[str, Any], dict[str, int]]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip() or os.getenv("GOOGLE_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=500, detail="Thiếu GEMINI_API_KEY hoặc GOOGLE_API_KEY trong môi trường.")
    try:
        from google import genai
        from google.genai import types
    except ImportError as exc:
        raise HTTPException(status_code=500, detail="Chưa cài thư viện `google-genai` trong .venv.") from exc

    try:
        client = genai.Client(api_key=api_key)
        user_prompt = (
            f"Focus accent: {focus_accent}\n\n"
            f"TRANSCRIPT TO ANALYZE:\n\"\"\"\n{transcript[:25000]}\n\"\"\""
        )

        resp = None
        for attempt in range(3):
            try:
                resp = client.models.generate_content(
                    model=model,
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_PROMPT,
                        response_mime_type="application/json",
                        temperature=0.35,
                    ),
                )
                break
            except Exception as retry_exc:
                msg = str(retry_exc)
                if ("503" in msg or "UNAVAILABLE" in msg or "429" in msg) and attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise

        raw_text = getattr(resp, "text", "") or ""
        if not raw_text:
            raise HTTPException(status_code=502, detail="Gemini không trả về nội dung văn bản.")

        meta = getattr(resp, "usage_metadata", None)
        usage = {
            "input_tokens": int(getattr(meta, "prompt_token_count", 0) or 0),
            "output_tokens": int(getattr(meta, "candidates_token_count", 0) or 0),
        }
        return _parse_json_object(raw_text), usage
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Lỗi gọi Gemini ({model}): {type(exc).__name__}: {exc}") from exc


@router.post("/analyze")
async def analyze_youtube_transcript(req: YouTubeAnalyzeRequest):
    vid = extract_youtube_id(req.youtube_url)
    if not vid:
        raise HTTPException(status_code=400, detail="Link hoặc ID YouTube không hợp lệ.")
    clean_transcript = req.transcript.strip()
    if len(clean_transcript) < 30:
        raise HTTPException(status_code=400, detail="Cần cung cấp đoạn transcript hợp lệ (>= 30 ký tự).")

    provider = os.getenv("SPEAKY_YT_PROVIDER", "openai").strip().lower()
    default_model = "gpt-4o-mini" if provider == "openai" else "gemini-3.5-flash-lite"
    model = os.getenv("SPEAKY_YT_MODEL", "").strip() or default_model

    cache_file = _cache_path(vid, clean_transcript, provider, model)
    if cache_file.exists():
        cached = json.loads(cache_file.read_text(encoding="utf-8"))
        cached["_cached"] = True
        _append_usage_log({
            "ts": datetime.now(timezone.utc).isoformat(),
            "video_id": vid,
            "provider": provider,
            "model": model,
            "cached": True,
            "input_tokens": 0,
            "output_tokens": 0,
        })
        return cached

    if provider == "openai":
        parsed, usage = _call_openai(clean_transcript, req.focus_accent, model)
    elif provider == "gemini":
        parsed, usage = _call_gemini(clean_transcript, req.focus_accent, model)
    else:
        raise HTTPException(status_code=400, detail=f"Provider không hỗ trợ: {provider}")

    parsed["video_id"] = vid
    parsed["_meta"] = {
        "provider": provider,
        "model": model,
        "prompt_version": PROMPT_VERSION,
        "transcript_chars": len(clean_transcript),
        "usage": usage,
    }
    cache_file.write_text(json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8")

    _append_usage_log({
        "ts": datetime.now(timezone.utc).isoformat(),
        "video_id": vid,
        "provider": provider,
        "model": model,
        "cached": False,
        "input_tokens": usage["input_tokens"],
        "output_tokens": usage["output_tokens"],
    })

    parsed["_cached"] = False
    return parsed


@router.post("/cache/clear")
def clear_youtube_cache():
    removed = 0
    for f in CACHE_DIR.glob("*.json"):
        try:
            f.unlink()
            removed += 1
        except OSError:
            pass
    return {"removed": removed}
