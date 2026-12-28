import io,unittest
from PIL import Image,ImageDraw
import visual_image_recovery_v62 as recovery
import visual_meaning_v60 as v
from test_visual_word_building_v2 import sheet
import test_visual_meaning_v60 as base

def photo(size=(1536,1024),fmt='PNG'):
    im=Image.new('RGB',size,(110,135,166));d=ImageDraw.Draw(im)
    d.ellipse((size[0]//3,size[1]//3,size[0]*2//3,size[1]*2//3),fill=(240,160,60))
    b=io.BytesIO();im.save(b,fmt);return b.getvalue()

def grid_jpeg():
    # Provider output differs from the exact size and file type V6.1 required.
    im=Image.new('RGB',(1200,800),'white');d=ImageDraw.Draw(im)
    for x,c in [(0,(53,78,112)),(604,(172,106,73))]:
        d.rectangle((x,0,x+595,395),fill=c);d.ellipse((x+180,100,x+400,310),fill=(235,192,117))
    b=io.BytesIO();im.save(b,'JPEG',quality=92);return b.getvalue()

def gutterless():
    im=Image.new('RGB',(1536,1024),(100,160,220));d=ImageDraw.Draw(im)
    for i,c in enumerate([(20,70,150),(220,90,40),(160,40,30),(35,170,60)]):
        x=i%2*768;y=i//2*512;d.rectangle((x,y,x+767,y+511),fill=c);d.ellipse((x+250,y+150,x+450,y+350),fill=(200,200,200))
    b=io.BytesIO();im.save(b,'PNG');return b.getvalue()

class Split(unittest.TestCase):
    def test_jpeg_other_size(self):
        parts=recovery.split(grid_jpeg(),2);self.assertEqual(len(parts),2)
        self.assertTrue(all(v.wide.landscape(x) for x in parts))
    def test_gutterless_grid(self):
        parts=recovery.split(gutterless(),4);self.assertEqual(len(parts),4)
        self.assertTrue(all(v.wide.landscape(x) for x in parts))
    def test_no_blind_crop_single_photo(self):
        with self.assertRaises(recovery.SplitError):recovery.split(photo(),2)
    def test_single_alternate_format(self):
        self.assertEqual(len(recovery.split(photo((1024,768),'JPEG'),1)),1)
    def test_invalid_and_portrait(self):
        for raw in (b'not an image',photo((768,1024)),b''):
            with self.assertRaises(recovery.SplitError):recovery.split(raw,1)

class Fallback(base.V60):
    def render(self,tiles):
        self.renders+=1
        # Non-grid response to batch prompt, followed by independent photos.
        return photo() if len(tiles)>1 else photo((1200,800),'JPEG')
    def test_fallback_resumes_staged_tiles(self):
        self.qa_mode='unknown';a=self.run_job()
        self.assertEqual(a['batches'],3);self.assertEqual(a['fallback_groups'],1)
        self.assertEqual(self.saved(),self.old)
        self.qa_mode='pass';b=self.run_job()
        self.assertEqual(b['batches'],0);self.assertEqual(b['generated'],2)
        self.assertEqual(b['remaining'],0);self.assertEqual(self.renders,3)
    def test_fallback_keeps_old_on_bad_anatomy(self):
        a=self.run_job();self.assertEqual(a['rejected'],1);self.assertEqual(self.saved(),self.old)
        self.qa_mode='pass';b=self.run_job()
        self.assertEqual(b['batches'],2);self.assertEqual(b['remaining'],0)
    # Override original expectations for render count: use the new fallback cases
    # instead of testing original strict-sheet behavior in the subclass.
    test_anatomy_reject_preserve_then_replace=None
    test_uncertain_qa_reuses_staged_sheet=None
