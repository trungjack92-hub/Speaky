"""Find spoken food descriptors and verify their exact Bee Clips intervals."""
import json
import re
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from itertools import zip_longest
from pathlib import Path

from fastapi import HTTPException
from requests import RequestException

from auto_discovery import DiscoveryError, VIDEO_ID, seconds
from bee_topic_verification import confirms_phrase, publish
from phrase_lessons import LESSONS, prepare_lessons

TERMS = {
    'tasty': ('a tasty + món ăn', 'This dip is really tasty.', 'Món xốt chấm này ngon lắm.'),
    'crunchy': ('stay / turn crunchy', 'The topping stays crunchy.', 'Lớp phủ vẫn giòn rộp.'),
    'salty': ('too salty for me', 'The chips are too salty for me.', 'Khoai tây chiên hơi mặn với mình.'),
    'sweet': ('naturally sweet', 'These carrots are naturally sweet.', 'Cà rốt này có vị ngọt tự nhiên.'),
    'sour': ('a slightly sour taste', 'This yogurt has a slightly sour taste.', 'Sữa chua này hơi chua.'),
    'spicy': ('mild, medium or spicy', 'Could I have it less spicy?', 'Cho mình món này ít cay hơn được không?'),
}
SEARCH_SUFFIXES = ('recipe taste test', 'cooking food review', 'chef recipe tasting', 'spoken examples', 'chef demonstrations', 'short tastings', 'kitchen tutorials', 'food reactions', 'ingredient reviews', 'captioned library recipes', 'priority cooking', 'priority reviews', 'priority tastings', 'tasty street food', 'tasty home cooks', 'tasty restaurant reviews', 'food expressions')
PRIORITY_SEARCHES = {
    'tasty street food': {'tasty': '"tasty" street food taste test english food review'},
    'tasty home cooks': {'tasty': '"so tasty" spoken easy home cooking taste recipe'},
    'tasty restaurant reviews': {'tasty': '"pretty tasty" food tasting restaurant review'},

    'priority cooking': {
        'tasty': 'easy delicious and tasty recipe cooking chef',
        'crunchy': 'how to make crunchy fried chicken crispy coating chef',
    },
    'priority reviews': {
        'tasty': 'food review "really tasty" restaurant first bite',
        'crunchy': 'snack taste test "crunchy" food review',
    },
    'priority tastings': {
        'tasty': 'cooking taste test "very tasty" easy recipe',
        'crunchy': 'crispy crunchy roast potatoes cooking taste test',
    },
}

FRESH_QUERIES = {
    'tasty': ('"so tasty" recipe shorts', '"really tasty" cooking shorts', '"tasty" restaurant food review shorts'),
    'crunchy': ('"crunchy" chips review', '"crunchy" fried chicken recipe shorts', '"so crunchy" snack taste test shorts'),
    'salty': ('"too salty" review shorts', '"salty" snack tasting shorts', '"salty" tasting chips review'),
    'sweet': ('"too sweet" taste test shorts', '"sweet" fruit taste test shorts', '"sweet" dessert tasting shorts'),
    'sour': ('"sour" taste test shorts', '"sour" food recipe shorts', '"sour" snack review shorts'),
    'spicy': ('"too spicy" noodles shorts', '"spicy" curry tasting shorts', '"spicy" food review shorts'),
}
SPOKEN_QUERIES = {
    'tasty': ('"so tasty" food shorts', '"really tasty" easy recipe'),
    'crunchy': ('"so crunchy" snack review', '"nice and crunchy" cooking'),
    'salty': ('"too salty" taste test', '"a little salty" food review'),
    'sweet': ('"too sweet" dessert review', '"so sweet" fruit taste test'),
    'sour': ('"too sour" taste test', '"so sour" food challenge'),
    'spicy': ('"so spicy" food review', '"too spicy" taste test'),
}


def expression_entries():
    path = Path(__file__).with_name('static') / 'bee-library-phrases.json'
    return {row['phrase'].lower(): row for row in json.loads(path.read_text('utf8'))}


def lesson_templates():
    library = json.loads(Path(__file__).with_name('static').joinpath('bee-library-food.json').read_text())
    entries = {term: (meaning, example) for group in library['groups'] for term, meaning, example in group['terms']}
    templates = {}
    for term, (pattern, second, second_vi) in TERMS.items():
        meaning, example = entries[term]
        templates[term] = dict(
            phrase=term, meaning=meaning, example=second, vi=second_vi,
            second=example, pattern=pattern, usage=f'Dùng để nói món ăn có vị hoặc kết cấu {meaning.lower()}.',
            topics=['food'], series='food-library',
        )
        # The library's second example is English-only.
    for term, (meaning, example) in entries.items():
        if term not in templates and term != 'food':
            templates[term] = dict(
                phrase=term, meaning=meaning, example=example,
                topics=['food'], series='food-library',
            )
    for phrase, entry in expression_entries().items():
        # This interjection needs a distinct contextual check from the adjective.
        if phrase == 'sweet!':
            continue
        templates.setdefault(phrase, {
            'phrase': phrase, 'meaning': entry['meaning'], 'example': entry['example'],
            'vi': entry['vi'], 'topics': ['food'], 'series': 'food-library',
            'library_view': 'phrases', 'library_root': entry['root'],
        })
    return templates


def search_round(provider, words, suffix):
    result_lists = []
    for term in words:
        if suffix in PRIORITY_SEARCHES:
            query = PRIORITY_SEARCHES[suffix][term]
        elif suffix in ('spoken examples', 'chef demonstrations'):
            query = SPOKEN_QUERIES[term][0 if suffix == 'spoken examples' else 1]
        elif suffix in ('short tastings', 'kitchen tutorials', 'food reactions'):
            query = FRESH_QUERIES[term][('short tastings', 'kitchen tutorials', 'food reactions').index(suffix)]
        elif suffix == 'food expressions':
            query = f'"{term}" English conversation or cooking demonstration'
        elif suffix == 'captioned library recipes':
            query = f'"{term}" cooking recipe taste test'
        elif suffix == 'ingredient reviews':
            query = f'"{term}" taste and texture snack review shorts'
        else:
            query = f'"{term}" {suffix}'
        params = {
            'part': 'id', 'type': 'video', 'q': query,
            'videoDuration': 'short', 'videoEmbeddable': 'true',
            'regionCode': 'AU', 'relevanceLanguage': 'en', 'safeSearch': 'strict',
            'maxResults': 32 if suffix in ('short tastings', 'kitchen tutorials', 'food reactions') else 22, 'fields': 'items(id/videoId)',
        }
        if suffix == 'food expressions':
            params.update(maxResults=10)
        if suffix == 'captioned library recipes':
            params.update(videoCaption='closedCaption', maxResults=8)
        if suffix in PRIORITY_SEARCHES:
            params.pop('videoDuration')
            params.update(maxResults=35)
        found = provider.get('search', params)
        result_lists.append([row['id']['videoId'] for row in found if VIDEO_ID.fullmatch(row.get('id', {}).get('videoId', ''))])
    ids = list(dict.fromkeys(vid for batch in zip_longest(*result_lists) for vid in batch if vid))
    max_duration = 720 if suffix in PRIORITY_SEARCHES else 236
    return video_candidates(provider, ids, max_duration)


def video_candidates(provider, ids, max_duration, max_per_channel=3):
    details = {}
    for index in range(0, len(ids), 50):
        rows = provider.get('videos', {
            'part': 'snippet,contentDetails,status', 'id': ','.join(ids[index:index+50]),
            'fields': 'items(id,snippet(channelId,channelTitle,defaultAudioLanguage),contentDetails(duration),status(embeddable,privacyStatus))',
        })
        details.update((row['id'], row) for row in rows)
    picked = []
    totals = {}
    for video in ids:
        row = details.get(video, {})
        snippet = row.get('snippet', {})
        channel = snippet.get('channelId')
        name = snippet.get('channelTitle')
        duration = seconds(row.get('contentDetails', {}).get('duration'))
        status = row.get('status', {})
        language = snippet.get('defaultAudioLanguage', 'en').lower().split('-')[0]
        if not channel or not name or totals.get(channel, 0) >= max_per_channel:
            continue
        if status.get('embeddable') is not True or status.get('privacyStatus') != 'public' or not 12 <= duration <= max_duration or language != 'en':
            continue
        totals[channel] = totals.get(channel, 0) + 1
        picked.append((video, channel, name, duration))
    return picked


def publisher_candidates(provider):
    file = Path(__file__).with_name('bee_food_editorial_candidates.json')
    sources = json.loads(file.read_text())
    ids = list(dict.fromkeys(video for source in sources for video in source['videos']))
    return video_candidates(provider, ids, max_duration=720, max_per_channel=9)


def scan_video(candidate, words, locate, transcribe):
    video, channel, name, duration = candidate
    findings = locate(video, duration, words)
    missing = [term for term in words if type(findings.get(term)) is not int or findings[term] < 0]
    # A fallback transcript does not establish the intended sense of an idiom.
    known_expressions = expression_entries() if any(" " in term or "-" in term for term in missing) else {}
    missing = [term for term in missing if term not in known_expressions]
    if missing:
        windows = [(0, min(duration, 75))]
        if duration >= 150 and set(words) <= {'tasty', 'crunchy'}:
            windows.append((duration - 75, duration))
            if words == ['tasty']:
                center = duration // 2
                windows.append((center - 37, center + 38))
        food = re.compile(r"\b(food|taste|flavou?r|sauce|dish|recipe|bite|snack|texture|chili|pepper|crispy|cook|chicken|dessert|sugar|salt|cheese|noodles|chocolate)\b", re.I)
        for start, end in windows:
            try:
                cues, _, _ = transcribe(video, start, end)
            except (HTTPException, ValueError):
                continue
            spoken = ' '.join(cue['text'] for cue in cues if not cue.get('uncertain'))
            if not food.search(spoken):
                continue
            for term in list(missing):
                for cue in cues:
                    if confirms_phrase(term, [cue]):
                        findings[term] = round((cue['start'] + cue['end']) / 2)
                        missing.remove(term)
                        break
            if not missing:
                break
    result = {}
    for term in words:
        at = findings.get(term)
        if type(at) is not int or not 0 <= at < duration:
            continue
        offset = min(max(at - 2, 1), duration - 8)
        for proposed in dict.fromkeys((offset, min(max(at + 2, 1), duration - 8))):
            start, end = max(0, proposed - 2), proposed + 8
            try:
                cues, _, _ = transcribe(video, start, end)
            except (HTTPException, ValueError):
                continue
            if confirms_phrase(term, cues):
                result[term] = dict(video=video, speaker=name, channel=channel,
                                    offset=proposed * 1000, duration=6000,
                                    source=f'https://www.youtube.com/watch?v={video}')
                break
    return result


def run_food_verification(path, provider, locate, transcribe):
    with closing(sqlite3.connect(path, timeout=15)) as db:
        with db:
            db.execute('CREATE TABLE IF NOT EXISTS published (phrase TEXT PRIMARY KEY, lesson TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS scanned (video TEXT PRIMARY KEY, results TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS discovery (round INTEGER PRIMARY KEY, videos TEXT NOT NULL)')
        templates = lesson_templates()
        for (raw,) in db.execute('SELECT lesson FROM published'):
            publish(prepare_lessons([json.loads(raw)])[0])

        clips = {term: [] for term in templates}
        scanned = {}
        for video, raw in db.execute('SELECT video, results FROM scanned'):
            scanned[video] = json.loads(raw)

        def collect(result):
            for term, clip in result.items():
                if any(row['phrase'] == term for row in LESSONS):
                    continue
                accepted = clips[term]
                if any(c['channel'] == clip['channel'] or c['speaker'] == clip['speaker'] for c in accepted):
                    continue
                accepted.append(clip)
                if len(accepted) == 4:
                    lesson = prepare_lessons([{**templates[term], 'clips': accepted}])[0]
                    with db:
                        db.execute('INSERT OR REPLACE INTO published VALUES (?,?)', (term, json.dumps(lesson)))
                    publish(lesson)
                    print(f'Bee Clips food published {term} with four verified channels', flush=True)

        for result in scanned.values():
            collect(result)

        def pending():
            return [term for term in templates if not any(row['phrase'] == term for row in LESSONS)]

        with ThreadPoolExecutor(max_workers=4) as pool:
            rounds = [(-1, 'publisher recipes'), *enumerate(SEARCH_SUFFIXES)]
            if 'food expressions' in SEARCH_SUFFIXES:
                index = SEARCH_SUFFIXES.index('food expressions')
                rounds = [(index, 'food expressions')] + [item for item in rounds if item[0] != index]
            expressions = expression_entries()
            for round_index, suffix in rounds:
                words = pending()
                if not words:
                    return
                is_library = suffix == 'captioned library recipes'
                if suffix == 'food expressions':
                    words = [word for word in words if word in expressions]
                elif suffix == 'publisher recipes':
                    words = [word for word in words if word in ('tasty', 'crunchy')]
                elif suffix in PRIORITY_SEARCHES:
                    words = [word for word in words if word in PRIORITY_SEARCHES[suffix]]
                elif not is_library:
                    words = [word for word in words if word in TERMS]
                if not words:
                    continue
                stored = db.execute('SELECT videos FROM discovery WHERE round=?', (round_index,)).fetchone()
                if stored:
                    candidates = json.loads(stored[0])
                else:
                    try:
                        candidates = publisher_candidates(provider) if suffix == 'publisher recipes' else search_round(provider, words, suffix)
                    except DiscoveryError as error:
                        if error.code == 'youtube_http_429':
                            raise
                        print(f'Bee Clips food search stopped: {error.code}', flush=True)
                        return
                    with db:
                        db.execute('INSERT INTO discovery VALUES (?,?)', (round_index, json.dumps(candidates)))
                limit = 120 if is_library else 60
                remaining = [candidate for candidate in candidates if candidate[0] not in scanned][:limit]
                for index in range(0, len(remaining), 4):
                    definitions = [word for word in words if word in pending()]
                    if not definitions:
                        break
                    batch = remaining[index:index+4]
                    futures = [pool.submit(scan_video, candidate, definitions, locate, transcribe) for candidate in batch]
                    for candidate, future in zip(batch, futures):
                        try:
                            result = future.result()
                        except (HTTPException, RequestException, ValueError, TypeError):
                            continue
                        scanned[candidate[0]] = result
                        with db:
                            db.execute('INSERT OR REPLACE INTO scanned VALUES (?,?)', (candidate[0], json.dumps(result)))
                        collect(result)
                print(f'Bee Clips food round {suffix}: {[(word,len(clips[word])) for word in pending()]}', flush=True)
