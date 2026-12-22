// Documentary variant of prepare.mjs: no speed-up, but breathing room.
// Inserts silent gaps before chosen phrases (voice.gaps), shifts word timings accordingly, and
// supports scene/hit anchors with an `offset` (seconds, may be negative) or `anchor: null` (= 0).
//
// Usage: node scripts/doc-prepare.mjs karadelik
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const storyDir = process.argv[2];
if (!storyDir) throw new Error('Usage: node scripts/doc-prepare.mjs <storyDir>');
const root = path.resolve(import.meta.dirname, '..');
const story = JSON.parse(readFileSync(path.join(root, 'src/stories', storyDir, 'story.json'), 'utf8'));
const {fps} = story;
const {leadInSeconds, tailSeconds, gaps = []} = story.voice;

const normalize = (s) =>
	s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// Drop audio-direction tags, including ones Scribe split over two tokens ("[calm," "mysterious]").
const raw = JSON.parse(readFileSync(path.join(root, story.voice.words), 'utf8')).words.filter((w) => w.type === 'word');
let inTag = false;
const src = [];
for (const w of raw) {
	const t = w.text;
	if (t.startsWith('[')) inTag = true;
	if (!inTag) src.push({text: t, start: w.start, end: w.end});
	if (t.endsWith(']')) inTag = false;
}

const findIn = (list, phrase, from = 0) => {
	const parts = phrase.split(/\s+/).map(normalize);
	for (let i = from; i < list.length; i++) {
		if (parts.every((p, j) => normalize(list[i + j]?.text ?? '') === p)) return i;
	}
	throw new Error(`Phrase "${phrase}" not found`);
};

// 1. Cut points (seconds in the raw take) + gap lengths.
let cur = 0;
const cuts = gaps.map((g) => {
	const i = findIn(src, g.before, cur);
	cur = i + 1;
	const at = (src[i - 1].end + src[i].start) / 2;
	return {at, seconds: g.seconds, index: i};
});

// 2. Words with shifted times.
const words = src.map((w, i) => {
	const shift = leadInSeconds + cuts.filter((c) => c.index <= i).reduce((a, c) => a + c.seconds, 0);
	return {text: w.text, startMs: Math.round((w.start + shift) * 1000), endMs: Math.round((w.end + shift) * 1000)};
});

// 3. Audio (lead-in is added later by bg-master via voiceStartFrame): split at cut points, pad each piece with the following gap, concat, clean, normalise.
const outDir = path.join(root, 'public', storyDir);
mkdirSync(outDir, {recursive: true});
const bounds = [0, ...cuts.map((c) => c.at), 1e9];
const filt = [];
const labels = [];
for (let k = 0; k < bounds.length - 1; k++) {
	const pad = k < cuts.length ? cuts[k].seconds : 0;
	const end = bounds[k + 1] >= 1e9 ? '' : `:end=${bounds[k + 1].toFixed(3)}`;
	filt.push(`[0:a]atrim=start=${bounds[k].toFixed(3)}${end},asetpts=PTS-STARTPTS,apad=pad_dur=${pad}[s${k}]`);
	labels.push(`[s${k}]`);
}
filt.push(
	`${labels.join('')}concat=n=${labels.length}:v=0:a=1,highpass=f=60,acompressor=threshold=-20dB:ratio=2.5:attack=10:release=150,loudnorm=I=-15:TP=-1.5:LRA=11[out]`,
);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(root, story.voice.raw), '-filter_complex', filt.join(';'), '-map', '[out]', '-ar', '48000', '-b:a', '192k', path.join(outDir, 'voice.mp3')], {stdio: 'inherit'});

// 4. Timeline.
const lastWord = words[words.length - 1];
const durationInFrames = Math.ceil((lastWord.endMs / 1000 + tailSeconds) * fps);
const frameOf = (anchor, offset = 0, from = 0) => {
	if (anchor === null) return 0;
	const idx = findIn(words, anchor, from);
	return {frame: Math.max(0, Math.round((words[idx].startMs / 1000 - 0.15 + offset) * fps)), idx};
};
let cursor = 0;
const starts = story.scenes.map((s) => {
	if (s.anchor === null) return 0;
	const r = frameOf(s.anchor, s.offset ?? 0, cursor);
	if (!s.offset) cursor = r.idx + 1;
	return r.frame;
});
const scenes = story.scenes.map((s, i) => ({...s, from: starts[i], to: i === story.scenes.length - 1 ? durationInFrames : starts[i + 1]}));
const hits = (story.hits ?? []).map((h) => {
	const idx = findIn(words, h.word, 0);
	return {...h, frame: Math.round((words[idx].startMs / 1000 + (h.offset ?? 0)) * fps)};
});
writeFileSync(
	path.join(root, 'src/stories', storyDir, 'timeline.json'),
	JSON.stringify({storyId: story.id, fps, durationInFrames, voiceStartFrame: Math.round(leadInSeconds * fps), scenes, hits, words}, null, '\t') + '\n',
);
console.log(`Timeline: ${durationInFrames} frames (${(durationInFrames / fps).toFixed(2)}s), ${scenes.length} scenes, ${words.length} words`);
for (const s of scenes) console.log(`  ${s.id.padEnd(10)} ${String(s.from).padStart(5)} → ${String(s.to).padStart(5)} (${((s.to - s.from) / fps).toFixed(2)}s)`);
for (const h of hits) console.log(`  hit ${h.id.padEnd(9)} @ ${h.frame}`);
