"""Independent house/sponsor campaign settings; never reads learning data."""
import json
import sqlite3
from contextlib import closing
from urllib.parse import urlsplit

DEMO_IMAGE = '/native-ads-demo.webp'
DEFAULT = dict(enabled=True, sponsor='Speaky', title='Learn English from real conversations',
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

class NativeAdsStore:
    def __init__(self, path):
        self.path = path

    def connect(self):
        conn = sqlite3.connect(self.path, timeout=10)
        conn.execute('CREATE TABLE IF NOT EXISTS campaign (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)')
        return conn

    def read(self):
        with closing(self.connect()) as conn, conn:
            row = conn.execute('SELECT data FROM campaign WHERE id=1').fetchone()
            return validate(json.loads(row[0])) if row else dict(DEFAULT)

    def write(self, data):
        data = validate(data)
        with closing(self.connect()) as conn, conn:
            conn.execute('INSERT INTO campaign VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
                         (json.dumps(data, ensure_ascii=False),))
        return data
