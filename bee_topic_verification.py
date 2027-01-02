"""Publish topic lessons only after Gemini confirms each playback interval."""
import json
import re
import sqlite3
from contextlib import closing
from pathlib import Path

from fastapi import HTTPException
from requests import RequestException

from phrase_lessons import CLIP_IDS, LESSONS, prepare_lessons


def confirms_phrase(phrase, cues):
    normalized = re.escape(phrase).replace(r'\ ', r'\s+')
    pattern = re.compile(r'(?<!\w)' + normalized + r'(?!\w)', re.IGNORECASE)
    return any(
        not cue.get('uncertain') and not cue.get('edge_partial')
        and pattern.search(cue['text'])
        for cue in cues
    )


def publish(lesson):
    if any(row['phrase'] == lesson['phrase'] for row in LESSONS):
        return
    CLIP_IDS.update(f"{clip['video']}:{clip['offset']}" for clip in lesson['clips'])
    LESSONS.append(lesson)


def verify_topics(path, transcribe):
    topics = json.loads(Path(__file__).with_name('bee_topic_candidates.json').read_text('utf8'))
    with closing(sqlite3.connect(path, timeout=15)) as db:
        with db:
            db.execute('CREATE TABLE IF NOT EXISTS published (phrase TEXT PRIMARY KEY, lesson TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS checks (phrase TEXT, video TEXT, offset INTEGER, accepted INTEGER, PRIMARY KEY(phrase, video, offset))')
        for (raw,) in db.execute('SELECT lesson FROM published').fetchall():
            publish(prepare_lessons([json.loads(raw)])[0])
        for topic in topics:
            lesson = topic['lesson']
            phrase = lesson['phrase']
            if any(row['phrase'] == phrase for row in LESSONS):
                continue
            accepted = []
            speakers = set()
            for clip in topic['candidates']:
                if clip['speaker'] in speakers:
                    continue
                offset = clip['offset']
                start = max(0, offset // 1000 - 2)
                end = (offset + clip['duration'] + 999) // 1000 + 2
                token = (phrase, clip['video'], offset)
                previous = db.execute('SELECT accepted FROM checks WHERE phrase=? AND video=? AND offset=?', token).fetchone()
                if previous:
                    passed = bool(previous[0])
                else:
                    try:
                        cues, _, _ = transcribe(clip['video'], start, end)
                    except HTTPException as error:
                        print(f'Bee Clips Gemini check stopped with HTTP {error.status_code}', flush=True)
                        return
                    except RequestException:
                        print('Bee Clips Gemini connection unavailable', flush=True)
                        return
                    except ValueError:
                        continue
                    passed = confirms_phrase(phrase, cues)
                    with db:
                        db.execute('INSERT OR REPLACE INTO checks VALUES (?,?,?,?)', (*token, int(passed)))
                if passed:
                    accepted.append(clip)
                    speakers.add(clip['speaker'])
                if len(accepted) == 7:
                    validated = prepare_lessons([{**lesson, 'clips': accepted}])[0]
                    with db:
                        db.execute('INSERT OR REPLACE INTO published VALUES (?,?)', (phrase, json.dumps(validated)))
                    publish(validated)
                    break
            print(f'Bee Clips Gemini verified {len(accepted)}/7 for {phrase}', flush=True)
