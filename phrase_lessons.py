"""Reviewed, time-coded links to public talks. No transcript or media copies."""
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from uuid import uuid5, NAMESPACE_URL
from fastapi import HTTPException

def prepare_lessons(lessons):
    for row in lessons:
        clips = row['clips']
        expected = 4 if row.get('series') == 'food-library' else 7
        if (len(clips) != expected or len({c['speaker'] for c in clips}) != expected
                or len({c['video'] for c in clips}) != expected):
            raise ValueError(f'Expected {expected} different sources and videos')
        for c in clips:
            if not re.fullmatch(r'[\w-]{11}', c['video'], re.ASCII) or not (0 < c['duration'] <= 6000 and c['offset'] >= 0):
                raise ValueError('Invalid player cue')
            c['start'] = max(0, c['offset']//1000 - 2)
            c['end'] = (c['offset'] + c['duration'] + 999)//1000 + 2
        row['thread'] = uuid5(NAMESPACE_URL, 'https://fluenbee.com/phrases/'+row['phrase']).hex
    return lessons

def catalogue():
    return prepare_lessons(json.loads(Path(__file__).with_name('phrase_trios.json').read_text('utf8')))


LESSONS = catalogue()


def suggestions(path, phrase=None):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS suggestions (phrase TEXT PRIMARY KEY)")
        if phrase is not None:
            value = ' '.join(phrase.lower().replace('’', "'").split())
            if not re.fullmatch(r"[a-z]+(?:[' -][a-z]+)*",value) or len(value)>70:
                raise HTTPException(422, 'Enter an English word or phrase')
            db.execute('INSERT OR IGNORE INTO suggestions VALUES (?)',(value,))
            return {'ok':True}
        live={r['phrase'] for r in LESSONS}
        return [x[0] for x in db.execute('SELECT phrase FROM suggestions ORDER BY rowid DESC LIMIT 200') if x[0] not in live]


CLIP_IDS = {f"{c['video']}:{c['offset']}" for row in LESSONS for c in row['clips']}


def phrase_hearts(conn, clip=None, liked=False):
    """The caller passes the signed-in user's own database."""
    conn.execute("CREATE TABLE IF NOT EXISTS bee_hearts (clip TEXT PRIMARY KEY)")
    if clip is None:
        return [key for key, in conn.execute("SELECT clip FROM bee_hearts") if key in CLIP_IDS]
    if clip not in CLIP_IDS:
        raise HTTPException(404, 'Unknown clip')
    if liked:
        conn.execute("INSERT OR IGNORE INTO bee_hearts VALUES (?)", (clip,))
    else:
        conn.execute("DELETE FROM bee_hearts WHERE clip=?", (clip,))
