"""Independent house/sponsor campaign settings; never reads learning data."""
import json
import re
import secrets
import time
import hmac
import hashlib
from datetime import date, datetime
from zoneinfo import ZoneInfo
import sqlite3
from contextlib import closing
from urllib.parse import urlsplit

DEMO_IMAGE = '/native-ads-demo.webp'
DEFAULT = dict(enabled=True, sponsor='FluenBee', title='Learn English from real conversations',
               title_vi='Học tiếng Anh từ những cuộc trò chuyện thực tế',
               description='Discover fresh videos and practise with the community.',
               description_vi='Khám phá video mới và luyện tập cùng cộng đồng.',
               image=DEMO_IMAGE, url='#homeSearch', house=True, format='both')

def _https(value):
    try:
        p = urlsplit(value)
        return (not any(c.isspace() for c in value) and p.scheme == 'https'
                and bool(p.hostname) and not p.username and not p.password)
    except ValueError:
        return False

def validate(data):
    if not isinstance(data, dict) or set(data) != set(DEFAULT):
        raise ValueError('Unexpected or missing campaign fields')
    if type(data['enabled']) is not bool or type(data['house']) is not bool:
        raise ValueError('Invalid toggle')
    if data['format'] not in ('both', 'large', 'compact'):
        raise ValueError('Invalid format')
    limits = dict(sponsor=80, title=140, title_vi=140, description=240,
                  description_vi=240, image=2000, url=2000)
    for key, limit in limits.items():
        value = data[key]
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError('Invalid ' + key)
    if not all(data[k].strip() for k in ('sponsor', 'title', 'image', 'url')):
        raise ValueError('Sponsor, title, image and URL are required')
    if data['image'] != DEMO_IMAGE and not _https(data['image']):
        raise ValueError('Image must be HTTPS or the bundled demo image')
    if not _https(data['url']) and not (data['house'] and data['url'] == '#homeSearch'):
        raise ValueError('Destination must be HTTPS')
    return dict(data)

TOPICS = ("General", "Food & Drink", "Travel", "News", "Sports", "Music",
          "Technology", "Workplace", "Australian English", "Daily Life",
          "Entertainment", "Business", "Science", "Podcasts")
V2_DEFAULT = {k:v for k,v in DEFAULT.items() if k != 'format'}
V2_DEFAULT.update(categories=[], start_date='', end_date='')
ID = re.compile(r'^[a-f0-9]{32}$')
LEGACY_ID = '0'*32

def validate_v2(data):
    if not isinstance(data, dict) or set(data) != set(V2_DEFAULT):
        raise ValueError('Unexpected or missing campaign fields')
    base = {k:data[k] for k in DEFAULT if k != 'format'}
    validate(dict(base, format='both'))
    categories = data['categories']
    if not isinstance(categories, list) or any(not isinstance(x,str) or x not in TOPICS for x in categories) or len(categories)>len(TOPICS):
        raise ValueError('Invalid categories')
    data = dict(data, categories=list(dict.fromkeys(categories)))
    for k in ('start_date','end_date'):
        v = data[k]
        if not isinstance(v,str) or (v and not re.fullmatch(r'\d{4}-\d{2}-\d{2}',v)):
            raise ValueError('Use YYYY-MM-DD or blank')
        if v:
            date.fromisoformat(v)
    if data['start_date'] and data['end_date'] and data['start_date']>data['end_date']:
        raise ValueError('End date must not precede start date')
    return data

def active(data, today):
    return data['enabled'] and (not data['start_date'] or data['start_date']<=today) and (not data['end_date'] or data['end_date']>=today)

def today():
    return datetime.now(ZoneInfo('Australia/Melbourne')).date().isoformat()

class NativeAdsStore:
    def __init__(self, path):
        self.path = path

    def connect(self):
        conn = sqlite3.connect(self.path, timeout=10)
        with conn:
            conn.execute('CREATE TABLE IF NOT EXISTS campaign (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)')
            conn.execute('CREATE TABLE IF NOT EXISTS campaigns_v2 (id TEXT PRIMARY KEY, data TEXT NOT NULL)')
            conn.execute('CREATE TABLE IF NOT EXISTS ads_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
            conn.execute('CREATE TABLE IF NOT EXISTS ad_events (campaign TEXT NOT NULL, event TEXT NOT NULL, nonce TEXT NOT NULL, created REAL NOT NULL, PRIMARY KEY(campaign,event,nonce))')
            conn.execute('CREATE INDEX IF NOT EXISTS ads_events_created ON ad_events(created)')
            # One-time migration from the exact V1 campaign; old table remains intact.
            if not conn.execute("SELECT 1 FROM ads_meta WHERE key='migrated'").fetchone():
                old = conn.execute('SELECT data FROM campaign WHERE id=1').fetchone()
                previous = validate(json.loads(old[0])) if old else DEFAULT
                current = {k:previous[k] for k in DEFAULT if k!='format'}
                current.update(categories=[],start_date='',end_date='')
                conn.execute('INSERT OR IGNORE INTO campaigns_v2 VALUES(?,?)',(LEGACY_ID,json.dumps(current,ensure_ascii=False)))
                conn.execute("INSERT OR IGNORE INTO ads_meta VALUES('migrated','1')")
            if not conn.execute("SELECT 1 FROM ads_meta WHERE key='secret'").fetchone():
                conn.execute("INSERT OR IGNORE INTO ads_meta VALUES('secret',?)",(secrets.token_hex(32),))
        return conn

    def _token(self, conn, cid, expiry):
        secret=conn.execute("SELECT value FROM ads_meta WHERE key='secret'").fetchone()[0]
        payload=f'{cid}.{expiry}'
        return f'{expiry}.'+hmac.new(secret.encode(),payload.encode(),hashlib.sha256).hexdigest()

    def read(self):
        with closing(self.connect()) as conn, conn:
            expiry=int(time.time()//3600*3600+7200)
            return {'campaigns':[dict(data,id=cid,token=self._token(conn,cid,expiry))
                    for cid,raw in conn.execute('SELECT id,data FROM campaigns_v2 ORDER BY id')
                    if active(data:=validate_v2(json.loads(raw)),today())]}

    def admin(self):
        with closing(self.connect()) as conn, conn:
            cutoff=time.time()-30*86400
            conn.execute('DELETE FROM ad_events WHERE created<?',(cutoff,))
            rows=[]
            for cid,raw in conn.execute('SELECT id,data FROM campaigns_v2 ORDER BY id'):
                counts=dict(conn.execute('SELECT event,count(*) FROM ad_events WHERE campaign=? GROUP BY event',(cid,)))
                rows.append(dict(validate_v2(json.loads(raw)),id=cid,impressions=counts.get('impression',0),clicks=counts.get('click',0)))
            return {'campaigns':rows}

    def write(self, body):
        if not isinstance(body,dict) or set(body)!={'id','campaign'}:
            raise ValueError('Expected campaign and id')
        cid=body['id']
        if cid is not None and (not isinstance(cid,str) or not ID.fullmatch(cid)):
            raise ValueError('Invalid campaign id')
        data=validate_v2(body['campaign'])
        with closing(self.connect()) as conn, conn:
            conn.execute('BEGIN IMMEDIATE')
            if cid is None:
                if conn.execute('SELECT count(*) FROM campaigns_v2').fetchone()[0]>=50:
                    raise ValueError('Maximum 50 campaigns')
                cid=secrets.token_hex(16)
                conn.execute('INSERT INTO campaigns_v2 VALUES(?,?)',(cid,json.dumps(data,ensure_ascii=False)))
            else:
                changed=conn.execute('UPDATE campaigns_v2 SET data=? WHERE id=?',(json.dumps(data,ensure_ascii=False),cid))
                if not changed.rowcount:
                    raise ValueError('Campaign not found')
        return self.admin()

    def event(self, body):
        if not isinstance(body,dict) or set(body)!={'id','event','nonce','token'}:
            raise ValueError('Invalid event')
        cid,event,nonce,token=(body[k] for k in ('id','event','nonce','token'))
        if not all(isinstance(x,str) for x in (cid,event,nonce,token)) or not ID.fullmatch(cid) or not ID.fullmatch(nonce) or event not in ('impression','click') or len(token)>100:
            raise ValueError('Invalid event')
        try:
            expiry=int(token.split('.',1)[0])
        except ValueError:
            raise ValueError('Invalid token')
        now=time.time()
        with closing(self.connect()) as conn, conn:
            if not now<=expiry<=now+7200 or not hmac.compare_digest(token,self._token(conn,cid,expiry)):
                raise ValueError('Expired event token')
            row=conn.execute('SELECT data FROM campaigns_v2 WHERE id=?',(cid,)).fetchone()
            if not row or not active(validate_v2(json.loads(row[0])),today()):
                return {'accepted':False}
            # De-duplicate repeat submissions for the same displayed card. Keep no IP/user id.
            conn.execute('DELETE FROM ad_events WHERE created<?',(now-30*86400,))
            added=conn.execute('INSERT OR IGNORE INTO ad_events VALUES(?,?,?,?)',(cid,event,nonce,now))
            return {'accepted':bool(added.rowcount)}
