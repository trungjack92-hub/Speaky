from unittest import TestCase
from tempfile import TemporaryDirectory
from pathlib import Path
from fastapi import HTTPException
from phrase_lessons import LESSONS, suggestions


class Trios(TestCase):
    def test_time_windows(self):
        self.assertEqual(len(LESSONS), len({row['thread'] for row in LESSONS}))
        for row in LESSONS:
            self.assertEqual(len(row['clips']),3)
            for c in row['clips']:
                self.assertLess(c['start']*1000,c['offset'])
                self.assertGreater(c['end']*1000,c['offset']+c['duration'])
                self.assertTrue(5<=c['end']-c['start']<=12)

    def test_pending(self):
        with TemporaryDirectory() as d:
            db=Path(d)/'queue.db'
            for phrase in ('Take  off','take off','figure out'):
                suggestions(db,phrase)
            self.assertEqual(['take off'],suggestions(db))
            with self.assertRaises(HTTPException):
                suggestions(db,'<html>')
