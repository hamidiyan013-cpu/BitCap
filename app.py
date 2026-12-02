import tkinter as tk
from tkinter import ttk, filedialog, messagebox
import os, json, copy, threading, subprocess, tempfile, shutil, sys
from pathlib import Path
from bitcap_core import Word,Cue,parse_time,format_time,parse_srt,to_srt,move_boundary

BG='#0f0e17'; PANEL='#1c182a'; FG='#f1edff'; PURPLE='#6940f6'; MUTED='#b6accb'
class App(tk.Tk):
    def __init__(self):
        super().__init__(); self.title('BitCap — ویرایش زیرنویس'); self.geometry('1180x740'); self.minsize(850,600); self.configure(bg=BG)
        self.cues=[]; self.history=[]; self.media=''; self.model=''; self.project=''; self.current=None
        self.option_add('*Font','SegoeUI 10'); self.style=ttk.Style(self); self.style.theme_use('clam')
        self.style.configure('Treeview',background=PANEL,foreground=FG,fieldbackground=PANEL,rowheight=32,borderwidth=0)
        self.style.configure('Treeview.Heading',background='#302843',foreground=FG); self.style.map('Treeview',background=[('selected',PURPLE)])
        head=tk.Frame(self,bg=BG); head.pack(fill='x',padx=20,pady=14)
        tk.Label(head,text='BitCap /',font=('Segoe UI',22,'bold'),bg=BG,fg='white').pack(side='left')
        for t,cmd in [('خروجی SRT',self.export_srt),('ذخیره پروژه',self.save_project),('باز کردن پروژه',self.open_project),('ورود SRT',self.import_srt),('ویدیو',self.select_media)]: self.button(head,t,cmd).pack(side='right',padx=4)
        main=tk.Frame(self,bg=BG);main.pack(fill='both',expand=True,padx=20,pady=(0,10))
        left=tk.Frame(main,bg=PANEL,width=340);left.pack(side='left',fill='y',padx=(0,12));left.pack_propagate(False)
        tk.Label(left,text='ویدیو و پردازش',bg=PANEL,fg=FG,font=('Segoe UI',15,'bold')).pack(anchor='e',padx=18,pady=(18,8))
        self.media_label=tk.Label(left,text='هنوز ویدیویی انتخاب نشده',bg=PANEL,fg=MUTED,wraplength=300,justify='right');self.media_label.pack(fill='x',padx=16,pady=8)
        self.button(left,'▶ پخش ویدیو در پنجره جدا',self.play).pack(fill='x',padx=16,pady=5)
        tk.Label(left,text='موتور زیرنویس',bg=PANEL,fg=FG).pack(anchor='e',padx=16,pady=(20,5))
        self.engine=ttk.Combobox(left,values=['Vosk (CPU)','Whisper (CPU)','Whisper (CUDA)'],state='readonly');self.engine.current(0);self.engine.pack(fill='x',padx=16)
        self.button(left,'انتخاب پوشه مدل',self.select_model).pack(fill='x',padx=16,pady=(10,5))
        self.model_label=tk.Label(left,text='مدل انتخاب نشده',bg=PANEL,fg=MUTED,wraplength=300);self.model_label.pack(padx=16)
        self.runbutton=self.button(left,'ساخت زیرنویس',self.transcribe);self.runbutton.pack(fill='x',padx=16,pady=12)
        tk.Label(left,text='برای Whisper کتابخانه faster-whisper و برای Vosk کتابخانه vosk را جداگانه نصب کنید. مدل همراه برنامه نیست.',bg=PANEL,fg=MUTED,wraplength=300,justify='right').pack(padx=16,pady=10)
        right=tk.Frame(main,bg=BG);right.pack(side='left',fill='both',expand=True)
        tk.Label(right,text='ویرایش زیرنویس',bg=BG,fg=FG,font=('Segoe UI',17,'bold')).pack(anchor='e',pady=(0,8))
        self.tree=ttk.Treeview(right,columns=('start','end','text'),show='headings',selectmode='browse');
        for col,label,width in [('start','شروع',100),('end','پایان',100),('text','متن زیرنویس',450)]: self.tree.heading(col,text=label);self.tree.column(col,width=width,anchor='e' if col=='text' else 'center')
        self.tree.pack(fill='both',expand=True);self.tree.bind('<<TreeviewSelect>>',self.select_cue)
        editor=tk.Frame(right,bg=PANEL);editor.pack(fill='x',pady=(10,0))
        tk.Label(editor,text='متن قطعه انتخاب‌شده',bg=PANEL,fg=FG).pack(anchor='e',padx=12,pady=(10,2))
        self.text=tk.Entry(editor,justify='right',bg='#282139',fg=FG,insertbackground='white',relief='flat');self.text.pack(fill='x',padx=12,ipady=8)
        row=tk.Frame(editor,bg=PANEL);row.pack(fill='x',padx=12,pady=10)
        self.start=tk.Entry(row,width=15,justify='center');self.start.pack(side='left',padx=3)
        tk.Label(row,text='شروع',bg=PANEL,fg=FG).pack(side='left');self.end=tk.Entry(row,width=15,justify='center');self.end.pack(side='left',padx=3);tk.Label(row,text='پایان',bg=PANEL,fg=FG).pack(side='left')
        self.button(row,'ثبت تغییرات',self.update_cue).pack(side='right',padx=3);self.button(row,'بازگردانی',self.undo).pack(side='right',padx=3)
        row2=tk.Frame(editor,bg=PANEL);row2.pack(fill='x',padx=12,pady=(0,8));self.button(row2,'انتقال آخرین کلمه به بعدی',lambda:self.move(1)).pack(side='right',padx=3);self.button(row2,'انتقال اولین کلمه به قبلی',lambda:self.move(-1)).pack(side='right',padx=3)
        tk.Label(editor,text='جابجایی خودکار به زمان کلمه نیاز دارد؛ SRT معمولی زمان کلمه‌ای ندارد.',bg=PANEL,fg=MUTED).pack(anchor='e',padx=12,pady=(0,8))
        self.status=tk.StringVar(value='آماده — فایل SRT را وارد کنید یا مدل را انتخاب کنید.');tk.Label(self,textvariable=self.status,bg=BG,fg=MUTED,anchor='e').pack(fill='x',padx=20,pady=(0,10))
        self.bind('<Control-s>',lambda e:self.save_project());self.bind('<Control-z>',lambda e:self.undo())
    def button(self,parent,text,cmd): return tk.Button(parent,text=text,command=cmd,bg=PURPLE,fg='white',activebackground='#8e70ff',activeforeground='white',relief='flat',padx=10,pady=6,cursor='hand2')
    def select_media(self):
        p=filedialog.askopenfilename(filetypes=[('Media','*.mp4 *.mov *.mkv *.webm *.wav *.mp3 *.m4a'),('All','*.*')]);
        if p:self.media=p;self.media_label.config(text=os.path.basename(p))
    def select_model(self):
        p=filedialog.askdirectory(title='پوشه مدل را انتخاب کنید')
        if p:self.model=p;self.model_label.config(text=p)
    def play(self):
        if not self.media: return messagebox.showinfo('BitCap','ابتدا ویدیو را انتخاب کنید.')
        try:
            if sys.platform=='win32': os.startfile(self.media)
            else: subprocess.Popen(['xdg-open',self.media])
        except OSError as e:messagebox.showerror('خطا',str(e))
    def refresh(self,index=None):
        self.tree.delete(*self.tree.get_children())
        for i,c in enumerate(self.cues): self.tree.insert('', 'end',iid=str(i),values=(format_time(c.start),format_time(c.end),c.text))
        if index is not None and 0<=index<len(self.cues): self.tree.selection_set(str(index));self.tree.see(str(index));self.select_cue()
        else:self.current=None
    def select_cue(self,event=None):
        sel=self.tree.selection()
        if not sel:return
        self.current=int(sel[0]);c=self.cues[self.current]
        for widget,value in [(self.text,c.text),(self.start,format_time(c.start)),(self.end,format_time(c.end))]: widget.delete(0,'end');widget.insert(0,value)
    def snapshot(self):self.history.append(copy.deepcopy(self.cues));self.history=self.history[-30:]
    def undo(self):
        if self.history:self.cues=self.history.pop();self.refresh(min(self.current or 0,len(self.cues)-1))
    def update_cue(self):
        if self.current is None:return
        try:
            a,b=parse_time(self.start.get()),parse_time(self.end.get()); text=self.text.get().strip()
            if not text or b<=a:raise ValueError('متن و زمان ابتدا و انتها را بررسی کنید.')
            c=self.cues[self.current]; old=[w.text for w in c.words];new=text.split();self.snapshot()
            # Preserve alignment only for one-to-one spelling edits.
            c.words=[Word(t,w.start,w.end) for t,w in zip(new,c.words)] if len(old)==len(new) else [Word(t) for t in new]
            c.cue_start=a;c.cue_end=b;self.refresh(self.current)
            if len(old)!=len(new):self.status.set('تعداد کلمات تغییر کرد؛ زمان کلمات این قطعه نیاز به هم‌ترازی مجدد دارد.')
        except ValueError as e:messagebox.showerror('خطا',str(e))
    def move(self,d):
        if self.current is None:return
        try:self.snapshot();move_boundary(self.cues,self.current,d);self.refresh(self.current);self.status.set('کلمه با حفظ زمان منتقل شد.')
        except ValueError as e:
            if self.history:self.history.pop()
            messagebox.showinfo('انتقال کلمه',str(e))
    def import_srt(self):
        p=filedialog.askopenfilename(filetypes=[('SubRip','*.srt')]);
        if not p:return
        try:
            with open(p,encoding='utf-8-sig') as f:cues=parse_srt(f.read())
            self.snapshot();self.cues=cues;self.refresh(0);self.status.set('زیرنویس وارد شد؛ زمان تک‌کلمه‌ای در SRT وجود ندارد.')
        except (OSError,UnicodeError,ValueError) as e:messagebox.showerror('خطا در ورود',str(e))
    def export_srt(self):
        if not self.cues:return messagebox.showinfo('BitCap','زیرنویسی برای خروجی وجود ندارد.')
        try:data=to_srt(self.cues)
        except ValueError as e:return messagebox.showerror('خطا',str(e))
        p=filedialog.asksaveasfilename(defaultextension='.srt',filetypes=[('SubRip','*.srt')]);
        if p:
            try:Path(p).write_text(data,encoding='utf-8-sig');self.status.set('فایل SRT ذخیره شد.')
            except OSError as e:messagebox.showerror('خطا',str(e))
    def save_project(self):
        p=filedialog.asksaveasfilename(defaultextension='.bitcap',filetypes=[('BitCap project','*.bitcap')]);
        if not p:return
        try:
            from dataclasses import asdict
            Path(p).write_text(json.dumps({'version':1,'media':self.media,'cues':[asdict(c) for c in self.cues]},ensure_ascii=False,indent=2),encoding='utf-8');self.status.set('پروژه ذخیره شد.')
        except OSError as e:messagebox.showerror('خطا',str(e))
    def open_project(self):
        p=filedialog.askopenfilename(filetypes=[('BitCap project','*.bitcap')]);
        if not p:return
        try:
            d=json.loads(Path(p).read_text(encoding='utf-8'))
            if d.get('version')!=1:raise ValueError('نسخه پروژه پشتیبانی نمی‌شود.')
            cues=[Cue([Word(**w) for w in c['words']],c.get('cue_start'),c.get('cue_end')) for c in d['cues']];to_srt(cues) if cues else None
            self.snapshot();self.cues=cues;self.media=d.get('media','');self.media_label.config(text=os.path.basename(self.media) if self.media else 'ویدیویی انتخاب نشده');self.refresh(0);self.status.set('پروژه باز شد.')
        except (ValueError,KeyError,TypeError,OSError) as e:messagebox.showerror('خطا',str(e))
    def transcribe(self):
        if not self.media or not self.model:return messagebox.showinfo('BitCap','ابتدا فایل و پوشه مدل را انتخاب کنید.')
        self.runbutton.config(state='disabled');self.status.set('در حال پردازش؛ لطفاً صبر کنید...');media=self.media;model=self.model;engine=self.engine.get()
        def work():
            try:
                if engine.startswith('Vosk'):
                    import vosk,wave
                    if not shutil.which('ffmpeg'):raise RuntimeError('FFmpeg در PATH پیدا نشد.')
                    with tempfile.TemporaryDirectory() as tmp:
                        wav=os.path.join(tmp,'audio.wav');subprocess.run(['ffmpeg','-v','error','-y','-i',media,'-ac','1','-ar','16000',wav],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
                        rec=vosk.KaldiRecognizer(vosk.Model(model),16000);rec.SetWords(True);words=[]
                        with wave.open(wav,'rb') as f:
                            while chunk:=f.readframes(4000):
                                if rec.AcceptWaveform(chunk):words.extend(json.loads(rec.Result()).get('result',[]))
                            words.extend(json.loads(rec.FinalResult()).get('result',[]))
                        ws=[Word(w['word'],w['start'],w['end']) for w in words]
                else:
                    from faster_whisper import WhisperModel
                    device='cuda' if 'CUDA' in engine else 'cpu';m=WhisperModel(model,device=device,compute_type='float16' if device=='cuda' else 'int8',local_files_only=True)
                    segments,_=m.transcribe(media,language='fa',word_timestamps=True);ws=[Word(w.word.strip(),w.start,w.end) for s in segments for w in (s.words or []) if w.word.strip()]
                cues=[Cue(ws[i:i+5]) for i in range(0,len(ws),5)]
                if not cues:raise ValueError('گفتاری شناسایی نشد.')
                self.after(0,lambda:self.finish(cues,None))
            except Exception as ex:
                msg=str(ex);self.after(0,lambda:self.finish(None,msg))
        threading.Thread(target=work,daemon=True).start()
    def finish(self,cues,error):
        self.runbutton.config(state='normal')
        if error:self.status.set('پردازش انجام نشد.');messagebox.showerror('خطای پردازش',error)
        else:self.snapshot();self.cues=cues;self.refresh(0);self.status.set('پردازش انجام شد؛ متن و زمان‌ها را بازبینی کنید.')
if __name__=='__main__':App().mainloop()
