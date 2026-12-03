const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../editor/core.js");
const srt = "1\r\n00:00:00,000 --> 00:00:01,750\r\nسلام دنیا\r\n\r\n2\r\n00:00:01,750 --> 00:00:03,250\r\nچه خبر\r\n";
test("SRT preserves Persian, BOM, CRLF and millisecond timing", () => {
  const cues = core.parseSrt("\uFEFF" + srt);
  assert.equal(core.srt(cues), srt);
  assert.equal(cues[0].words[0].start, null);
});
test("untimed interior boundary requires a time and leaves cues intact", () => {
  const cues = core.parseSrt(srt),
    before = JSON.stringify(cues);
  assert.throws(() => core.move(cues, 0, 1, 1));
  assert.equal(JSON.stringify(cues), before);
  core.move(cues, 0, 1, 1, .8);
  assert.equal(cues[1].cue_start, .8);
  assert.equal(core.plain(cues[1]), "دنیا چه خبر");
});
test("legacy timed project shifts a contiguous range without changing word times", () => {
  const words = ["یک", "دو", "سه", "چهار", "پنج"].map((text, i) => ({
    text,
    start: i,
    end: i + 1
  }));
  const cues = core.normalize({
    version: 1,
    cues: [{
      words: words.slice(0, 1)
    }, {
      words: words.slice(1, 4)
    }, {
      words: words.slice(4)
    }]
  });
  core.move(cues, 1, 1, -1);
  assert.deepEqual(cues.flatMap(c => c.words), words);
  assert.equal(cues[0].cue_end, 3);
  assert.equal(cues[1].cue_start, 3);
  assert.equal(core.move(cues, 1, 0, 1), 1);
  assert.equal(cues.length, 2);
  assert.deepEqual(cues.flatMap(c => c.words), words);
});
test("reject malformed input, invalid direction and negative times", () => {
  assert.throws(() => core.parseSrt("garbage"));
  assert.throws(() => core.normalize({
    version: 9,
    cues: []
  }));
  assert.throws(() => core.move(core.parseSrt(srt), 0, 0, -1));
  assert.throws(() => core.parseSrt("1\n00:00:10,000 --> 00:00:01,000\nسلام"));
});
