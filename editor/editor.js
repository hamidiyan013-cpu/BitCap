"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const C = CaptionCore,
    video = $("video"),
    dialog = $("#dialog");
  const fa = value => Number(value).toLocaleString("fa-IR");
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function icon(el, name) {
    el.replaceChildren();
    const ns = "http://www.w3.org/2000/svg",
      svg = document.createElementNS(ns, "svg");
    for (const [key, val] of Object.entries({
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true"
    })) svg.setAttribute(key, val);
    for (const [tag, attrs] of icons[name]) {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      svg.append(node);
    }
    el.append(svg);
  }
  all("[data-icon]").forEach(el => {
    icon(el, el.dataset.icon);
    if (el.title) el.setAttribute("aria-label", el.title);
  });
  const texts = ["هر ایده‌ی بزرگ، با یک سؤال ساده آغاز می‌شود.", "جستجو، یادگیری و تجربه، مسیر رشد خلاقیت را می‌سازند.", "خلاقیت، راهی برای دیدن جهان از زاویه‌ای تازه است.", "و این نگاه تازه، می‌تواند به ایده‌هایی واقعی و اثرگذار تبدیل شود."];
  const limits = [0, 6, 12, 22.5, 32];
  function demo() {
    return {
      version: 1,
      title: "پروژه مستند خلاقیت",
      demo: true,
      media: "",
      duration: 32,
      style: "glass",
      cues: texts.map((s, i) => {
        const words = s.split(" "),
          start = limits[i],
          end = limits[i + 1],
          at = j => Math.round((start + (end - start) * j / words.length) * 1000) / 1000;
        return {
          cue_start: start,
          cue_end: end,
          words: words.map((text, j) => ({
            text,
            start: at(j),
            end: at(j + 1)
          }))
        };
      })
    };
  }
  let project = demo(),
    selected = 2,
    word = 3,
    time = 12.36,
    playing = false,
    speed = 1,
    volume = .8,
    muted = false,
    showCC = true,
    showWave = true,
    peaks = demoWave;
  let mediaUrl = "",
    mediaVersion = 0,
    mediaLength = 0,
    lastFrame = 0,
    raf = 0,
    importMode = "new",
    dirty = false,
    undo = [],
    redo = [],
    toastTimer,
    mediaPending = false;
  const duration = () => Math.max(.1, mediaLength, project.duration || 0, project.cues.reduce((m, c) => Math.max(m, c.cue_end), 0));
  let total = duration(),
    dragging = null;
  function notify(text) {
    const n = $("#toast");
    n.textContent = text;
    n.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => n.hidden = true, 3400);
  }
  function history() {
    undo.push({
      project: C.clone(project),
      selected,
      word,
      time
    });
    if (undo.length > 40) undo.shift();
    redo = [];
    dirty = true;
  }
  function restore(from, to) {
    if (!from.length) return;
    pause();
    to.push({
      project: C.clone(project),
      selected,
      word,
      time
    });
    const snapshot = from.pop();
    // Media handles are session-local. Undo only the edited document.
    const {
      media,
      duration: mediaDuration
    } = project;
    project = {
      ...snapshot.project,
      media,
      duration: mediaDuration
    };
    selected = snapshot.selected;
    word = snapshot.word;
    dirty = true;
    render();
    seek(snapshot.time, false);
  }
  function activeCue(t) {
    return project.cues.findIndex(c => t >= c.cue_start && t < c.cue_end);
  }
  function updateTime() {
    if (zoom.value>1){const x=tracks.clientWidth*time/total;if(x<viewport.scrollLeft||x>viewport.scrollLeft+viewport.clientWidth)viewport.scrollLeft=x-viewport.clientWidth/2;}
    const active = activeCue(time);
    const overlay = $("#overlay");
    overlay.textContent = showCC && active >= 0 ? C.plain(project.cues[active]) : "";
    overlay.className = project.style === "plain" ? "clear" : project.style === "violet" ? "tint" : "";
    for (const el of all(".clock")) {
      const now = make("strong", null, C.timestamp(time));
      el.replaceChildren(now, document.createTextNode("  /  " + C.timestamp(total)));
    }
    const cursor = $("#cursor");
    cursor.style.left = 2.45 + 96.05 * time / total + "%";
    cursor.setAttribute("aria-valuenow", time.toFixed(2));
    cursor.setAttribute("aria-valuemax", total);
    cursor.setAttribute("aria-valuetext", C.timestamp(time));
  }
  function select(ci, wi = 0, jump = true) {
    const cue = project.cues[ci];
    if (!cue) return;
    selected = ci;
    word = Math.max(0, Math.min(wi, cue.words.length - 1));
    if (jump) {
      pause();
      seek(cue.cue_start, false);
    }
    renderCues();
    updateTime();
    $("#cues .selected")?.scrollIntoView({
      block: "nearest"
    });
  }
  function seek(t, follow = true) {
    time = Math.max(0, Math.min(total, Number(t) || 0));
    if (mediaUrl && Number.isFinite(video.duration)) video.currentTime = Math.min(time, video.duration);
    if (follow) {
      const i = activeCue(time);
      if (i >= 0 && i !== selected) {
        selected = i;
        word = 0;
        renderCues();
      }
    }
    updateTime();
  }
  function renderCues() {
    const rows = $("#cues"),
      clips = $("#clips");
    rows.replaceChildren();
    clips.replaceChildren();
    $("#count").textContent = fa(project.cues.length) + " زیرنویس";
    const selectedCue = project.cues[selected];
    $("#selected-word").textContent = selectedCue?.words[word]?.text || "کلمه‌ای انتخاب نشده";
    $('[data-act="edit-cue"]').disabled = !selectedCue;
    $("#transfer-help").textContent = selectedCue
      ? "کلمه و واژه‌های بین آن و لبهٔ زیرنویس منتقل می‌شوند."
      : "ابتدا یک زیرنویس انتخاب کنید.";
    project.cues.forEach((cue, i) => {
      const row = make("div", "cue" + (i === selected ? " selected" : ""));
      row.tabIndex = 0;
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "زیرنویس " + fa(i + 1));
      const number = make("span", "num", fa(i + 1)),
        words = make("div", "words");
      cue.words.forEach((w, j) => {
        const token = make("span", "word" + (i === selected && j === word ? " chosen" : ""), w.text);
        token.dataset.word = j;
        token.draggable = true;
        token.ondragstart = e => {
          pause();
          dragging = {
            ci: i,
            wi: j
          };
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", w.text);
        };
        token.ondragend = () => {
          dragging = null;
          clearPreview();
        };
        words.append(token, document.createTextNode(" "));
        if (project.demo && C.plain(cue) === texts[i] && j === [2, 3, 4, 4][i]) words.append(make("br"));
      });
      const range = make("span", "times", C.timestamp(cue.cue_start) + "   –   " + C.timestamp(cue.cue_end));
      row.append(number, words, range);
      row.onclick = e => {
        const j = Number(e.target.closest("[data-word]")?.dataset.word || 0);
        select(i, j, i !== selected);
      };
      row.onkeydown = e => {
        if (e.key === "Enter") {
          e.preventDefault();
          select(i, 0);
          openEdit();
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          select(i, word + (e.key === "ArrowLeft" ? 1 : -1), false);
          $("#cues .selected").focus();
        }
      };
      row.ondblclick = () => openEdit();
      row.ondragover = e => {
        if (!dragging || Math.abs(i - dragging.ci) !== 1) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        previewMove(dragging.ci, dragging.wi, i - dragging.ci);
      };
      row.ondragleave = e => {
        if (!row.contains(e.relatedTarget)) clearPreview();
      };
      row.ondrop = e => {
        if (!dragging || Math.abs(i - dragging.ci) !== 1) return;
        e.preventDefault();
        const {
          ci,
          wi
        } = dragging;
        dragging = null;
        clearPreview();
        select(ci, wi, false);
        move(i - ci);
      };
      rows.append(row);
      const clip = make("button", "clip" + (i === selected ? " active" : ""));
      clip.dir = "rtl";
      clip.title = C.plain(cue);
      const label = make("span");
      if (project.demo && clip.title === texts[i]) {
        const cut = [3, 4, 5, 5][i];
        label.append(document.createTextNode(cue.words.slice(0, cut).map(w => w.text).join(" ")), make("br"), document.createTextNode(cue.words.slice(cut).map(w => w.text).join(" ")));
      } else label.textContent = clip.title;
      clip.append(label);
      clip.style.left = 100 * cue.cue_start / total + "%";
      clip.style.width = "max(2px,calc(" + 100 * (cue.cue_end - cue.cue_start) / total + "% - 4px))";
      clip.onclick = () => select(i);
      clips.append(clip);
    });
    const current = project.cues[selected];
    if (current) {
      for (const [act, from, to] of [["move-prev", 0, word + 1], ["move-next", word, current.words.length]]) {
        const button = document.querySelector('[data-act="' + act + '"]');
        button.title = "انتقال «" + current.words.slice(from, to).map(w => w.text).join(" ") + "» با حفظ ترتیب گفتار";
      }
    }
    if (!project.cues.length) {
      const p = make("p", "notice", "برای شروع، فایل SRT وارد کنید یا اولین زیرنویس را بسازید.");
      rows.append(p, actionButton("وارد کردن SRT", () => pick("srtFile")), actionButton("زیرنویس جدید", () => openEdit(true)));
    }
    for (const [act, disabled] of [["move-prev", selected <= 0], ["move-next", selected < 0 || selected >= project.cues.length - 1], ["undo", !undo.length], ["redo", !redo.length]]) document.querySelector('[data-act="' + act + '"]').disabled = disabled;
  }
  function clearPreview() {
    all(".transfer").forEach(el => el.classList.remove("transfer"));
    all(".destination").forEach(el => el.classList.remove("destination"));
  }
  function previewMove(ci, wi, direction) {
    clearPreview();
    const rows = $("#cues").children;
    if (!rows[ci] || !rows[ci + direction]) return;
    rows[ci + direction].classList.add("destination");
    rows[ci].querySelectorAll(".word").forEach((el, j) => {
      if (direction < 0 ? j <= wi : j >= wi) el.classList.add("transfer");
    });
  }
  for (const [act, step] of [["move-prev", -1], ["move-next", 1]]) {
    const button = $('[data-act="' + act + '"]');
    button.onmouseenter = button.onfocus = () => {
      if (!button.disabled) previewMove(selected, word, step);
    };
    button.onmouseleave = button.onblur = clearPreview;
  }
  function ruler() {
    const el = $("#ruler");
    el.replaceChildren();
    const target = total / Math.max(2, el.clientWidth / 72);
    const power = 10 ** Math.floor(Math.log10(target));
    const step = ([1, 2, 5, 10].find(n => n * power >= target * .94) || 10) * power;
    for (let n = 0; n * step / 4 <= total + .0001; n++) {
      const t = n * step / 4,
        major = n % 4 === 0,
        tick = make("i", "tick" + (major ? " major" : ""));
      tick.style.left = t / total * 100 + "%";
      if (major) tick.append(make("span", null, C.timestamp(t).split(".")[0]));
      el.append(tick);
    }
  }
  function drawWave() {
    const canvas = $("#wave"),
      rect = canvas.getBoundingClientRect(),
      scale = Math.min(devicePixelRatio || 1, 2, 15000/rect.width);
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    const ctx = canvas.getContext("2d"),
      w = rect.width,
      h = rect.height;
    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, w, h);
    if (!showWave) return;
    const mid = h * .51;
    ctx.fillStyle = "#78618c";
    ctx.fillRect(0, mid, w, 1);
    if (!peaks?.length) return;
    const left = project.demo ? 0 : w * .0245,
      width = project.demo ? w : w * .9605 * Math.min(1, mediaLength / total);
    const layers = [[.91, "#7045b2"], [.64, "#8955ce"], [.34, "#b18ae9"]];
    for (const [gain, color] of layers) {
      ctx.beginPath();
      const point = (x, side) => {
        const i = Math.min(peaks.length - 1, Math.floor(x / width * (peaks.length - 1)));
        return mid + side * peaks[i] * gain * h * .49;
      };
      ctx.moveTo(left, mid);
      for (let x = 0; x <= width; x += 2) ctx.lineTo(left + x, point(x, -1));
      for (let x = Math.floor(width); x >= 0; x -= 2) ctx.lineTo(left + x, point(x, 1));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = gain > .8 ? 7 : 0;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  function render() {
    $("#overlay").style.fontFamily=project.font||"";
    total = duration();
    $(".project-name").textContent = project.title;
    document.title = project.title + " • BitCap";
    $("#demo-label").hidden = !project.demo || !!mediaUrl;
    $(".poster").hidden = !project.demo || !!mediaUrl;
    video.hidden = !mediaUrl;
    $("#emptyScene").hidden = project.demo || !!mediaUrl;
    renderCues();
    ruler();
    drawWave();
    updateTime();
    syncPlayback();
  }
  function syncPlayback() {
    all('[data-act="play"]').forEach(el => {
      icon(el, playing ? "pause" : "play");
      el.setAttribute("aria-pressed", playing);
    });
    all('[data-act="mute"]').forEach(el => icon(el, muted || volume === 0 ? "volume-x" : "volume-2"));
    all(".volume").forEach(el => {
      el.value = muted ? 0 : volume;
      el.style.setProperty("--volume", Number(el.value) * 100 + "%");
    });
    video.volume = volume;
    video.muted = muted;
    video.playbackRate = speed;
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    video.pause();
    syncPlayback();
  }
  function frame(now) {
    if (!playing) return;
    const next = mediaUrl ? video.currentTime : time + (now - lastFrame) / 1000 * speed;
    lastFrame = now;
    time = Math.min(next, total);
    const i = activeCue(time);
    if (i >= 0 && i !== selected) {
      selected = i;
      word = 0;
      renderCues();
      $("#cues .selected")?.scrollIntoView({
        block: "nearest"
      });
    }
    updateTime();
    if (time >= total) {
      pause();
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  async function play() {
    if (playing) {
      pause();
      return;
    }
    if (!project.demo && !mediaUrl) {
      notify("ابتدا فایل ویدیو یا صدا را باز کنید.");
      return;
    }
    if (mediaPending) {
      notify("در حال خواندن فایل رسانه…");
      return;
    }
    if (time >= (mediaUrl && mediaLength || total) - .02) seek(0);
    try {
      if (mediaUrl) await video.play();
      playing = true;
      syncPlayback();
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    } catch { desktop?.postMessage("PLAY");
      notify("پخش این فایل ممکن نیست. فایل MP4 یا WebM دیگری را امتحان کنید.");
    }
  }
  video.onended = () => {
    time = video.currentTime;
    pause();
    updateTime();
  };
  function dropMedia() { speechFile=null;
    mediaVersion++;
    pause();
    video.onloadedmetadata = null;
    video.onerror = null;
    if (mediaUrl) {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(mediaUrl);
    }
    mediaUrl = "";
    mediaLength = 0;
    mediaPending = false;
    peaks = null;
  }
  function dialogOpen(title) {
    pause();
    $("#dialogTitle").textContent = title;
    const body = $("#dialogBody");
    body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    return body;
  }
  function actionButton(label, fn, symbol) {
    const b = make("button", "dialog-button", label);
    if (symbol) {
      const i = make("i");
      icon(i, symbol);
      b.prepend(i);
    }
    b.onclick = fn;
    return b;
  }
  function field(body, label, value, type = "text") {
    const group = make("label", "field");
    group.append(make("span", null, label));
    const input = make(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.value = value;
    if (type === "number") {
      input.min = 0;
      input.step = ".001";
      input.dir = "ltr";
    }
    group.append(input);
    body.append(group);
    return input;
  }
  function error(body, message) {
    let el = body.querySelector(".dialog-error");
    if (!el) {
      el = make("p", "dialog-error");
      el.setAttribute("role", "alert");
      body.append(el);
    }
    el.textContent = message;
  }
  function pick(id) {
    dialog.close();
    const f = document.getElementById(id);
    f.value = "";
    f.click();
  }
  const desktop = window.chrome?.webview;
  let pendingSave = null;
  if (desktop) {
    $(".window-tools").hidden = false;
    window.hasUnsavedEdits = () => dirty;
    $(".window-tools").onclick = event => {
      const control = event.target.closest("[data-window]");
      if (control) desktop.postMessage(control.dataset.window);
    };
    $(".titlebar").onmousedown = event => {
      if (event.button === 0 && !event.target.closest("button")) desktop.postMessage("drag");
    };
    $(".titlebar").ondblclick = event => {
      if (!event.target.closest("button")) desktop.postMessage("maximize");
    };
    desktop.addEventListener("message", event => {
      if (!pendingSave || typeof event.data !== "string") return;
      if (event.data === "saved") {
        if (pendingSave.name.endsWith(".bitcap") && JSON.stringify(project,null,2) === pendingSave.data) dirty = false;
        notify("فایل ذخیره شد.");
      }
      pendingSave = null;
    });
  }
  function saveBlob(name, raw, type) {
    if (desktop) {
      if (pendingSave) return;
      pendingSave = { name, data:raw };
      desktop.postMessage(JSON.stringify(pendingSave));
      return;
    }
    const href = URL.createObjectURL(new Blob([raw], {
        type
      })),
      el = make("a");
    el.href = href;
    el.download = name;
    document.body.append(el);
    el.click();
    el.remove();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
  const filename = () => project.title.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").trim() || "BitCap";
  function saveProject() {
    saveBlob(filename() + ".bitcap", JSON.stringify(project, null, 2), "application/json");
    if (desktop) return;
    dirty = false;
    notify("فایل پروژه برای ذخیره آماده شد.");
  }
  function panelFiles() {
    const b = dialogOpen("فایل‌های پروژه");
    b.append(actionButton("باز کردن ویدیو یا صدا", () => {
      importMode = "new";
      pick("mediaFile");
    }, "monitor-play"), actionButton("وارد کردن زیرنویس SRT", () => pick("srtFile"), "file-text"), actionButton("باز کردن پروژهٔ BitCap", () => pick("projectFile"), "folder-open"), actionButton("ذخیرهٔ پروژه", saveProject, "save"));
    if (project.media) b.append(actionButton("اتصال دوبارهٔ رسانهٔ پروژه", () => {
      importMode = "relink";
      pick("mediaFile");
    }, "film"));
  }
  function projectPanel() {
    const b = dialogOpen("تنظیمات پروژه");
    if(desktop)b.append(actionButton("مشاهده و ذخیره گزارش خطا",()=>desktop.postMessage("logs")));
    b.append(actionButton("طول زیرنویس",lengthPanel),actionButton("فونت و ظاهر زیرنویس",appearance));
    const title = field(b, "نام پروژه", project.title);
    b.append(actionButton("ثبت نام پروژه", () => {
      if (!title.value.trim()) return error(b, "نام پروژه را بنویسید.");
      history();
      project.title = title.value.trim();
      render();
      dialog.close();
    }), actionButton("ذخیرهٔ پروژه", saveProject, "save"), actionButton("باز کردن پروژه", () => pick("projectFile"), "folder-open"));
    if (project.media) b.append(make("p", null, "رسانهٔ پروژه: " + project.media));
  }
  function openEdit(fresh = false) {
    const c = fresh ? null : project.cues[selected];
    const b = dialogOpen(c ? "ویرایش زیرنویس " + fa(selected + 1) : "زیرنویس جدید");
    const input = field(b, "متن زیرنویس", c ? C.plain(c) : "", "textarea"),
      row = make("div", "row");
    b.append(row);
    const a = field(row, "شروع (ثانیه)", c?.cue_start ?? Math.round(time * 1000) / 1000, "number"),
      z = field(row, "پایان (ثانیه)", c?.cue_end ?? Math.round((time + 2) * 1000) / 1000, "number");
    b.append(actionButton("ثبت تغییرات", () => {
      const start = a.valueAsNumber,
        end = z.valueAsNumber,
        words = input.value.trim().split(/\s+/);
      if (!input.value.trim() || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return error(b, "متن و زمان معتبر وارد کنید. پایان باید بعد از شروع باشد.");
      history();
      const aligned = c && words.length === c.words.length && c.cue_start === start && c.cue_end === end;
      const cue = {
        cue_start: start,
        cue_end: end,
        words: words.map((text, i) => aligned ? {
          ...c.words[i],
          text
        } : {
          text,
          start: null,
          end: null
        })
      };
      if (c) project.cues.splice(selected, 1, cue);else project.cues.push(cue);
      project.cues.sort((x, y) => x.cue_start - y.cue_start);
      selected = project.cues.indexOf(cue);
      word = 0;
      dialog.close();
      render();
      seek(start, false);
    }, "check"));
    if (!c) return;
    b.append(actionButton("تقسیم قبل از کلمهٔ «" + c.words[word].text + "»", () => {
      if (word <= 0) return error(b, "برای تقسیم، کلمه‌ای بعد از اولین کلمه انتخاب کنید.");
      const split = t => {
        if (!(t > c.cue_start && t < c.cue_end)) throw Error("زمان مرز معتبر نیست.");
        history();
        const tail = {
          cue_start: t,
          cue_end: c.cue_end,
          words: c.words.splice(word)
        };
        c.cue_end = t;
        project.cues.splice(selected + 1, 0, tail);
        selected++;
        word = 0;
        dialog.close();
        render();
        seek(t, false);
      };
      const t = C.boundary(c, word, 1);
      if (t == null) manualBoundary(c, split);else try {
        split(t);
      } catch (e) { desktop?.postMessage("EDIT");
        error(b, e.message);
      }
    }, "scissors"), actionButton("افزودن زیرنویس جدید", () => openEdit(true), "plus"));
  }
  function manualBoundary(c, fn) {
    const b = dialogOpen("تعیین زمان مرز");
    b.append(make("p", "notice", "این زیرنویس زمان هر کلمه را ندارد. زمان مرز دو زیرنویس را از روی صدا مشخص کنید."));
    const t = field(b, "مرز جدید (ثانیه)", time > c.cue_start && time < c.cue_end ? time.toFixed(3) : "", "number");
    b.append(actionButton("ثبت مرز", () => {
      try {
        fn(t.valueAsNumber);
      } catch (e) { desktop?.postMessage("EDIT");
        error(b, e.message);
      }
    }));
  }
  function move(step) {
    pause();
    const c = project.cues[selected];
    if (!c) return;
    const entire = step < 0 ? word === c.words.length - 1 : word === 0;
    const apply = t => {
      const next = C.clone(project.cues),
        index = C.move(next, selected, word, step, t);
      const count = step < 0 ? word + 1 : c.words.length - word;
      history();
      project.cues = next;
      selected = index;
      word = step < 0 ? next[index].words.length - 1 : 0;
      dialog.close();
      render();
      seek(next[index].cue_start, false);
      notify(fa(count) + " کلمه منتقل شد؛ زمان دو زیرنویس تنظیم شد.");
    };
    if (!entire && C.boundary(c, word, step) == null) return manualBoundary(c, apply);
    try {
      apply(null);
    } catch (e) { desktop?.postMessage("EDIT");
      notify(e.message);
    }
  }
  function limitSelect(b){
    const label=make("label",null,"حداکثر کلمه در هر زیرنویس "),n=make("select");
    for(let i=1;i<=20;i++)n.add(new Option(i.toLocaleString("fa"),i));
    n.value=project.limit||6;label.append(n);b.append(label);return n;
  }
  function shorten(cues,n){
    return C.normalize({version:1,cues:cues.flatMap(c=>{
      const w=c.words,out=[];let a=c.cue_start,i=0;
      while(i<w.length){
        let j=Math.min(i+n,w.length);
        while(j<w.length&&j>i+1&&["که","از","به","برای","و"].includes(w[j-1].text))j--;
        const b=j===w.length?c.cue_end:w[j].start??w[j-1].end??Math.round(1000*(c.cue_start+(c.cue_end-c.cue_start)*j/w.length))/1000;
        if(b<=a||b>c.cue_end||(j<w.length&&w[j-1].end>b))throw Error("زمان این ردیف برای تقسیم مناسب نیست.");
        out.push({words:w.slice(i,j),cue_start:a,cue_end:b});a=b;i=j;
      }return out;
    })});
  }
  function lengthPanel(){
    const b=dialogOpen("طول زیرنویس"),n=limitSelect(b);
    b.append(make("p",null,"ردیف‌های بلند تقسیم می‌شوند. ردیف‌های کوتاه ادغام نمی‌شوند. زمان مرزها در SRT تقریبی است."),actionButton("اعمال روی پروژه",()=>{
      try{
        const cues=shorten(project.cues,+n.value);
        history();project.limit=+n.value;project.cues=cues;selected=cues.length?Math.max(0,activeCue(time)):-1;word=0;render();dialog.close();
      }catch(e){error(b,e.message)}
    }));
  }
  const fonts=["BitArabic","Tahoma","Segoe UI","Arial","Times New Roman"];
  function appearance() {
    const b = dialogOpen("ظاهر زیرنویس");
    const label=make("label",null,"فونت زیرنویس "),font=make("select");
    fonts.forEach((f,i)=>font.add(new Option(i?f:"پیش‌فرض",f)));
    font.value=project.font||fonts[0];label.append(font);b.append(label);
    font.onchange=()=>{history();project.font=font.value;render()};
    for (const [id, name] of [["glass", "شیشه‌ای تیره"], ["plain", "متن سفید با سایه"], ["violet", "شیشه‌ای بنفش"]]) b.append(actionButton(name, () => {
      history();
      project.style = id;
      render();
      dialog.close();
    }, project.style === id ? "check" : "type"));
    b.append(make("p", null, "این ظاهر در پیش‌نمایش پروژه ذخیره می‌شود. فایل SRT فقط متن و زمان را نگه می‌دارد."));
  }
  function sound() {
    const b = dialogOpen("صدا و موج صوتی");
    b.append(actionButton(muted ? "وصل کردن صدا" : "قطع کردن صدا", () => {
      muted = !muted;
      syncPlayback();
      dialog.close();
    }, "volume-2"), actionButton(showWave ? "پنهان کردن موج" : "نمایش موج صوتی", () => {
      showWave = !showWave;
      drawWave();
      dialog.close();
    }, "audio-lines"));
    if (!project.demo && !peaks) b.append(make("p", null, "برای این رسانه موج صوتی آماده نیست."));
  }
  function exportPanel() {
    const b = dialogOpen("خروجی گرفتن");
    b.append(actionButton("ویدئو با زیرنویس چسبیده (MP4)",()=>{
      if(!desktop||!speechFile||!video.videoWidth)return error(b,"در نسخه ویندوز، ویدئوی اصلی را باز یا به پروژه پیوند دهید.");
      if(!project.cues.length)return error(b,"ابتدا زیرنویس بسازید یا وارد کنید.");
      const rows=project.cues.map(c=>[c.cue_start,c.cue_end,C.plain(c)]);
      const bad=rows.findIndex(([a,z],i)=>z>video.duration+.05||a>=video.duration||z-a<.01||(i&&a<rows[i-1][1]));
      if(bad>=0)return error(b,"زمان یا هم‌پوشانی ردیف "+(bad+1)+" را بررسی کنید.");
      const bar=make("progress"),msg=make("p",null,"آماده‌سازی ابزار خروجی…");
      const stop=actionButton("لغو خروجی",()=>desktop.postMessage("speech|cancel"));
      b.replaceChildren(msg,bar,stop);
      dialog.close=()=>{};dialog.oncancel=e=>e.preventDefault();
      const finish=text=>{
        desktop.removeEventListener("message",receive);delete dialog.close;dialog.oncancel=null;
        b.replaceChildren(make("p",null,text),actionButton("بازگشت",exportPanel));
      };
      const receive=({data:d})=>{
        if(d?.burn)finish(d.burn);
        else if(Number.isFinite(d?.seconds)){
          bar.value=Math.max(0,Math.min(.99,d.seconds/video.duration));
          msg.textContent="ساخت ویدئو · "+Math.floor(bar.value*100)+"٪";
        }
      };
      desktop.addEventListener("message",receive);
      try{desktop.postMessageWithAdditionalObjects("burn|"+JSON.stringify({rows,font:project.font,style:project.style,w:video.videoWidth,h:video.videoHeight}),[speechFile])}
      catch{desktop.postMessage("BRIDGE");finish("ارتباط با ابزار خروجی برقرار نشد.")}
    },"film"),make("p",null,"بار اول ابزار رندر دانلود می‌شود. زیرنویس دائمی است و ظاهر کادر ممکن است کمی با پیش‌نمایش فرق کند."));
    b.append(actionButton("ذخیرهٔ زیرنویس SRT", () => {
      if (!project.cues.length) return error(b, "هنوز زیرنویسی ندارید.");
      saveBlob(filename() + ".srt", "\uFEFF" + C.srt(project.cues), "application/x-subrip;charset=utf-8");
      dialog.close();
      if (!desktop) notify("خروجی SRT برای ذخیره آماده شد.");
    }, "download"), actionButton("ذخیرهٔ پروژهٔ قابل ویرایش", saveProject, "save"));
  }
  let speechFile;
  function engines() {
    const b=dialogOpen("ساخت زیرنویس فارسی");
    if(!desktop){b.append("این قابلیت در برنامهٔ نصب‌شده ویندوز فعال است.");return}
    const models=make("select"), device=make("select"), msg=make("p","notice"), bar=make("progress");
    const names=["vosk-model-small-fa-0.42","vosk-model-fa-0.42","tiny","base","small","medium","large-v3"];
    names.forEach((n,i)=>models.add(new Option((i<2?["Vosk سبک","Vosk کامل"][i]:"Whisper "+n)+" · "+[53,1600,75,145,485,1530,3100][i]+" MB",n)));
    models.value=localStorage.modelChoice||names[0];
    device.add(new Option("پردازنده · CPU","cpu"));device.add(new Option("NVIDIA · CUDA","cuda"));
    let installed=[],busy=false;
    const send=a=>{
      if(a==="delete"&&!confirm("مدل انتخابی حذف شود؟"))return;
      if(a==="run"&&project.cues.length&&!confirm("پس از موفقیت، زیرنویس‌های فعلی جایگزین شوند؟"))return;
      pause();busy=true;refresh();
      msg.textContent="در حال آماده‌سازی موتور و مدل…";
      const request=["speech",a,models.value,device.value].join("|");
      try{
        if(a==="run")desktop.postMessageWithAdditionalObjects(request,[speechFile]);
        else desktop.postMessage(request);
      }catch(e){desktop.postMessage("BRIDGE");busy=false;refresh();msg.textContent=e.message}
    };
    const install=actionButton("دانلود مدل",()=>send("install")),run=actionButton("شروع",()=>send("run")),remove=actionButton("حذف مدل",()=>send("delete")),cancel=actionButton("لغو عملیات",()=>desktop.postMessage("speech|cancel"));
    const refresh=()=>{
      localStorage.modelChoice=models.value;
      const ready=installed.includes(models.value);
      device.disabled=busy||models.selectedIndex<2;
      if(models.selectedIndex<2)device.value="cpu";
      limit.disabled=models.disabled=busy; install.disabled=busy||ready;remove.disabled=busy||!ready;
      run.disabled=busy||!speechFile;run.textContent=ready?"ساخت زیرنویس":"دانلود و ساخت زیرنویس";
      cancel.hidden=bar.hidden=!busy;
      install.textContent=ready?"مدل نصب شده":"دانلود مدل";
    };
    models.onchange=refresh;
    b.append(models,device,make("p",null,"حجم مدل تقریبی است. بار اول موتور هم دانلود می‌شود. برای سیستم معمولی Vosk سبک را انتخاب کنید. CUDA به کتابخانه‌های سازگار نیاز دارد."),install,remove,run,bar,msg,cancel);
    const limit=limitSelect(b);
    if(!speechFile)msg.textContent="برای شروع، فایل ویدئو یا صدا را باز کنید.";
    const dlg=$("#dialog"), close=dlg.close.bind(dlg);
    dlg.close=()=>{if(!busy)close()};
    dlg.oncancel=e=>{if(busy)e.preventDefault()};
    const receive=({data:d})=>{
      if(typeof d!=="object"||!d)return;
      if(d.models){installed=d.models;refresh();return}
      if(d.progress){msg.textContent=d.progress;return}
      busy=false;refresh();
      msg.textContent=d.error||"انجام شد";
      if(d.done||d.error&&speechFile) {if(d.done)desktop.postMessage("speech|list")}
      if(d.result)try{
        const cues=shorten(C.normalize(JSON.parse(d.result)),+limit.value);
        if(!cues.length)throw Error("گفتاری شناسایی نشد.");
        history();project.limit=+limit.value;project.cues=cues;selected=word=0;render();select(0);close();
      }catch(e){desktop.postMessage("RESULT");msg.textContent=e.message}
    };
    desktop.addEventListener("message",receive);
    dlg.addEventListener("close",()=>{delete dlg.close;dlg.oncancel=null;desktop.removeEventListener("message",receive)},{once:true});
    refresh();desktop.postMessage("speech|list");
  }
  const tracks = $("#tracks");
  const viewport=make("div","viewport"),zoom=make("input");
  tracks.before(viewport);viewport.append(tracks);
  zoom.type="range";zoom.min=1;zoom.max=6;zoom.step=.1;zoom.value=1;
  zoom.title="بزرگ‌نمایی زمانی";zoom.setAttribute("aria-label",zoom.title);
  $(".timeline-tools .vol").replaceChildren("−",zoom,"+");
  zoom.oninput=()=>{tracks.style.width=100*zoom.value+"%";ruler();drawWave();viewport.scrollLeft=tracks.clientWidth*time/total-viewport.clientWidth/2};
  function fullscreen(el) {
    (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen())?.catch(() => notify("نمایش تمام‌صفحه در این پنجره ممکن نیست."));
  }
  function actions(act) {
    switch (act) {
      case "save":
        return saveProject();
      case "add-cue":
        return openEdit(true);
      case "edit-cue":
        if (project.cues[selected]) return openEdit();
        return;
      case "files":
        return panelFiles();
      case "project":
        return projectPanel();
      case "engine":
        return engines();
      case "edit":
        return openEdit();
      case "style":
        return appearance();
      case "sound":
        return sound();
      case "export":
        return exportPanel();
      case "transcript":
        $("#cues .selected")?.focus();
        return;
      case "dismiss":
        dialog.close();
        return;
      case "move-prev":
        return move(-1);
      case "move-next":
        return move(1);
      case "undo":
        return restore(undo, redo);
      case "redo":
        return restore(redo, undo);
      case "play":
        return play();
      case "prev":
        return select(Math.max(0, selected - 1));
      case "next":
        return select(Math.min(project.cues.length - 1, selected + 1));
      case "mute":
        muted = !muted;
        return syncPlayback();
      case "speed":
        {
          const rates = [.5, .75, 1, 1.25, 1.5, 2];
          speed = rates[(rates.indexOf(speed) + 1) % rates.length];
          $("#speed").textContent = (Number.isInteger(speed) ? speed.toFixed(1) : speed) + " ×";
          return syncPlayback();
        }
      case "cc":
        showCC = !showCC;
        document.querySelector('[data-act="cc"]').setAttribute("aria-pressed", showCC);
        return updateTime();
      case "viewer-full":
        return fullscreen($(".viewer"));
      case "full":
        return fullscreen(document.documentElement);
    }
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act]");
    if (b && !b.disabled) actions(b.dataset.act);
  });
  dialog.addEventListener("click", e => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    }
  });
  all(".volume").forEach(el => el.oninput = () => {
    volume = Number(el.value);
    muted = false;
    syncPlayback();
  });
  function scrub(e) {
    const r = $("#ruler").getBoundingClientRect();
    seek((e.clientX - r.left) / r.width * total);
  }
  tracks.onpointerdown = e => {
    if (e.target.closest("button")) return;
    pause();
    tracks.setPointerCapture(e.pointerId);
    scrub(e);
  };
  tracks.onpointermove = e => {
    if (tracks.hasPointerCapture(e.pointerId)) scrub(e);
  };
  $("#cursor").onkeydown = e => {
    if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      seek(e.key === "Home" ? 0 : e.key === "End" ? total : time + (e.key === "ArrowRight" ? 1 : -1) * .1);
    }
  };
  document.addEventListener("keydown", e => {
    if (dialog.open || e.target.matches("input:not([type=range]),textarea,select")) return;
    const ctrl = e.ctrlKey || e.metaKey,
      k = ctrl && /^Key[ZYSO]$/.test(e.code) ? e.code.slice(-1).toLowerCase() : e.key.toLowerCase();
    if (ctrl && ["s", "z", "y", "o"].includes(k)) {
      e.preventDefault();
      if (k === "s") saveProject();
      if (k === "o") panelFiles();
      if (k === "z") actions(e.shiftKey ? "redo" : "undo");
      if (k === "y") actions("redo");
    } else if (e.code === "Space" && !e.target.closest("button")) {
      e.preventDefault();
      play();
    }
  });
  async function readText(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder("utf-16be").decode(bytes);
    try {
      return new TextDecoder("utf-8", {
        fatal: true
      }).decode(bytes);
    } catch {
      return new TextDecoder("windows-1256").decode(bytes);
    }
  }
  function replaceConfirm() {
    return !dirty || window.confirm("تغییرات پروژه ذخیره نشده است. پروژهٔ دیگری باز شود؟");
  }
  $("#srtFile").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const cues = C.parseSrt(await readText(f));
      if (project.cues.length && !replaceConfirm()) return;
      pause();
      if (project.demo) {
        dropMedia();
        undo = [];
        redo = [];
        project = {
          version: 1,
          title: f.name.replace(/\.srt$/i, ""),
          demo: false,
          media: "",
          duration: 0,
          font:project.font,limit:project.limit,style: project.style,
          cues
        };
        dirty = true;
      } else {
        history();
        project.cues = cues;
      }
      selected = 0;
      word = 0;
      time = cues[0].cue_start;
      render();
      seek(time, false);
      notify("زیرنویس وارد شد.");
    } catch (err) { desktop?.postMessage("IMPORT");
      notify(err.message);
    }
  };
  $("#projectFile").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await readText(f)),
        cues = C.normalize(data);
      if (!replaceConfirm()) return;
      dropMedia();
      project = {
        version: 1,
        title: String(data.title || f.name.replace(/\.bitcap$/i, "")),
        media: String(data.media || ""),
        duration: typeof data.duration === "number" && Number.isFinite(data.duration) ? Math.max(0, data.duration) : 0,
        demo: data.demo === true,
        font: fonts.includes(data.font)?data.font:"", limit:Number.isInteger(data.limit)&&data.limit>=1&&data.limit<=20?data.limit:6,
        style: ["glass", "plain", "violet"].includes(data.style) ? data.style : "glass",
        cues
      };
      undo = [];
      redo = [];
      dirty = false;
      selected = cues.length ? 0 : -1;
      word = 0;
      time = 0;
      peaks = project.demo ? demoWave : null;
      render();
      notify(project.media ? "پروژه باز شد. از بخش فایل‌ها، رسانه را دوباره متصل کنید." : "پروژه باز شد.");
    } catch (err) { desktop?.postMessage("IMPORT");
      notify(err.message);
    }
  };
  async function decodeWave(file, version) {
    if (file.size > 96 * 1024 * 1024 || mediaLength > 1800) {
      notify("پخش آماده است. ساخت موج برای این فایل بزرگ غیرفعال است.");
      return;
    }
    let ctx;
    try {
      ctx = new AudioContext();
      const audio = await ctx.decodeAudioData(await file.arrayBuffer());
      if (mediaVersion !== version) return;
      const count = Math.min(1800, audio.length),
        vals = new Array(count).fill(0);
      for (let ch = 0; ch < audio.numberOfChannels; ch++) {
        const data = audio.getChannelData(ch);
        for (let i = 0; i < count; i++) {
          const a = Math.floor(i * data.length / count),
            z = Math.floor((i + 1) * data.length / count);
          for (let j = a; j < z; j += Math.max(1, Math.floor((z - a) / 144))) vals[i] = Math.max(vals[i], Math.abs(data[j]));
        }
      }
      const max = Math.max(.02, ...vals);
      peaks = vals.map(v => Math.min(1, v / max));
      drawWave();
    } catch { desktop?.postMessage("WAVE");
      if (mediaVersion === version) notify("رسانه باز شد. موج صوتی برای این قالب در دسترس نیست.");
    } finally {
      if (ctx) await ctx.close();
    }
  }
  let mediaRequest = 0;
  async function canOpenMedia(file) {
    const probe = document.createElement("video");
    const url = URL.createObjectURL(file);
    probe.preload = "metadata";
    try {
      return await new Promise(resolve => {
        probe.onloadedmetadata = () => resolve(true);
        probe.onerror = () => resolve(false);
        probe.src = url;
      });
    } finally {
      probe.removeAttribute("src");
      probe.load();
      URL.revokeObjectURL(url);
    }
  }
  $("#mediaFile").onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const keep = importMode === "relink" || !project.demo && !project.media && project.cues.length > 0;
    // Leave the open document intact until this media can actually be decoded.
    const request = ++mediaRequest;
    const current = project;
    const readable = await canOpenMedia(f);
    if (request !== mediaRequest || current !== project) return;
    if(!readable) desktop?.postMessage("MEDIA");
    if (!readable) return notify("این فایل باز نشد. یک فایل MP4، WebM یا WAV انتخاب کنید.");
    if (!keep && !replaceConfirm()) return;
    dropMedia();
    if (!keep) {
      project = {
        version: 1,
        title: f.name.replace(/\.[^.]+$/, ""),
        demo: false,
        media: f.name,
        duration: 0,
        style: "glass",
        cues: []
      };
      selected = -1;
      word = 0;
      time = 0;
      undo = [];
      redo = [];
    }
    project.demo = false;
    project.media = f.name;
    dirty = true;
    mediaPending = true;
    const version = mediaVersion;
    speechFile=f; mediaUrl = URL.createObjectURL(f);
    video.onloadedmetadata = () => {
      if (version !== mediaVersion) return;
      mediaPending = false;
      mediaLength = Number.isFinite(video.duration) ? video.duration : 0;
      project.duration = mediaLength;
      render();
      seek(time, false);
      if (mediaLength) decodeWave(f, version);
    };
    video.onerror = () => { desktop?.postMessage("MEDIA:"+(video.error?.code||0));
      if (version !== mediaVersion) return;
      dropMedia();
      render();
      notify("این فایل در پخش‌کننده باز نشد. یک فایل MP4، WebM یا WAV انتخاب کنید.");
    };
    video.src = mediaUrl;
    render();
  };
  window.addEventListener("beforeunload", e => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  new ResizeObserver(() => {
    ruler();
    drawWave();
  }).observe(tracks);
  render();
})();
