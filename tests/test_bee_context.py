import sqlite3
import unittest
import json
from unittest.mock import patch
import bee_context as c


def db():
    conn=sqlite3.connect(':memory:')
    conn.execute('create table public_lessons(title,data,status,kind,topic,published)')
    for status in ['pending','approved']:
        raw=json.dumps(dict(segments=[dict(start=1,end=6,text='A red balloon')]))
        conn.execute("insert into public_lessons values(?,?,?,'YouTube','Sports',1)",(status,raw,status))
    return conn


class Context(unittest.TestCase):
    def test_phrase(self):
        self.assertEqual(3,len(c.search(db,'FIGURE   OUT')))
        self.assertFalse(c.search(db,'fig'))
        self.assertGreaterEqual(len(c.search(db,'I’m on my way')),2)
        self.assertEqual(2,len(c.search(db,'close game')))
        for item in c.ORIGINALS:
            self.assertTrue(c.Path('static/context',item['video']+'.mp4').is_file())

    @patch.object(c.rights,'public_attribution',return_value={})
    @patch.object(c.rights,'policy')
    def test_scope(self,policy,credit):
        policy.return_value=('embed_only',None)
        self.assertFalse(c.search(db,'balloon'))
        policy.return_value=('full',{'video_id':'abcdefghijk'})
        self.assertEqual(['approved'],[r['title'] for r in c.search(db,'balloon')])
        policy.return_value=('unavailable',None)
        self.assertFalse(c.search(db,'balloon'))
