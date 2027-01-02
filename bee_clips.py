"""Only short English videos from the public discovery cache."""
from uuid import uuid5, NAMESPACE_URL
import re


def clips(cache):
    seen = set()
    for group in cache.get("categories", []):
        if group["name"] == "Music":
            continue
        for item in group["items"]:
            video = item.get("video_id", "")
            if (video in seen or not re.fullmatch(r"[\w-]{11}", video, re.ASCII)
                    or not 10 <= (item.get("duration") or 0) <= 90
                    or item.get("audio_english") is False or str(item.get("youtube_category_id")) == "10"):
                continue
            seen.add(video)
            yield dict(video=video, title=item["title"], channel=item.get("channel", ""),
                       duration=item["duration"], topic=group["name"],
                       thread=uuid5(NAMESPACE_URL, "https://fluenbee.com/clips/" + video).hex)
