import sys, json, tempfile, urllib.request, zipfile, shutil, re
from pathlib import Path
root=Path(sys.argv[1])
model,action,device=sys.argv[2:5]
dest=root/model
def status(s):
    print(json.dumps(s),flush=True)
if not dest.exists():
    with tempfile.TemporaryDirectory(dir=root) as temp:
        stage=Path(temp)/model
        if model.startswith('vosk'):
            archive=Path(temp)/'model.zip'
            def progress(i,b,n):
                if i%128==0: status(f'دریافت {i*b//1048576} MB')
            urllib.request.urlretrieve('https://alphacephei.com/vosk/models/'+model+'.zip',archive,progress)
            with zipfile.ZipFile(archive) as z: z.extractall(temp)
            if not (stage/'am/final.mdl').exists(): raise ValueError('Incomplete model')
        else:
            import os,time,hashlib
            os.environ['HF_HUB_DISABLE_XET']='1'
            os.environ['HF_HUB_DOWNLOAD_TIMEOUT']='60'
            stage.mkdir()
            repo='Systran/faster-whisper-'+model
            try:
                with urllib.request.urlopen('https://huggingface.co/api/models/'+repo+'?blobs=true',timeout=40) as r: meta=json.load(r)
                for item in meta['siblings']:
                    name=item['rfilename']
                    if name not in ('model.bin','tokenizer.json','config.json','vocabulary.txt','vocabulary.json','preprocessor_config.json'): continue
                    url='https://huggingface.co/'+repo+'/resolve/'+meta['sha']+'/'+name
                    for attempt in range(3):
                        try:
                            digest=hashlib.sha256()
                            with urllib.request.urlopen(url,timeout=60) as response,(stage/name).open('wb') as file:
                                while block:=response.read(1048576):
                                    file.write(block);digest.update(block)
                                    status(f"{name} · {file.tell()*100//item['size']}%")
                                if file.tell()!=item['size'] or ('lfs' in item and digest.hexdigest()!=item['lfs']['sha256']): raise IOError('Incomplete download')
                            break
                        except OSError:
                            if attempt==2: raise
                            time.sleep(1+attempt)
            except Exception:
                status('تلاش مجدد با ابزار دانلود Hugging Face')
                shutil.rmtree(stage)
                from faster_whisper.utils import download_model
                download_model(model,output_dir=str(stage))
            for name in ('tokenizer.json','config.json'):
                json.loads((stage/name).read_text(encoding='utf8'))
            if not (stage/'model.bin').exists(): raise ValueError('Incomplete model')
        stage.rename(dest)
if action=='install': sys.exit()
from faster_whisper.audio import decode_audio
audio=decode_audio(sys.argv[5],sampling_rate=16000)
words=[]
def add(t,a,b):
    a=max(round(a,3),words[-1]['end'] if words else 0)
    b=max(round(b,3),round(a+.001,3))
    if t.strip(): words.append(dict(text=t.strip(),start=a,end=b))
if model.startswith('vosk'):
    import vosk
    rec=vosk.KaldiRecognizer(vosk.Model(str(dest)),16000)
    rec.SetWords(True)
    def collect(raw):
        for w in json.loads(raw).get('result',[]): add(w['word'],w['start'],w['end'])
    for i in range(0,len(audio),16000):
        if rec.AcceptWaveform((audio[i:i+16000]*32767).astype('<i2').tobytes()): collect(rec.Result())
        status(f'{100*i//len(audio)}%')
    collect(rec.FinalResult())
else:
    from faster_whisper import WhisperModel
    engine=WhisperModel(str(dest),device=device,compute_type='int8' if device=='cpu' else 'float16',local_files_only=True)
    segments,_=engine.transcribe(audio,language='fa',word_timestamps=True)
    for s in segments:
        for w in s.words: add(w.word,w.start,w.end)
        status(f'{int(1600000*s.end/len(audio))}%')
groups=[]
for w in words:
    if not groups or w['start']-groups[-1][-1]['end']>.55 or re.search('[.!؟]$',groups[-1][-1]['text']):
        groups.append([])
    groups[-1].append(w)
status(dict(version=1,cues=[dict(words=g,cue_start=g[0]['start'],cue_end=g[-1]['end']) for g in groups]))
