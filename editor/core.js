"use strict";

const CaptionCore = (() => {
  const fail = message => {
    throw new Error(message);
  };
  const finite = n => typeof n === "number" && Number.isFinite(n);
  const clone = value => JSON.parse(JSON.stringify(value));
  const plain = cue => cue.words.map(word => word.text).join(" ");
  function timestamp(value, srt = false) {
    const ms = Math.round(Math.max(0, value) * 1000);
    const n = (v, count = 2) => String(v).padStart(count, "0");
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor(ms / 60000) % 60;
    const seconds = n(Math.floor(ms / 1000) % 60);
    return srt ? n(hours) + ":" + n(minutes) + ":" + seconds + "," + n(ms % 1000, 3) : (hours ? hours + ":" : "") + n(minutes) + ":" + seconds + "." + n(Math.floor(ms % 1000 / 10));
  }
  function parseTime(value) {
    const match = /^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
    if (!match) fail("قالب زمان فایل SRT معتبر نیست.");
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
  }
  function normalize(data) {
    if (data?.version !== 1 || !Array.isArray(data.cues)) fail("قالب پروژهٔ BitCap معتبر نیست.");
    const cues = data.cues.map(cue => {
      if (!Array.isArray(cue?.words) || !cue.words.length) fail("یک زیرنویس بدون کلمه است.");
      const words = cue.words.map(w => {
        if (typeof w?.text !== "string" || !w.text.trim()) fail("متن کلمه معتبر نیست.");
        const a = w.start ?? null,
          b = w.end ?? null;
        if ((a !== null || b !== null) && (!finite(a) || !finite(b) || a < 0 || b < a)) fail("زمان کلمه معتبر نیست.");
        return {
          text: w.text.trim(),
          start: a,
          end: b
        };
      });
      const a = cue.cue_start ?? words[0].start;
      const b = cue.cue_end ?? words.at(-1).end;
      if (!finite(a) || !finite(b) || a < 0 || b <= a) fail("زمان زیرنویس معتبر نیست.");
      return {
        words,
        cue_start: a,
        cue_end: b
      };
    });
    return cues;
  }
  function parseSrt(raw) {
    const source = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
    if (!source) fail("فایل زیرنویس خالی است.");
    const cues = source.split(/\n[ \t]*\n/).map(block => {
      const lines = block.trim().split("\n");
      if (/^\d+$/.test(lines[0].trim())) lines.shift();
      const match = /^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec((lines.shift() || "").trim());
      if (!match || !lines.join("").trim()) fail("فایل SRT معتبر نیست.");
      return {
        cue_start: parseTime(match[1]),
        cue_end: parseTime(match[2]),
        words: lines.join(" ").trim().split(/\s+/).map(text => ({
          text
        }))
      };
    });
    return normalize({
      version: 1,
      cues
    });
  }
  function srt(cues) {
    return normalize({
      version: 1,
      cues
    }).map((cue, i) => i + 1 + "\r\n" + timestamp(cue.cue_start, true) + " --> " + timestamp(cue.cue_end, true) + "\r\n" + plain(cue)).join("\r\n\r\n") + "\r\n";
  }
  function boundary(cue, index, step) {
    const firstRemaining = step < 0 ? index + 1 : index;
    return cue.words[firstRemaining]?.start ?? cue.words[firstRemaining - 1]?.end ?? null;
  }
  function move(cues, ci, wi, step, manual = null) {
    const source = cues[ci],
      target = cues[ci + step];
    if (![-1, 1].includes(step) || !source || !target || !Number.isInteger(wi) || !source.words[wi]) fail("ابتدا یک کلمه و زیرنویس مجاور انتخاب کنید.");
    if (target.cue_start > source.cue_start && step < 0 || target.cue_start < source.cue_start && step > 0) fail("برای انتقال، ترتیب زمانی دو زیرنویس را اصلاح کنید.");
    const cut = step < 0 ? wi + 1 : wi;
    const entire = cut === 0 || cut === source.words.length;
    const time = manual ?? boundary(source, wi, step);
    if (!entire && (!finite(time) || time <= source.cue_start || time >= source.cue_end)) fail("زمان مرز را بین شروع و پایان این زیرنویس وارد کنید.");
    if (step < 0) {
      target.words.push(...source.words.splice(0, cut));
      target.cue_end = entire ? Math.max(target.cue_end, source.cue_end) : time;
      if (!entire) source.cue_start = time;
    } else {
      target.words.unshift(...source.words.splice(cut));
      target.cue_start = entire ? Math.min(target.cue_start, source.cue_start) : time;
      if (!entire) source.cue_end = time;
    }
    if (entire) cues.splice(ci, 1);
    return entire && step > 0 ? ci : ci + step;
  }
  return {
    clone,
    plain,
    timestamp,
    normalize,
    parseSrt,
    srt,
    boundary,
    move
  };
})();
if (typeof module !== "undefined") module.exports = CaptionCore;
