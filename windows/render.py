import json, subprocess as sp, sys, tempfile
from pathlib import Path
import imageio_ffmpeg
from fontTools.ttLib import TTFont

ff=imageio_ffmpeg.get_ffmpeg_exe()
def stamp(t):
    n=round(t*100)
    return f'{n//360000}:{n//6000%60:02}:{n//100%60:02}.{n%100:02}'

def render(source,out,d,work):
    w,h=d['w'],d['h']
    font=d.get('font')
    if font not in ('Arial','Tahoma','Times New Roman','Segoe UI'):
        font='Noto Sans Arabic'
        path=Path(__file__).with_name('fa.woff')
        if not path.exists(): path=Path(__file__).resolve().parents[1]/'editor/assets/fa.woff'
        f=TTFont(path)
        f.flavor=None
        (work/'fonts').mkdir()
        f.save(work/'fonts/font.ttf')
    size=max(12,round(min(w,h)*.074))
    glass=d['style']!='plain'
    color='&H00FFB6D7' if d['style']=='violet' else '&H00FFFFFF'
    script=f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
ScaledBorderAndShadow: yes
WrapStyle: 0
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font},{size},{color},&H00FFFFFF,&H30000000,&H33160F12,-1,0,0,0,100,100,0,0,{4 if glass else 1},{size*.025},{size*(.18 if glass else .04)},2,{w//14},{w//14},{h//18},1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    with (work/'captions.ass').open('w',encoding='utf8') as file:
        file.write(script)
        for a,b,t in d['rows']:
            t=t.replace('\\','\\\u2060').replace('{',r'\{').replace('}',r'\}').replace('\r','').replace('\n',r'\N')
            file.write(f'Dialogue: 0,{stamp(a)},{stamp(b)},Default,,0,0,0,,{t}\n')
    vf='pad=ceil(iw/2)*2:ceil(ih/2)*2,ass=captions.ass:shaping=complex'
    if font=='Noto Sans Arabic': vf+=':fontsdir=fonts'
    sp.run([ff,'-nostdin','-v','error','-xerror','-n','-progress','pipe:1','-protocol_whitelist','file','-i',source,'-map','0:V:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',out],cwd=work,check=True)

if sys.argv[1]=='--test':
    with tempfile.TemporaryDirectory() as folder:
        work=Path(folder)
        src,out=work/'ورودی.mp4',work/'out.mp4'
        sp.run([ff,'-v','error','-f','lavfi','-i','color=black:s=360x640:r=10','-f','lavfi','-i','sine','-t','2',src],check=True)
        render(src,out,dict(w=360,h=640,style='glass',rows=[[.5,1.5,'سلام به دنیا']]),work)
        for t in ('0.2','1','1.8'):
            frame=sp.check_output([ff,'-v','error','-ss',t,'-i',out,'-frames:v','1','-pix_fmt','gray','-f','rawvideo','-'])
            assert len(frame)==360*640 and (max(frame)>150)==(t=='1')
        assert any(sp.check_output([ff,'-v','error','-i',out,'-vn','-f','s16le','-']))
        print('RENDER_OK')
else:
    source,out,doc=sys.argv[1:]
    render(source,out,json.loads(Path(doc).read_text(encoding='utf-8-sig')),Path(doc).parent)
