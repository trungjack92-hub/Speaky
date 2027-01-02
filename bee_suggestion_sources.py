"""Find public YouTube candidates for suggested phrases across publishers."""
import json
import sqlite3
import time
from contextlib import closing

from auto_discovery import DiscoveryError, VIDEO_ID

PUBLISHERS = ('7NEWSAustralia', '9NewsAustralia', 'BBCNews')
FOOD_SUGGESTIONS = ('tasty', 'crunchy', 'crispy', 'salty', 'sweet', 'sour', 'spicy', 'bitter', 'savory')
SEARCH_INTERVAL = 2 * 60 * 60


def open_queue(path):
    db = sqlite3.connect(path, timeout=10)
    with db:
        db.execute('CREATE TABLE IF NOT EXISTS suggestions (phrase TEXT PRIMARY KEY)')
        db.execute('CREATE TABLE IF NOT EXISTS source_search (phrase TEXT PRIMARY KEY, candidates TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS source_schedule (id INTEGER PRIMARY KEY CHECK(id=1), next_search REAL NOT NULL)')
    return db


def search_sources(provider, phrase):
    candidates = []
    for handle in PUBLISHERS:
        channels = provider.get('channels', {'part': 'id,snippet', 'forHandle': handle})
        if not channels:
            continue
        channel = channels[0]
        results = provider.get('search', {
            'part': 'snippet', 'type': 'video', 'channelId': channel['id'],
            'q': '"' + phrase + '"', 'videoEmbeddable': 'true',
            'relevanceLanguage': 'en', 'maxResults': 5,
        })
        for result in results:
            video = result.get('id', {}).get('videoId', '')
            if not VIDEO_ID.fullmatch(video):
                continue
            candidates.append({
                'video_id': video, 'title': result.get('snippet', {}).get('title', ''),
                'channel': channel.get('snippet', {}).get('title', handle),
            })
    return list({item['video_id']: item for item in candidates}.values())


def run_due(path, provider, live_phrases):
    now = time.time()
    with closing(open_queue(path)) as db:
        with db:
            db.executemany('INSERT OR IGNORE INTO suggestions VALUES (?)', ((word,) for word in FOOD_SUGGESTIONS))
            db.execute('INSERT OR IGNORE INTO source_schedule VALUES (1,0)')
            if not db.execute(
                'UPDATE source_schedule SET next_search=? WHERE id=1 AND next_search<=?',
                (now + SEARCH_INTERVAL, now),
            ).rowcount:
                return
        pending = db.execute('''
            SELECT suggestions.phrase FROM suggestions
            LEFT JOIN source_search USING (phrase)
            WHERE source_search.phrase IS NULL ORDER BY suggestions.rowid
        ''').fetchall()
        phrase = next((word for (word,) in pending if word not in live_phrases), None)
        if phrase is None:
            with db:
                db.execute('UPDATE source_schedule SET next_search=? WHERE id=1', (now + 60,))
            return
        try:
            candidates = search_sources(provider, phrase)
        except DiscoveryError as error:
            print(f'Bee Clips source search: {error.code}', flush=True)
            return
        with db:
            db.execute('INSERT OR REPLACE INTO source_search VALUES (?,?)', (phrase, json.dumps(candidates)))


def candidate_list(path, phrases):
    with closing(open_queue(path)) as db:
        results = dict(db.execute('SELECT phrase, candidates FROM source_search'))
    return [
        {'phrase': phrase, 'videos': json.loads(results[phrase]) if phrase in results else None}
        for phrase in phrases
    ]
