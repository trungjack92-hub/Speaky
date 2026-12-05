import argparse, os, json, sqlite3, re, ssl, certifi
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import urlencode, urlsplit, urlunsplit, parse_qsl
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

QUERIES = {'Australia':'Australia OR Australian','World':'international OR global','Business':'economy OR business','Technology & AI':'technology OR "artificial intelligence"','Science & Energy':'science OR energy','Politics & Society':'politics OR society','Sport':'sport OR football OR cricket'}
def fetch(key, query):
    params = urlencode({'q':query,'language':'en','sortBy':'publishedAt','pageSize':30,'from':(datetime.now(timezone.utc)-timedelta(days=7)).date().isoformat()})
    req = Request('https://newsapi.org/v2/everything?'+params, headers={'X-Api-Key':key,'User-Agent':'Speaky-development/1.0'})
    with urlopen(req, timeout=25, context=ssl.create_default_context(cafile=certifi.where())) as r: data=json.load(r)
    if data.get('status')!='ok': raise ValueError('Provider rejected request')
    return data['articles']
def normalize(a):
    title=(a.get('title') or '').strip(); u=urlsplit(a.get('url') or '')
    if not title or title=='[Removed]' or u.scheme not in ('http','https') or not u.hostname: return None
    try: date=datetime.fromisoformat(a['publishedAt'].replace('Z','+00:00')).astimezone(timezone.utc).isoformat()
    except (KeyError,ValueError,TypeError): return None
    url=urlunsplit((u.scheme,u.netloc.lower(),u.path, urlencode([(k,v) for k,v in parse_qsl(u.query) if not k.startswith('utm_') and k not in ('fbclid','gclid')]),''))
    return url,title,re.sub(r'\W+',' ',title.casefold()).strip(),(a.get('source') or {}).get('name') or u.hostname,date, (a.get("description") or "")[:1000]

def collect(db, provider):
    db.executescript('CREATE TABLE IF NOT EXISTS news(url TEXT PRIMARY KEY,title TEXT,title_key TEXT UNIQUE,source TEXT,published TEXT, description TEXT DEFAULT NULL); CREATE TABLE IF NOT EXISTS news_categories(url TEXT,category TEXT,PRIMARY KEY(url,category)); CREATE TABLE IF NOT EXISTS news_updates(category TEXT PRIMARY KEY,updated TEXT);')
    if "description" not in {r[1] for r in db.execute("PRAGMA table_info(news)")}:
        db.execute("ALTER TABLE news ADD COLUMN description TEXT DEFAULT ''")
    failures=[]
    for category,query in QUERIES.items():
        try: rows=provider(query)
        except (HTTPError,URLError,TimeoutError,ValueError,KeyError) as e:
            failures.append(category); print(f'{category}: FAILED ({type(e).__name__}, {getattr(e,"code", "")})'); continue
        count=0
        with db:
            for a in rows:
                row=normalize(a)
                if not row: continue
                db.execute('INSERT OR IGNORE INTO news VALUES(?,?,?,?,?,?)',row)
                existing=db.execute('SELECT url FROM news WHERE url=? OR title_key=? LIMIT 1',(row[0],row[2])).fetchone()
                db.execute('INSERT OR IGNORE INTO news_categories VALUES(?,?)',(existing[0],category)); count+=1
            db.execute('INSERT OR REPLACE INTO news_updates VALUES(?,?)',(category,datetime.now(timezone.utc).isoformat()))
        print(f'{category}: {count} valid results')
    with db:
        db.execute('DELETE FROM news WHERE published < ?',((datetime.now(timezone.utc)-timedelta(days=7)).isoformat(),))
        db.execute('DELETE FROM news_categories WHERE url NOT IN (SELECT url FROM news)')
    return failures

def main():
    p=argparse.ArgumentParser(); p.add_argument('--demo',action='store_true'); p.add_argument('--db',default=None); args=p.parse_args()
    key=os.getenv('NEWSAPI_KEY')
    if not args.demo and not key: p.error('Set NEWSAPI_KEY in the environment first')
    if not args.demo and (os.getenv('RAILWAY_ENVIRONMENT') or os.getenv('RAILWAY_PROJECT_ID')): p.error('Development-only provider: do not run on Railway')
    path=args.db or ('news_demo.db' if args.demo else 'news_dev.db')
    if args.demo:
        now=datetime.now(timezone.utc).isoformat(); provider=lambda q:[{'title':'DEMO: '+q,'url':'https://example.invalid/'+urlencode({'q':q}),'publishedAt':now,'source':{'name':'Synthetic test'}}]*2
    else: provider=lambda q:fetch(key,q)
    with sqlite3.connect(path) as db:
        failures=collect(db,provider)
        print('\nCached headlines:',db.execute('SELECT count(*) FROM news').fetchone()[0])
        for title,source in db.execute('SELECT title,source FROM news ORDER BY published DESC LIMIT 10'): print(f'- {title} ({source})')
    return int(bool(failures))
if __name__=='__main__': raise SystemExit(main())
