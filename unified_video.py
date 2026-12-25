"""Join two independently analysed video ranges without changing source timestamps."""
import copy
import json
import re
import time
import unicodedata
from contextlib import closing

from fastapi import HTTPException

CHUNK = 180
MAX_ADMIN_CLIP = 300
DRAFT_TTL = 24 * 3600


def batch_spec(req, video_id, role):
    values = (req.batch_id, req.batch_start, req.batch_end)
    if all(value is None for value in values):
        return None
    if role != 'admin':
        raise HTTPException(403, 'Only administrators can create a five-minute video lesson.')
    if not video_id or any(value is None for value in values):
        raise HTTPException(422, 'Invalid video batch.')
    start, end = req.batch_start, req.batch_end
    if not CHUNK < end - start <= MAX_ADMIN_CLIP:
        raise HTTPException(422, 'Select a maximum of five minutes (300 seconds).')
    if (req.start, req.end) not in ((start, start + CHUNK), (start + CHUNK, end)):
        raise HTTPException(422, 'Invalid video batch segment.')
    return {'video_id': video_id, 'start': start, 'end': end, 'lang': req.lang,
            'level': req.level, 'accent': req.accent}


def _dedup(items, key):
    seen, result = set(), []
    for item in items:
        value = key(item)
        if value not in seen:
            seen.add(value)
            result.append(item)
    return result


def _normalized(text):
    return ' '.join(re.findall(r'[^\W_]+', unicodedata.normalize('NFKC', str(text)).casefold()))


def merge_parts(first, second, spec):
    parts = copy.deepcopy([first, second])
    cues, translations, steps = [], [], []
    analyses = [part['analysis'] for part in parts]
    def object_field(data, name):
        value = data.get(name)
        return value if isinstance(value, dict) else {}
    def array_field(data, name):
        value = data.get(name)
        return value if isinstance(value, list) else []
    for part in parts:
        # IDs are local to each analysis request; assign new unique IDs, and
        # remap references without changing any start/end or source text.
        mapping = {}
        for cue in part['segments']:
            old_id = str(cue['id'])
            new_id = str(len(cues) + 1)
            mapping[old_id] = new_id
            cues.append({**cue, 'id': new_id})
        analysis = part['analysis']
        for item in array_field(analysis,'segment_translations'):
            if str(item.get('id')) in mapping:
                translations.append({**item, 'id': mapping[str(item['id'])]})
        for step in array_field(object_field(analysis,'quick_lesson'),'steps'):
            if str(step.get('segment_id')) in mapping:
                steps.append({**step, 'segment_id': mapping[str(step['segment_id'])]})
    def joined(field, key):
        return '\n\n'.join(_dedup([v for a in analyses if isinstance(a.get(field),dict)
                                  and isinstance((v:=a[field].get(key)),str) and v.strip()],
                                 lambda v: v.strip()))
    a = dict(analyses[0])
    a.pop("expression_coaching",None)  # Legacy batches remap caption IDs; enrich the merged lesson on demand.
    for key in ('vocabulary','grammar','tone','alternatives','dialogue','answer_coaching'):
        items = [item for analysis in analyses for item in array_field(analysis,key) if isinstance(item,dict)]
        if key == 'vocabulary':
            items = _dedup(items, lambda item: _normalized(item.get('phrase','')))
        elif key != 'dialogue':
            items = _dedup(items, lambda item: json.dumps(item, sort_keys=True, ensure_ascii=False))
        # Repeated dialogue at different moments is meaningful and is retained.
        a[key] = items
    a['segment_translations'] = translations
    a['overview'] = {
        'summary': joined('overview','summary'), 'takeaway': joined('overview','takeaway'),
        'topics': _dedup([topic for analysis in analyses
                          for topic in array_field(object_field(analysis,'overview'),'topics')
                          if isinstance(topic,str)], _normalized)
    }
    a['quick_lesson'] = {'summary': joined('quick_lesson','summary'), 'steps': steps}
    result = dict(parts[0])
    title_part = next((p for p in parts if p.get('original_video_title')), parts[0])
    result['title'] = a['title'] = title_part['title']
    if title_part.get('original_video_title'):
        result['original_video_title'] = title_part['original_video_title']
    result.update(clip_start=spec['start'], clip_end=spec['end'],
                  duration=max(cue['end'] for cue in cues), segments=cues,
                  transcript=' '.join(cue['text'] for cue in cues), analysis=a,
                  unified_video_batch=spec, unified_part_count=2)
    for key in ('input','output','total'):
        vals = [(p.get('usage') or {}).get(key) for p in parts]
        result.setdefault('usage', {})[key] = sum(vals) if all(type(v) is int for v in vals) else None
    costs = [p.get('estimated_openai_usd') for p in parts]
    result['estimated_openai_usd'] = sum(costs) if all(type(v) in (int,float) for v in costs) else None
    sources = [p.get('transcript_source') for p in parts]
    result['transcript_source'] = sources[0] if sources[0] == sources[1] else 'mixed'
    result['transcript_sources'] = sources
    result['native_cue_timing'] = all(p.get('native_cue_timing') for p in parts)
    result['transcript_timing_estimated'] = any(p.get('transcript_timing_estimated') for p in parts)
    result['caption_cache_hit'] = all(p.get('caption_cache_hit') for p in parts)
    if result['transcript_source'] == 'mixed':
        for key in ('transcript_model','transcript_fallback_reason','transcript_fallback_detail'):
            result.pop(key,None)
    return result


def _init(conn):
    conn.execute('CREATE TABLE IF NOT EXISTS unified_video_drafts (id TEXT PRIMARY KEY, spec TEXT NOT NULL, data TEXT NOT NULL, created REAL NOT NULL)')
    conn.execute('DELETE FROM unified_video_drafts WHERE created < ?', (time.time()-DRAFT_TTL,))


def _lookup(conn, req, spec):
    existing = conn.execute('SELECT kind,data FROM lessons WHERE id=?', (req.batch_id,)).fetchone()
    if existing:
        data = json.loads(existing[1])
        if existing[0] != 'YouTube' or data.get('unified_video_batch') != spec:
            raise HTTPException(409, 'Video batch ID already in use.')
        return {**data, 'history_id': req.batch_id}, None
    row = conn.execute('SELECT spec,data FROM unified_video_drafts WHERE id=?', (req.batch_id,)).fetchone()
    if row and json.loads(row[0]) != spec:
        raise HTTPException(409, 'Video batch settings changed. Start a new lesson.')
    if req.start == spec['start']:
        return ({'batch_pending': True} if row else None), None
    if not row:
        raise HTTPException(409, 'First video segment is missing or expired. Retry the full selection.')
    return None, json.loads(row[1])


def cached(db, req, spec):
    with closing(db()) as conn, conn:
        conn.execute('BEGIN IMMEDIATE')
        _init(conn)
        value, _ = _lookup(conn, req, spec)
        return value


def save(db, req, spec, payload, prepare=None):
    with closing(db()) as conn, conn:
        conn.execute('BEGIN IMMEDIATE')
        _init(conn)
        existing, first = _lookup(conn, req, spec)
        if existing is not None:
            return existing
        if first is None:
            conn.execute('INSERT INTO unified_video_drafts VALUES (?,?,?,?)',
                         (req.batch_id, json.dumps(spec), json.dumps(payload,ensure_ascii=False), time.time()))
            return {'batch_pending': True}
        complete = merge_parts(first,payload,spec)
        complete['history_id'] = req.batch_id
        if prepare: prepare(req.batch_id,complete)
        conn.execute('INSERT INTO lessons VALUES (?,?,?,?,?,?)',
                     (req.batch_id,'YouTube',complete['title'],time.time(),json.dumps(complete,ensure_ascii=False),None))
        conn.execute('DELETE FROM unified_video_drafts WHERE id=?',(req.batch_id,))
        return complete
