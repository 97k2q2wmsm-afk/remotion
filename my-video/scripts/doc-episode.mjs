// One command, one finished three.js documentary (16:9):
//   node scripts/doc-episode.mjs <storyDir>        (npm run doc:episode -- <storyDir>)
//
//  1. doc-prepare.mjs → voice.mp3 with breathing gaps + frame-accurate timeline.json
//  2. doc-score.mjs   → original drone score + sound design → score.wav
//  3. Remotion + three.js (@remotion/three, ANGLE GL) → 1920×1080 / 30 fps silent picture
//  4. bg-master.mjs   → FFmpeg ducking mix, −14 LUFS, H.264, Turkish subtitle track, qc.json
//  5. cover still + contact sheet + publish package
import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync} from 'node:fs';
import path from 'node:path';

const id = process.argv[2];
const flags = new Set(process.argv.slice(3));
if (!id) throw new Error('Usage: node scripts/doc-episode.mjs <storyDir> [--preview]');
const root = path.resolve(import.meta.dirname, '..');
const story = JSON.parse(readFileSync(path.join(root, 'src/stories', id, 'story.json'), 'utf8'));
const out = path.join(root, 'out', id);
mkdirSync(out, {recursive: true});
const run = (cmd, args) => {
	console.log(`\n▶ ${cmd} ${args.join(' ')}`);
	execFileSync(cmd, args, {stdio: 'inherit', cwd: root});
};
const t0 = Date.now();
run('node', ['scripts/doc-prepare.mjs', id]);
run('node', ['scripts/doc-score.mjs', id]);
run('npx', [
	'remotion', 'render', story.id, path.join(out, 'video_silent.mp4'),
	'--muted', '--codec=h264', '--crf=16', '--concurrency=4', '--gl=angle', '--log=error',
	...(flags.has('--preview') ? ['--scale=0.5'] : []),
]);
run('node', ['scripts/bg-master.mjs', id]);
run('npx', ['remotion', 'still', `${story.id}-Kapak`, path.join(out, `${id}_kapak.png`), '--gl=angle', '--log=error']);
run('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(out, `${id}_kapak.png`), '-q:v', '2', path.join(out, `${id}_kapak.jpg`)]);
run('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(out, `${id}_final.mp4`), '-vf', 'fps=1/3.5,scale=384:-1,tile=6x4', '-frames:v', '1', path.join(out, 'contact_sheet.jpg')]);
const pub = path.join(root, 'src/stories', id, 'publish.md');
if (existsSync(pub)) copyFileSync(pub, path.join(out, 'yayin_paketi.md'));
console.log(`\n✔ ${story.title} — done in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${out}`);
