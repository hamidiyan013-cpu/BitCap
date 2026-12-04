import tempfile, wave, subprocess, json, pathlib, sys
with tempfile.TemporaryDirectory() as root:
    audio=root+'/test.wav'
    with wave.open(audio,'wb') as f:
        f.setparams((1,2,16000,0,'NONE',''))
        f.writeframes(bytes(64000))
    uv=next(pathlib.Path(sys.argv[1]).rglob('uv.exe'))
    out=subprocess.check_output([str(uv),'run','--no-project','--managed-python','--python','3.11','--with','faster-whisper==1.2.1','--with','vosk==0.3.45','python','speech.py',root,'vosk-model-small-fa-0.42','run','cpu',audio],timeout=180)
    assert json.loads(out.splitlines()[-1])['version']==1
    print('VOSK_OK')

    out=subprocess.check_output([str(uv),'run','--no-project','--managed-python','--python','3.11','--with','faster-whisper==1.2.1','--with','vosk==0.3.45','python','speech.py',root,'tiny','run','cpu',audio],timeout=180)
    assert json.loads(out.splitlines()[-1])['version']==1
    print('WHISPER_OK')
