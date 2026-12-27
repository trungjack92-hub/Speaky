import io
from PIL import Image
import visual_word_building as v1
import visual_word_building_v4 as v4
import visual_landscape_v51 as wide
from test_visual_word_building_v4 import V4Tests

class LandscapeTests(V4Tests):
    def approve(self,w):
        w[v1.REVIEW_FIELD]={'version':4,'priority':'core','reason':'Approved','story_revision':1,'descriptor_hash':v1.visual_digest(w)}
        return w
    def test_repair_and_preserve(self):
        def old(phrase,label,asset,portrait=False):
            t=self.old(label,asset)
            if portrait:
                im=Image.new('RGB',(200,400),'blue')
                b=io.BytesIO();im.save(b,format='PNG')
                with self.db('admin') as c:c.execute('UPDATE visual_shared_tiles SET image=? WHERE id=?',(b.getvalue(),asset))
            return self.approve({'phrase':phrase,'meaning':'meaning',v1.FIELD:{'version':3,'mode':'single','tiles':[t]}})
        good=old('looks stunning','stunning','a'*32)
        rocket=old("rockets don't have to be single use",'single-use','b'*32,True)
        return_word=old('returned safely back to earth','returned safely back to earth','c'*32)
        pinpoint=old('with pin point perfection','with pin point perfection','d'*32)
        self.add([good,rocket,return_word,pinpoint])
        self.fail=True
        self.assertEqual(self.job()['remaining'],3)
        self.assertEqual(v1.words(self.saved())[1][v1.FIELD],rocket[v1.FIELD])
        self.fail=False
        out=self.job()
        self.assertEqual(out['remaining'],0)
        self.assertEqual(out['generated'],5)
        self.assertEqual(len(self.reviews),0)
        words=v1.words(self.saved())
        self.assertEqual(words[0][v1.FIELD],good[v1.FIELD])
        self.assertEqual([t['label'] for t in words[2][v1.FIELD]['tiles']],['return safely','back to Earth'])
        self.assertEqual([t['label'] for t in words[3][v1.FIELD]['tiles']],['pinpoint','perfection'])
        with self.db('admin') as c:
            self.assertIsNotNone(v1.load_asset(c,'b'*32))
            for w in words:
                for t in w[v1.FIELD]['tiles']:self.assertTrue(wide.landscape(v1.load_asset(c,t['asset'])))
        self.assertEqual(self.job()['generated'],0)
        self.assertEqual(self.saved(),self.saved('public_lessons'))

    def test_minimum_not_fixed_count(self):
        word={'phrase':'with pin point perfection'}
        plan=wide.fixed_plan(word)
        plan['mode']='equation'
        plan['tiles'].append(dict(label='pinpoint perfection',vi='độ chính xác hoàn hảo',en='flawless precision',scene='Precisely fitted components with flawless alignment.',sense='flawless precision',variant='precisely aligned components'))
        self.assertIsNotNone(v4.validate_plan(plan,word,False))
        self.assertFalse(wide.fits(word,['pinpoint perfection']))
