"""Explicit, additive lesson migrations. Never replace captions or existing user work.

Register new data migrations here when a future feature needs stored data.
Jobs are sequential per process; each lesson commits independently in SQLite.
"""
import contextvars
import threading
import uuid
from copy import deepcopy
from fastapi import HTTPException

VERSION = 12
MIGRATION = 'visual-v52-short-chunks'


def parts(data):
    if not isinstance(data, dict):
        return [], []
    analysis = data.get('analysis')
    words = analysis.get('vocabulary') if isinstance(analysis, dict) else None
    segments = data.get('segments')
    return (words if isinstance(words, list) else [], segments if isinstance(segments, list) else [])


def propagate(source, target, complete, apply):
    """Only copy validated missing comparisons between identical saved captions."""
    words, cues = parts(source)
    target_words, target_cues = parts(target)
    if not cues or cues != target_cues:
        return 0
    # Copy only fields supported by this migration, not private metadata.
    updates = {w['phrase']: deepcopy(w['thinking']) for w in words
               if isinstance(w, dict) and isinstance(w.get('phrase'), str)
               and complete(w.get('thinking'), w['phrase'])}
    return apply(target_words, updates)


def backup(conn, kind, key, raw):
    # Retain the pre-migration JSON in the same transaction; audio is untouched.
    conn.execute("CREATE TABLE IF NOT EXISTS smart_upgrade_backups (migration TEXT, kind TEXT, lesson_id TEXT, data TEXT, PRIMARY KEY(migration,kind,lesson_id))")
    conn.execute("INSERT OR IGNORE INTO smart_upgrade_backups VALUES(?,?,?,?)",(MIGRATION,kind,key,raw))


class UpgradeJobs:
    def __init__(self):
        self.lock = threading.Lock()
        self.job = None

    def snapshot(self):
        with self.lock:
            return deepcopy(self.job)

    def start(self, ids, worker):
        with self.lock:
            if self.job and self.job['status'] == 'running':
                raise HTTPException(409, 'A lesson upgrade is already running.')
            job = {'id': uuid.uuid4().hex, 'status': 'running', 'total': len(ids),
                   'done': 0, 'upgraded': 0, 'partial': 0, 'skipped': 0, 'failed': 0,
                   'current': None, 'stop_requested': False, 'errors': [], 'visual_batches':0, 'visual_generated':0, 'visual_reused':0,'vocabulary_added':0,'visual_rejected':0}
            self.job = job
        context = contextvars.copy_context()
        def run():
            try:
                for key in ids:
                    with self.lock:
                        if job['stop_requested']:
                            job['status'] = 'stopped'
                            break
                        job['current'] = key
                    try:
                        outcome = context.run(worker, key)
                        with self.lock:
                            if isinstance(outcome,dict):
                                for name in ('visual_batches','visual_generated','visual_reused','vocabulary_added','visual_rejected'):
                                    job[name]+=outcome.get(name,0)
                            if isinstance(outcome,dict) and (outcome['remaining'] or outcome.get('topics_pending') or outcome.get('extraction_pending') or outcome.get('visual_pending') or outcome.get('review_required')):
                                job['partial'] += 1
                                if len(job['errors']) < 100:
                                    job['errors'].append({'id':key,'detail':f"Saved {outcome['updated']} comparison(s); {outcome['remaining']} still pending. Grouped {outcome.get('topics_grouped',0)}; added {outcome.get('vocabulary_added',0)}; {outcome.get('topics_pending',0)} still need grouping. New image tiles {outcome.get('visual_generated',0)}; reused {outcome.get('visual_reused',0)}; image requests {outcome.get('visual_batches',0)}; rejected image sets {outcome.get('visual_rejected',0)}; {outcome.get('visual_pending',0)} still pending." + (" Other components need review; version retained." if outcome.get('review_required') else "") + (" "+outcome['error_detail'] if outcome.get('error_detail') else "")})
                            else:
                                changed=outcome.get('changed') if isinstance(outcome,dict) else outcome
                                job['upgraded' if changed else 'skipped'] += 1
                    except Exception as exc:
                        with self.lock:
                            job['failed'] += 1
                            if len(job['errors']) < 100:
                                job['errors'].append({'id': key, 'detail': exc.detail if isinstance(exc, HTTPException) and isinstance(exc.detail, str) else 'Upgrade failed; original lesson retained.'})
                    finally:
                        with self.lock:
                            job['done'] += 1
            finally:
                with self.lock:
                    if job['status'] == 'running':
                        job['status'] = 'complete'
                    job['current'] = None
        threading.Thread(target=run, daemon=True, name='speaky-lesson-upgrade').start()
        return self.snapshot()

    def stop(self):
        with self.lock:
            if self.job and self.job['status'] == 'running':
                self.job['stop_requested'] = True
            return deepcopy(self.job)
