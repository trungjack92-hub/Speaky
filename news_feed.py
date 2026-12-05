import os, sqlite3, threading, time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from news_collector import collect, fetch, QUERIES

class NewsFeed:
    def __init__(self, path, cloud=False):
        self.path, self.cloud = path, cloud
        self.stop = threading.Event()
        self.thread = None
    def db(self):
        db = sqlite3.connect(self.path, timeout=20)
        db.row_factory = sqlite3.Row
        db.execute('CREATE TABLE IF NOT EXISTS feed_runs(slot TEXT PRIMARY KEY, status TEXT)')
        return db
    def slot(self):
        now = datetime.now(ZoneInfo('Australia/Melbourne'))
        if now.hour < 7: return (now.date()-timedelta(days=1)).isoformat()+'T17:00'
        return now.date().isoformat()+('T17:00' if now.hour>=17 else 'T07:00')
    def tick(self):
        key=os.getenv('NEWSAPI_KEY')
        if self.cloud or not key: return
        slot=self.slot()
        with self.db() as db:
            cur=db.execute('INSERT OR IGNORE INTO feed_runs VALUES(?,?)',(slot,'running'))
            if not cur.rowcount: return
        try:
            with self.db() as db:
                failures=collect(db,lambda q:fetch(key,q))
                db.execute('UPDATE feed_runs SET status=? WHERE slot=?',('partial' if failures else 'ok',slot))
        except Exception:
            with self.db() as db: db.execute('UPDATE feed_runs SET status=? WHERE slot=?',('failed',slot))
    def loop(self):
        while not self.stop.is_set():
            try: self.tick()
            except Exception: pass
            self.stop.wait(30)
    def start(self):
        if not self.cloud and not self.thread:
            self.thread=threading.Thread(target=self.loop,daemon=True); self.thread.start()
    def read(self):
        result={c:[] for c in ['For You',*QUERIES]}
        updated=None; status='not configured' if not os.getenv('NEWSAPI_KEY') else 'waiting'
        with self.db() as db:
            run=db.execute('SELECT status FROM feed_runs ORDER BY slot DESC LIMIT 1').fetchone()
            if run: status=run[0]
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='news'").fetchone():
                fields='n.url,n.title,n.source,n.published,n.description'
                cutoff=(datetime.now(timezone.utc)-timedelta(days=7)).isoformat()
                for c in result:
                    if c=='For You': rows=db.execute(f'SELECT {fields} FROM news n WHERE n.published>=? ORDER BY n.published DESC LIMIT 10',(cutoff,))
                    else: rows=db.execute(f'SELECT {fields} FROM news n JOIN news_categories c ON c.url=n.url WHERE c.category=? AND n.published>=? ORDER BY n.published DESC LIMIT 10',(c,cutoff))
                    result[c]=[dict(r) for r in rows]
                updated=db.execute('SELECT max(updated) FROM news_updates').fetchone()[0]
        return {'categories':result,'updated':updated,'status':status,'disabled':self.cloud}
