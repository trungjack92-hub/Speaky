import json
import tempfile
import sqlite3
import unittest
from pathlib import Path
from native_ads import DEFAULT, V2_DEFAULT, NativeAdsStore, validate_v2, LEGACY_ID

class NativeAdsTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'ads.db'
        self.store=NativeAdsStore(self.path)

    def test_v1_migration_preserves_saved_and_disabled(self):
        con=sqlite3.connect(self.path)
        con.execute('CREATE TABLE campaign (id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
        con.execute('INSERT INTO campaign VALUES(1,?)',(json.dumps(dict(DEFAULT,sponsor='Existing advertiser',enabled=False)),))
        con.commit();con.close()
        self.assertEqual(self.store.read()['campaigns'],[])
        item=self.store.admin()['campaigns'][0]
        self.assertEqual(item['sponsor'],'Existing advertiser')
        self.assertEqual(item['categories'],[])
        self.assertFalse(item['enabled'])
        data=dict(V2_DEFAULT,sponsor='Updated',categories=['News'])
        self.store.write({'id':LEGACY_ID,'campaign':data})
        self.assertEqual(NativeAdsStore(self.path).read()['campaigns'][0]['sponsor'],'Updated')

    def test_multiple_campaigns_and_schedule(self):
        new=dict(V2_DEFAULT,sponsor='News sponsor',categories=['News'],enabled=True)
        self.store.write({'id':None,'campaign':new})
        self.store.write({'id':None,'campaign':dict(new,sponsor='Future',start_date='2099-01-01')})
        self.assertEqual(len(self.store.admin()['campaigns']),3)
        self.assertEqual(len(self.store.read()['campaigns']),2)

    def test_metrics_and_deduplication(self):
        item=self.store.read()['campaigns'][0]
        data=dict(id=item['id'],event='impression',nonce='a'*32,token=item['token'])
        self.assertTrue(self.store.event(data)['accepted'])
        self.assertFalse(self.store.event(data)['accepted'])
        self.assertTrue(self.store.event(dict(data,event='click'))['accepted'])
        with self.assertRaises(ValueError):self.store.event(dict(data,token='1.invalid'))
        row=self.store.admin()['campaigns'][0]
        self.assertEqual((row['impressions'],row['clicks']),(1,1))

    def test_bad_fields(self):
        for changes in (dict(url='javascript:alert(1)'),dict(house=False),dict(categories=['Unknown']),dict(start_date='2026-08-31',end_date='2026-08-01')):
            with self.assertRaises(ValueError):validate_v2(dict(V2_DEFAULT,**changes))
