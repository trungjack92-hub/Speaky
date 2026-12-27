"""Landscape-only generation and meaning-first multi-part examples."""
import io
import re
from PIL import Image

def normalize(s):
    return re.sub(r'[^a-z0-9]+',' ',str(s).lower()).strip()

def required(word):
    phrase=normalize(word.get('phrase',''))
    if re.fullmatch(r'return(?:ed|s|ing)? safely back to (?:the )?earth',phrase):
        return ('return safely','back to earth')
    if re.fullmatch(r'(?:with )?pin ?point perfection',phrase):
        return ('pinpoint','perfection')
    return ()

def fits(word,labels):
    need=required(word)
    return not need or set(need)<=set(labels) and len(labels)>=2

def fixed_plan(word):
    need=required(word)
    if not need:
        phrase=normalize(word.get('phrase',''))
        if phrase in ('fundamental breakthrough','life multiplanetary','make life multiplanetary'):
            if phrase=='fundamental breakthrough':
                tile=dict(label='fundamental breakthrough',vi='bước đột phá nền tảng',en='major advance that changes what is possible',scene='A realistic educational photograph of a fictional inventor at a workbench, surrounded by several clearly failed experimental prototypes, looking delighted as a new working prototype finally lights up; no readable text.',sense='fundamental major advance',variant='inventor successful prototype after failures')
            else:
                tile=dict(label='life multiplanetary',vi='sự sống trên nhiều hành tinh',en='life existing on multiple planets',scene='A clearly hypothetical photorealistic educational space illustration with blue Earth and red Mars both visible, futuristic small greenhouses and a human habitat on Mars in the foreground, landscape composition, no text.',sense='life on multiple planets',variant='hypothetical mars habitat and earth')
            return dict(decision='replace',priority='core',reason='Meaning-first illustration of a compact learning chunk.',mode='single',tiles=[tile])
        if normalize(word.get('phrase','')) in ('rockets don t have to be single use','rockets do not have to be single use'):
            return dict(decision='replace',priority='core',reason='Concrete meaning of single-use versus reusable.',mode='single',tiles=[dict(label='single-use',vi='chỉ dùng một lần',en='designed to be used once',scene='A discarded disposable paper coffee cup beside a durable reusable ceramic mug on a tabletop, a clear horizontal comparison, no text.',sense='intended for one use only',variant='disposable cup beside durable mug')])
        return None
    if need[0]=='return safely':
        tiles=[
            dict(label='return safely',vi='trở về an toàn',en='come back unharmed',scene='A fictional rescued hiker safely back at a trailhead, smiling with visible relief and greeted by a companion, undamaged and safe.',sense='return unharmed',variant='hiker safely reunited at trailhead'),
            dict(label='back to Earth',vi='trở lại Trái Đất',en='back to our planet',scene='A small re-entry capsule approaching the clearly recognizable blue planet Earth from space, with the planet and capsule both visible in a wide composition.',sense='return to planet earth',variant='capsule approaching blue earth from space')]
    else:
        tiles=[
            dict(label='pinpoint',vi='chính xác đến một điểm',en='extremely precise',scene='A single dart tip striking exactly the tiny central bullseye of a dartboard, macro detail, clear target rings and visible dart.',sense='exact precision',variant='dart precisely centered on bullseye'),
            dict(label='perfection',vi='sự hoàn hảo',en='flawless quality',scene='A beautifully finished flawless symmetrical ceramic bowl, smooth uniform glaze and clean even rim, presented alone in a bright studio, entire bowl visible.',sense='flawless quality',variant='flawless symmetrical ceramic bowl')]
    return dict(decision='replace',priority='core',reason='Two independent meaningful components, taught with distinct photographs.',mode='sequence',tiles=tiles)

def landscape(raw):
    if not raw:return False
    try:
        with Image.open(io.BytesIO(raw)) as im:
            return im.width>=im.height and im.width*im.height<=16_000_000
    except (OSError,ValueError,TypeError):return False

def grid(count):
    # All cells retain the sheet's 3:2 landscape ratio.
    if not 1<=count<=9:raise ValueError('Invalid batch count')
    side=1 if count==1 else 2 if count<=4 else 3
    return side,side
