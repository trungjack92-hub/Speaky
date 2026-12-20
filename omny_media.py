"""Public Omny episode URLs and bounded MPEG Layer III clipping (no ffmpeg dependency)."""
import re
import time
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin
import requests

_PAGE_HOSTS = {'omny.fm', 'www.omny.fm'}
_AUDIO_HOSTS = {'traffic.omny.fm', 'www.omnycontent.com', 'omnycontent.com', 'media.omny.fm', 'audio.omny.fm'}
_UUID = r'[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'
_AUDIO_PATH = re.compile(r'/d/clips/' + _UUID + '/' + _UUID + '/' + _UUID + r'/audio\.mp3', re.I)

class OmnyError(ValueError):
    pass

def episode_url(url):
    """Canonical public episode path, never a user-supplied media destination."""
    try:
        p = urlsplit(url.strip())
        if p.scheme != 'https' or p.hostname not in _PAGE_HOSTS or p.username or p.password or p.port is not None:
            return None
        match = re.fullmatch(r'/shows/([a-zA-Z0-9_-]{1,180})/([a-zA-Z0-9_-]{1,240})/?', p.path)
        if not match or match.group(2) in ('playlists','clips','about'):
            return None
        return 'https://omny.fm/shows/' + '/'.join(match.groups())
    except (ValueError, AttributeError):
        return None

def public_mp3_url(href):
    # The public Download audio link can be wrapped by Podscribe's analytics URL.
    # Use the expressly embedded Omny origin only, with an exact clip path.
    try:
        p = urlsplit(href)
        if p.scheme != 'https' or p.port is not None or p.username or p.password:
            return None
        host, path = p.hostname, p.path
        if host == 'pdst.fm' and path.startswith('/e/traffic.omny.fm/'):
            host, path = 'traffic.omny.fm', path[len('/e/traffic.omny.fm'):]
        if host not in _AUDIO_HOSTS or not _AUDIO_PATH.fullmatch(path):
            return None
        return 'https://' + host + path
    except (ValueError, AttributeError):
        return None

class _EpisodeHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.audio, self.title = None, ''
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta':
            if a.get('property') == 'og:title':
                self.title = (a.get('content') or '')[:300]
            if a.get('property') in ('og:audio','og:audio:url','og:audio:secure_url') and not self.audio:
                self.audio = public_mp3_url(a.get('content') or '')
        if not self.audio and (tag in ('audio','source') or (tag=='a' and ('download' in a or 'download audio' in (a.get('title') or '').lower()))):
            self.audio = public_mp3_url(a.get('href') or a.get('src') or '')

def parse_episode(html, canonical):
    parser=_EpisodeHTML()
    parser.feed(html)
    if not parser.audio:
        raise OmnyError('Omny.fm episode has no supported public MP3 download link.')
    return {'media_source':'omny','media_url':canonical,'media_title':parser.title or 'Omny.fm podcast','audio_url':parser.audio,'timeline_source':'omny_audio'}

def _approved_redirect_host(host):
    """Only Omny's own delivery domains and Triton's dedicated podcast CDN.
    The caller must already have started at a verified public Omny MP3 URL.
    Do not allow arbitrary shared CDN domains such as cloudfront.net.
    """
    if not isinstance(host,str) or not re.fullmatch(r'[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?',host):
        return False
    return host in _AUDIO_HOSTS or any(
        host.endswith('.'+suffix) and host!=suffix
        for suffix in ('omny.fm','omnycontent.com','mc.tritondigital.com')
    )

def _safe_get(url, allowed, *, media_redirects=False):
    # Validate the starting host and EVERY redirect, never automatic redirects.
    deadline=time.monotonic()+55
    for hop in range(8):
        host=None
        try:
            p=urlsplit(url)
            host=p.hostname
            allowed_host=host in allowed or (hop>0 and media_redirects and _approved_redirect_host(host))
            if p.scheme!='https' or not allowed_host or p.port not in (None,443) or p.username or p.password:
                raise ValueError('host')
        except ValueError:
            # Report only a sanitized domain; never expose signed URL queries or credentials.
            label=host if isinstance(host,str) and re.fullmatch(r'[a-zA-Z0-9.-]{1,253}',host) else 'invalid destination'
            print(f'[Omny] Blocked redirect host: {label}',flush=True)
            raise OmnyError(f'Omny.fm redirected outside supported public hosts: {label}') from None
        if time.monotonic()>deadline:
            raise OmnyError('Omny.fm media redirects exceeded the time limit.')
        r=requests.get(url,stream=True,allow_redirects=False,timeout=(8,15),headers={'User-Agent':'Speaky/1.0','Accept-Encoding':'identity'})
        if r.status_code in (301,302,303,307,308):
            location=r.headers.get('Location','')
            r.close()
            if not location:
                raise OmnyError('Omny.fm redirect did not provide a location.')
            url=urljoin(url,location)
            continue
        if r.status_code!=200:
            r.close()
            raise OmnyError(f'Omny.fm returned HTTP {r.status_code}.')
        return r
    raise OmnyError('Too many Omny.fm redirects.')

def load_episode(canonical):
    if episode_url(canonical)!=canonical:
        raise OmnyError('Use a public HTTPS Omny.fm episode link.')
    with _safe_get(canonical,_PAGE_HOSTS) as r:
        data=bytearray()
        expiry=time.monotonic()+30
        for chunk in r.iter_content(65536):
            data.extend(chunk)
            if len(data)>2_000_000 or time.monotonic()>expiry:
                raise OmnyError('Omny.fm episode metadata exceeded the permitted limit.')
    return parse_episode(data.decode('utf-8','replace'),canonical)

def _frame_header(data):
    if len(data)<4:
        return None
    h=int.from_bytes(data[:4],'big')
    if h & 0xffe00000 != 0xffe00000:
        return None
    version=(h>>19)&3
    layer=(h>>17)&3
    bitrate=(h>>12)&15
    sample=(h>>10)&3
    if version==1 or layer!=1 or bitrate in (0,15) or sample==3:
        return None
    v1=version==3
    rates=(0,32,40,48,56,64,80,96,112,128,160,192,224,256,320) if v1 else (0,8,16,24,32,40,48,56,64,80,96,112,128,144,160)
    sr=(44100,48000,32000)[sample]//(1 if v1 else 2 if version==2 else 4)
    length=(144000 if v1 else 72000)*rates[bitrate]//sr+((h>>9)&1)
    duration=(1152 if v1 else 576)/sr
    mono=((h>>6)&3)==3
    xing_offset=4+(0 if (h>>16)&1 else 2)+(17 if mono else 32) if v1 else 4+(0 if (h>>16)&1 else 2)+(9 if mono else 17)
    return length,duration,xing_offset

class _Reader:
    def __init__(self,chunks,max_bytes=80_000_000):
        self.chunks=iter(chunks)
        self.buf=bytearray()
        self.count=0
        self.max_bytes=max_bytes
        self.deadline=time.monotonic()+80
    def peek(self,n):
        while len(self.buf)<n:
            if time.monotonic()>self.deadline:
                raise OmnyError('Podcast download exceeded the time limit.')
            chunk=next(self.chunks,None)
            if chunk is None:
                break
            self.count+=len(chunk)
            if self.count>self.max_bytes:
                raise OmnyError('Podcast segment exceeds the download limit; choose an earlier clip.')
            self.buf.extend(chunk)
        return bytes(self.buf[:n])
    def take(self,n):
        value=self.peek(n)
        del self.buf[:len(value)]
        return value

def extract_mp3(chunks,start,end,*,measure_only=False):
    """Copy only frames intersecting the interval; no entire-episode AI upload.
    Frame boundary alignment is approximate (usually within tens of milliseconds).
    """
    if not measure_only and (not isinstance(start,(int,float)) or not isinstance(end,(int,float)) or not (0<=start<end and end-start<=120.05)):
        raise OmnyError('Choose a valid podcast segment of at most 120 seconds.')
    r=_Reader(chunks)
    head=r.peek(10)
    if len(head)==10 and head[:3]==b'ID3':
        if any(x&128 for x in head[6:10]):
            raise OmnyError('Invalid podcast ID3 tag.')
        size=0
        for x in head[6:10]:
            size=(size<<7)|x
        size+=10+(10 if head[3]==4 and head[5]&16 else 0)
        if size>2_000_000 or len(r.take(size))!=size:
            raise OmnyError('Podcast ID3 tag too large or incomplete.')
    # Search only a bounded prefix for frame sync; verify consecutive headers.
    for _ in range(65536):
        h=_frame_header(r.peek(4))
        if h:
            probe=r.peek(h[0]+4)
            if len(probe)>=h[0]+4 and _frame_header(probe[h[0]:]):
                break
        if not r.take(1):
            raise OmnyError('Omny.fm did not provide a valid MPEG Layer III stream.')
    else:
        raise OmnyError('MP3 frame sync not found.')
    clock=0.0
    out=bytearray()
    first=True
    while measure_only or clock < end:
        header=_frame_header(r.peek(4))
        if not header:
            if r.peek(3) in (b'',b'TAG') or len(r.peek(4))<4:
                break
            raise OmnyError('Podcast MP3 stream has unsupported or damaged frames.')
        length,duration,xing=header
        frame=r.take(length)
        if len(frame)!=length:
            break
        # Remove stale whole-file duration/seek-table metadata from the new clip.
        if first:
            first=False
            if frame[xing:xing+4] in (b'Xing',b'Info') or frame[36:40]==b'VBRI':
                continue
        next_clock=clock+duration
        if not measure_only and next_clock>start and clock<end:
            out.extend(frame)
        clock=next_clock
        if len(out)>8_000_000:
            raise OmnyError('Selected audio clip exceeds the upload limit.')
    if measure_only:
        if clock<=0:raise OmnyError('Podcast has no usable MP3 frames.')
        return clock
    if not out or clock<end-1.1:
        raise OmnyError('Podcast ended before the selected segment; adjust the end time.')
    return bytes(out)

def fetch_clip(audio_url,start,end):
    if public_mp3_url(audio_url)!=audio_url:
        raise OmnyError('Unsupported public Omny audio URL.')
    with _safe_get(audio_url,_AUDIO_HOSTS,media_redirects=True) as r:
        return extract_mp3(r.iter_content(65536),start,end)

def clip_saved_audio(data,start,end):
    return extract_mp3((data[i:i+65536] for i in range(0,len(data),65536)),start,end)

def fetch_duration(audio_url):
    """Bounded fallback if the browser cannot read remote audio metadata."""
    if public_mp3_url(audio_url)!=audio_url:
        raise OmnyError('Unsupported public Omny audio URL.')
    with _safe_get(audio_url,_AUDIO_HOSTS,media_redirects=True) as r:
        return extract_mp3(r.iter_content(65536),0,0,measure_only=True)
