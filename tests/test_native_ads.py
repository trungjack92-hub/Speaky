import tempfile
import unittest
from pathlib import Path
from native_ads import DEFAULT, NativeAdsStore, validate

class NativeAdsTests(unittest.TestCase):
    def test_persistence_and_switch(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'ads.db'
            store = NativeAdsStore(path)
            self.assertTrue(store.read()['enabled'])
            data = dict(DEFAULT, enabled=False, format='large')
            self.assertEqual(store.write(data), data)
            self.assertEqual(NativeAdsStore(path).read(), data)
    def test_bad_links(self):
        for url in ('javascript:alert(1)', 'http://example.com', '//example.com', 'https://a@b.com'):
            with self.assertRaises(ValueError):
                validate(dict(DEFAULT, url=url))
        with self.assertRaises(ValueError):
            validate(dict(DEFAULT, house=False))
        self.assertEqual(validate(dict(DEFAULT, house=False, url='https://example.com'))['url'], 'https://example.com')
