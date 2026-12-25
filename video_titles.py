"""Original source titles only; never infer a video title from its transcript."""
from functools import lru_cache
import re

import requests

VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")


@lru_cache(maxsize=512)
def _youtube_title(video_id):
    # Fixed metadata-only endpoint. No user-controlled host, media download or AI.
    response = requests.get(
        "https://www.youtube.com/oembed",
        params={"url": "https://www.youtube.com/watch?v=" + video_id, "format": "json"},
        timeout=(3, 5), allow_redirects=False,
    )
    if response.status_code != 200:
        raise ValueError("Video title unavailable")
    title = response.json().get("title")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("Video title unavailable")
    return title.strip()


def original_title(data):
    """Use verified saved metadata first; unsuccessful lookups are not cached."""
    if not isinstance(data, dict):
        return None
    if data.get("media_source") == "omny":
        title = data.get("media_title")
        return title.strip() if isinstance(title, str) and title.strip() else None
    saved = data.get("original_video_title")
    vid = data.get("youtube_id")
    if not isinstance(vid, str) or not VIDEO_ID.fullmatch(vid):
        return None
    if isinstance(saved, str) and saved.strip():
        return saved.strip()
    try:
        return _youtube_title(vid)
    except (requests.RequestException, ValueError, AttributeError, TypeError):
        return None


def apply_title(data, title):
    data["original_video_title"] = title
    data["title"] = title
    # Keep the original AI-generated topic available separately.
    analysis = data.get("analysis")
    if isinstance(analysis, dict) and analysis.get("title") != title:
        data.setdefault("lesson_topic", analysis.get("title"))
        analysis["title"] = title
    return data
