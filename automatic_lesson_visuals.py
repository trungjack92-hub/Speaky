"""One bounded, owner-scoped automatic visual job per newly saved video lesson.

No provider calls on GET, no recurring retries, no cross-account private cache.
The existing Semantic Decomposition V6.6 engine performs all actual generation and QA.
"""
import json
import queue
import re
import threading
import time
import uuid
from contextlib import closing

ACTIVE={'queued','running','vocabulary','illustrating'}
ID=re.compile(r'^[a-f0-9]{32}$')
TABLE='auto_lesson_visual_jobs_v31'

def _exists(conn):
    return bool(conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(TABLE,)).fetchone())

def _init(conn):
    conn.execute(f"""CREATE TABLE IF NOT EXISTS {TABLE} (
        lesson_id TEXT PRIMARY KEY, process TEXT NOT NULL, status TEXT NOT NULL,
        lang TEXT NOT NULL, updated REAL NOT NULL, generated INTEGER NOT NULL DEFAULT 0,
        reused INTEGER NOT NULL DEFAULT 0)""")

class AutoVisualJobs:
    def __init__(self,db_for,run,*,capacity=16):
        self.db_for=db_for
        self.run=run
        self.process=uuid.uuid4().hex
        self.queue=queue.Queue(maxsize=capacity)
        self.lock=threading.Lock()
        self.thread=None

    def status(self,conn,key):
        if not _exists(conn):return {'status':'none'}
        row=conn.execute(f'SELECT process,status,generated,reused FROM {TABLE} WHERE lesson_id=?',(key,)).fetchone()
        if not row:return {'status':'none'}
        process,state,generated,reused=row
        if state in ACTIVE and process!=self.process:state='interrupted'
        return {'status':state,'generated':generated,'reused':reused}

    def _set(self,owner,key,state,generated=0,reused=0):
        with closing(self.db_for(owner)) as conn,conn:
            conn.execute(f'UPDATE {TABLE} SET status=?,updated=?,generated=?,reused=? WHERE lesson_id=? AND process=?',
                         (state,time.time(),generated,reused,key,self.process))

    def phase(self,owner,key,state):
        if state not in ('vocabulary','illustrating'):raise ValueError('Invalid pipeline phase')
        self._set(owner,key,state)

    def enqueue(self,owner,key,lang):
        if not isinstance(key,str) or not ID.fullmatch(key) or lang not in ('vi','en'):
            return {'status':'unavailable'}
        with self.lock:
            try:
                with closing(self.db_for(owner)) as conn,conn:
                    _init(conn)
                    if not conn.execute("SELECT 1 FROM lessons WHERE id=? AND kind='YouTube'",(key,)).fetchone():
                        return {'status':'unavailable'}
                    old=self.status(conn,key)
                    if old['status']!='none':return old
                    state='deferred' if self.queue.full() else 'queued'
                    cur=conn.execute(f'INSERT OR IGNORE INTO {TABLE}(lesson_id,process,status,lang,updated) VALUES(?,?,?,?,?)',
                                     (key,self.process,state,lang,time.time()))
                    if not cur.rowcount:return self.status(conn,key)
                if state=='queued':
                    if self.thread is None or not self.thread.is_alive():
                        self.thread=threading.Thread(target=self._worker,name='speaky-auto-visual',daemon=True)
                        self.thread.start()
                    self.queue.put_nowait((owner,key,lang))
                return {'status':state,'generated':0,'reused':0}
            except Exception as exc:
                print('Automatic lesson visual enqueue:',type(exc).__name__,flush=True)
                try:self._set(owner,key,'failed')
                except Exception:pass
                return {'status':'failed'}

    def _worker(self):
        while True:
            owner,key,lang=self.queue.get()
            try:
                self._set(owner,key,'running')
                result=self.run(owner,key,lang)
                self._set(owner,key,'text_partial' if result.get('text_incomplete') else 'partial' if result.get('remaining',1) or result.get('review_required') else 'complete',
                          int(result.get('generated',0)),int(result.get('reused',0)))
            except Exception as exc:
                print('Automatic lesson visual worker:',type(exc).__name__,flush=True)
                try:self._set(owner,key,'failed')
                except Exception:pass
            finally:self.queue.task_done()

def owned_asset(conn,asset,load_asset,has_asset):
    """Return private image only with a live reference in this owner's lesson.

    The caller still applies existing imported-publication permission checks.
    A bare ID or an orphaned image in the cache does not grant access.
    """
    if not isinstance(asset,str) or not ID.fullmatch(asset):return None,[]
    raw=load_asset(conn,asset)
    if raw is None:return None,[]
    keys=[]
    for key,data in conn.execute("SELECT id,data FROM lessons WHERE kind='YouTube' AND instr(data,?)>0",(asset,)):
        try:
            if has_asset(json.loads(data),asset):keys.append(key)
        except (TypeError,ValueError):continue
    return (raw,keys) if keys else (None,[])
