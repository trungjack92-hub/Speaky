from unittest import TestCase
from bee_clips import clips


class Clips(TestCase):
    def test_public_feed_filter_and_stable_threads(self):
        def video(key, duration=40, **options):
            return dict(video_id=key, duration=duration, title="test", **options)
        first = video('abcdefghijk')
        second = video('0123456789_')
        data = dict(categories=[dict(name='Science', items=[
            first, second, first, video('short'), video('ABCDEFGHIJK', 91),
            video('12345678901', audio_english=False),
            video('12345678902', youtube_category_id='10')])])
        a,b = clips(data)
        self.assertNotEqual(a['thread'],b['thread'])
        self.assertEqual(a, next(clips(data)))
        self.assertRegex(a['thread'], '^[a-f0-9]{32}$')
