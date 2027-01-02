"""Context search over FluenBee originals and currently licensed public lessons."""
from contextlib import closing
import json
import math
from pathlib import Path
import re
import copyright_checker_v1 as rights

ORIGINALS = json.loads(Path(__file__).with_name('bee_originals.json').read_text('utf8'))
TOKEN = re.compile(r"[a-z0-9]+(?:'[a-z0-9]+)*")


def tokens(text):
    return TOKEN.findall(text.lower().replace('’', "'"))


def licensed(title, raw, conn):
    data = json.loads(raw)
    mode, info = rights.policy(conn, 'YouTube', data)
    if mode != 'full':
        return
    translations = {str(t['id']): t['translation'] for t in
                    data.get('analysis', {}).get('segment_translations', [])
                    if isinstance(t, dict) and 'id' in t and isinstance(t.get('translation'), str)}
    rows = []
    for seg in data.get('segments', []):
        if not isinstance(seg, dict) or seg.get('uncertain') or seg.get('timing_estimated'):
            continue
        start, end = seg.get('start'), seg.get('end')
        if not all(isinstance(t, (float, int)) and math.isfinite(t) for t in (start, end)):
            continue
        text = seg.get('text')
        if 0 <= start < end <= start+15 and isinstance(text, str) and 0 < len(text) <= 350:
            rows.append(dict(text=text, start=start, end=end, vi=translations.get(str(seg.get('id')), '')))
    if rows:
        return dict(title=title, video=info['video_id'], credit=rights.public_attribution(info), segments=rows)


def search(catalog, query, video=''):
    phrase = ' '.join(tokens(query))
    if not phrase and not video:
        return []
    matches = {}
    def include(item):
        if not item or item['video'] in matches or (video and item['video'] != video):
            return
        for seg in item['segments']:
            if not phrase or ' '+phrase+' ' in ' '+' '.join(tokens(seg['text']))+' ':
                matches[item['video']] = {**item, 'hit':seg}
                break
    for item in ORIGINALS:
        include(item)
    with closing(catalog()) as db, db:
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='public_lessons'").fetchone():
            rows = db.execute("""SELECT title,data FROM public_lessons
                WHERE status='approved' AND kind='YouTube' AND lower(topic)!='music'
                ORDER BY published DESC LIMIT 200""")
            for title, raw in rows:
                try:
                    include(licensed(title, raw, db))
                except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
                    continue
                if len(matches)>=40:
                    break
    return list(matches.values())
