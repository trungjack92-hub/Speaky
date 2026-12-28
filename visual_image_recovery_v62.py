"""Recover provider images without blindly cropping one photograph into fragments."""
import io
from PIL import Image, ImageOps, UnidentifiedImageError
import visual_word_building as v1
import visual_word_building_v2 as v2
import visual_landscape_v51 as wide

class SplitError(ValueError):
    def __init__(self,code):super().__init__(code);self.code=code

def decode(raw):
    if not isinstance(raw,bytes) or not raw or len(raw)>v1.MAX_BYTES:raise SplitError('invalid_bytes')
    try:
        with Image.open(io.BytesIO(raw)) as im:
            if im.format not in ('PNG','JPEG','WEBP'):raise SplitError('unsupported_format')
            if im.width*im.height>16_000_000 or min(im.size)<160:raise SplitError('invalid_dimensions')
            if getattr(im,'n_frames',1)!=1:raise SplitError('animated_image')
            return ImageOps.exif_transpose(im).convert('RGB')
    except SplitError:raise
    except (OSError,ValueError,Image.DecompressionBombError,UnidentifiedImageError):raise SplitError('decode_failed') from None

def encode(tile):
    if tile.width<200 or tile.height<160 or tile.width<tile.height:raise SplitError('non_landscape_cell')
    # Preserve original aspect ratio, not a forced stretch. Reject blank cells.
    probe=tile.resize((32,32))
    if all(hi-lo<16 for lo,hi in probe.getextrema()):raise SplitError('empty_cell')
    tile.thumbnail((768,512),Image.Resampling.LANCZOS)
    buf=io.BytesIO();tile.save(buf,'PNG',optimize=True);return buf.getvalue()

def divider(im,axis,expected):
    span=im.width if axis=='x' else im.height
    try:return v2._gutter(im,axis,expected,span)
    except ValueError:pass
    # A border needn't be white. Accept a strong, straight seam near the
    # planned boundary, never a guessed center cut through a single photo.
    cross=im.height if axis=='x' else im.width
    px=im.load();steps=range(0,cross,max(1,cross//160))
    def score(pos):
        total=0
        for j in steps:
            a,b=(px[pos-1,j],px[pos,j]) if axis=='x' else (px[j,pos-1],px[j,pos])
            total+=max(abs(x-y) for x,y in zip(a,b))>=32
        return total/len(steps)
    radius=max(8,span//25)
    candidates=range(max(1,expected-radius),min(span-1,expected+radius)+1)
    scores={p:score(p) for p in candidates}
    best=max(scores,key=lambda p:(scores[p],-abs(p-expected)))
    # A uniform textured image has many edges; insist on a localized peak.
    baseline=sorted(scores.values())[len(scores)//2]
    if scores[best]<.34 or scores[best]<baseline+.20:raise SplitError('divider_not_detected')
    return best,best

def split(raw,count):
    if not 1<=count<=4:raise SplitError('invalid_count')
    im=decode(raw)
    if count==1:return [encode(im)]
    cols,rows=wide.grid(count)
    # Prefer our original strict cutter when valid; then recover other
    # provider formats/sizes or edge-to-edge layouts using actual dimensions.
    try:
        parts=v2.split_batch(raw,count,grid=(cols,rows))
        if all(wide.landscape(p) for p in parts):return parts
    except (ValueError,OSError):pass
    xs=[(0,0)]+[divider(im,'x',im.width*i//cols) for i in range(1,cols)]+[(im.width,im.width)]
    ys=[(0,0)]+[divider(im,'y',im.height*i//rows) for i in range(1,rows)]+[(im.height,im.height)]
    return [encode(im.crop((xs[i%cols][1],ys[i//cols][1],xs[i%cols+1][0],ys[i//cols+1][0]))) for i in range(count)]
