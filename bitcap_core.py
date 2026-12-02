from dataclasses import dataclass, asdict
import re

@dataclass
class Word:
    text: str
    start: float | None = None
    end: float | None = None

@dataclass
class Cue:
    words: list[Word]
    cue_start: float | None = None
    cue_end: float | None = None
    @property
    def text(self): return ' '.join(w.text for w in self.words)
    @property
    def start(self): return self.cue_start if self.cue_start is not None else self.words[0].start
    @property
    def end(self): return self.cue_end if self.cue_end is not None else self.words[-1].end

def parse_time(t):
    match=re.fullmatch(r'(\d{2,}):(\d{2}):(\d{2})[,.](\d{3})',t.strip())
    if not match: raise ValueError('فرمت زمان معتبر نیست.')
    h,m,s,ms=map(int,match.groups())
    if m>=60 or s>=60: raise ValueError('زمان معتبر نیست.')
    return h*3600+m*60+s+ms/1000

def format_time(t):
    if t is None or t<0: raise ValueError('زمان معتبر نیست.')
    ms=round(t*1000); h,ms=divmod(ms,3600000); m,ms=divmod(ms,60000); s,ms=divmod(ms,1000)
    return f'{h:02}:{m:02}:{s:02},{ms:03}'

def parse_srt(content):
    content=content.lstrip('\ufeff').strip()
    if not content: return []
    cues=[]
    for part in re.split(r'\n\s*\n',content.replace('\r\n','\n')):
        lines=part.split('\n')
        if lines and lines[0].strip().isdigit(): lines=lines[1:]
        if len(lines)<2 or '-->' not in lines[0]: raise ValueError('فایل SRT معتبر نیست.')
        a,b=lines[0].split('-->',1); start,end=parse_time(a),parse_time(b.strip().split()[0]); text=' '.join(x.strip() for x in lines[1:]).strip()
        if end<=start or not text: raise ValueError('زمان یا متن زیرنویس معتبر نیست.')
        cues.append(Cue([Word(w) for w in text.split()],start,end))
    return cues

def to_srt(cues):
    out=[]
    for i,c in enumerate(cues,1):
        if not c.words or c.start is None or c.end is None or c.start<0 or c.end<=c.start: raise ValueError('متن و زمان ابتدا و انتهای زیرنویس را بررسی کنید.')
        out.append(f'{i}\n{format_time(c.start)} --> {format_time(c.end)}\n{c.text}')
    return '\n\n'.join(out)+'\n'

def move_boundary(cues,index,direction):
    if direction not in (-1,1) or not 0<=index<len(cues) or not 0<=index+direction<len(cues): raise ValueError('قطعه مجاور وجود ندارد.')
    source=cues[index]; target=cues[index+direction]
    if len(source.words)<=1: raise ValueError('برای انتقال، قطعه باید حداقل دو کلمه داشته باشد.')
    word=source.words[0 if direction==-1 else -1]
    if word.start is None or word.end is None: raise ValueError('زمان کلمات در فایل SRT موجود نیست؛ ابتدا زمان کلمه را وارد کنید.')
    if direction==-1:
        source.words.pop(0); target.words.append(word); target.cue_end=word.end; source.cue_start=word.end
    else:
        source.words.pop(); target.words.insert(0,word); source.cue_end=word.start; target.cue_start=word.start
