from pathlib import Path
import shutil,subprocess
p=Path('android/src/main/assets')
shutil.copytree('editor',p,dirs_exist_ok=True)
from PIL import Image
from fontTools.ttLib import TTFont
icon=p.parent/'res/drawable-nodpi/icon.png'
icon.parent.mkdir(parents=True,exist_ok=True)
Image.open(p/'assets/bitcap.ico').save(icon)
f=TTFont(p/'assets/fa.woff');f.flavor=None;f.save(p/'font.ttf')
js=p/'editor.js'
s=js.read_text().replace('window.chrome?.webview','mobile').replace('token.draggable = true;',"""
        token.onpointermove=e=>{if(e.buttons){const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('.cue');const d=[...rows.children].indexOf(dest)-i;clearPreview();if(dest&&Math.abs(d)==1)previewMove(i,j,d)}};
        token.onpointercancel=clearPreview;
        token.onpointerup=e=>{clearPreview();const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('.cue');const d=[...rows.children].indexOf(dest)-i;if(dest&&Math.abs(d)==1){select(i,j,false);move(d)}};
""").replace('names.forEach((n,i)=>models.add','names.forEach((n,i)=>[0,2,3].includes(i)&&models.add').replace('busy||models.selectedIndex<2','true').replace('بار اول موتور هم دانلود می‌شود.','زمان کلمات Whisper تقریبی است.').replace('CUDA به کتابخانه‌های سازگار نیاز دارد.','').replace('بار اول ابزار رندر دانلود می‌شود.','').replace('در نسخه ویندوز،','').replace('Tahoma","Segoe UI","Arial","Times New Roman','sans-serif","serif","monospace').replace('مشاهده و ذخیره گزارش خطا','گزارش خطا').replace('device.add(new Option("NVIDIA · CUDA","cuda"));','')
js.write_text(Path('android/mobile.js').read_text()+s)
with (p/'editor.css').open('a') as a:a.write(Path('android/mobile.css').read_text())
