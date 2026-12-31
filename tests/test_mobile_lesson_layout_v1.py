import tempfile
import unittest
from pathlib import Path
from scripts.install_mobile_lesson_layout_v1 import LINK, install


class MobileLayoutInstallerTest(unittest.TestCase):
    def test_preserves_source_and_is_idempotent(self):
        for head in (b'</head>', b'</HEAD >'):
            with tempfile.TemporaryDirectory() as temp:
                index = Path(temp) / 'index.html'
                original = b'<html><head><link rel="stylesheet" href="whatever.css?v=99">' + head + b'<body>\xc4\x91<main></main><script src="script.js?v=99"></script></body></html>'
                index.write_bytes(original)
                self.assertTrue(install(index))
                self.assertEqual(index.read_bytes(), original.replace(head, LINK + head))
                self.assertFalse(install(index))

    def test_invalid_document_is_unchanged(self):
        with tempfile.TemporaryDirectory() as temp:
            index = Path(temp) / 'index.html'
            index.write_bytes(b'<html><head>')
            with self.assertRaises(ValueError):
                install(index)
            self.assertEqual(index.read_bytes(), b'<html><head>')


if __name__ == '__main__':
    unittest.main()
