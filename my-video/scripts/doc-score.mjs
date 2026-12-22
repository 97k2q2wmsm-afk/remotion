// BAŞINA GELSEYDİ · Belgesel — procedural documentary score (100 % original, no samples).
// Organ-like additive drones that follow each scene's mood, a slow heartbeat sub-pulse,
// and hit-driven sound design (boom, implode, swell, sting, tick, hush, stretch) from timeline.json.
// Writes public/<id>/score.wav (48 kHz, 16-bit stereo).
//
// Usage: node scripts/doc-score.mjs karadelik
import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const id = process.argv[2];
if (!id) throw new Error('Usage: node scripts/doc-score.mjs <storyDir>');
const root = path.resolve(import.meta.dirname, '..');
const story = JSON.parse(readFileSync(path.join(root, 'src/stories', id, 'story.json'), 'utf8'));
const tl = JSON.parse(readFileSync(path.join(root, 'src/stories', id, 'timeline.json'), 'utf8'));
const SR = 48000;
const fps = tl.fps;
const N = Math.ceil((tl.durationInFrames / fps) * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);
const send = new Float32Array(N);
let seed = 1234;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const sec = (f) => f / fps;
const add = (i, l, r, rev = 0.3) => {
	if (i < 0 || i >= N) return;
	L[i] += l;
	R[i] += r;
	send[i] += (l + r) * 0.5 * rev;
};
const root0 = story.music.root; // D2
const total = N / SR;

// Chord per scene (semitones above root) — minor, suspended, unresolved
const CH = {
	cold: [0, 7, 12, 15], title: [0, 7, 12, 15, 19], dogum: [-4, 3, 8, 12], kalan: [0, 7, 10, 15],
	gemi: [-2, 5, 10, 14], yaklasma: [0, 7, 12, 14, 19], spagetti: [1, 7, 13, 16], gecis: [-5, 2, 7, 14],
	dis: [-4, 3, 7, 12], ic: [0, 6, 12, 18], son: [-2, 5, 9, 14], final: [0, 7, 12, 15],
};
const sceneAt = (t) => tl.scenes.findLast((s) => sec(s.from) <= t) ?? tl.scenes[0];

// ── 1. Organ drone: additive partials, chord crossfade, slow swell with scene intensity
{
	const ph = new Float64Array(64);
	for (let i = 0; i < N; i++) {
		const t = i / SR;
		const idx = tl.scenes.indexOf(sceneAt(t));
		const cur = tl.scenes[idx];
		const prev = tl.scenes[Math.max(0, idx - 1)];
		const x = Math.min(1, (t - sec(cur.from)) / 1.2);
		const mix = x * x * (3 - 2 * x);
		let l = 0, r = 0, p = 0;
		for (const [s, w] of [[prev, 1 - mix], [cur, mix]]) {
			if (w <= 0.001) { p += 12; continue; }
			const notes = CH[s.id] ?? [0, 7, 12];
			const amp = 0.05 * (0.55 + s.intensity * 0.6) * w;
			notes.forEach((n, k) => {
				const f0 = hz(root0 + 12 + n);
				for (const [mult, g] of [[1, 1], [2, 0.45], [3, 0.18], [4, 0.1]]) {
					const j = p % 64;
					ph[j] += (2 * Math.PI * f0 * mult * (1 + 0.0015 * Math.sin(t * 0.3 + k))) / SR;
					const v = Math.sin(ph[j]) * g * amp;
					const pan = 0.5 + 0.35 * Math.sin(k * 1.7 + mult);
					l += v * (1 - pan);
					r += v * pan;
					p++;
				}
			});
		}
		const fadeIn = Math.min(1, t / 4);
		const fadeOut = Math.min(1, (total - t) / 3);
		const breathe = 0.8 + 0.2 * Math.sin(t * 2 * Math.PI * 0.07);
		add(i, l * fadeIn * fadeOut * breathe, r * fadeIn * fadeOut * breathe, 0.6);
	}
}

// ── 2. Sub drone + heartbeat pulse (60 bpm), stronger in tense scenes, silent in "gecis"
{
	let ph = 0;
	for (let i = 0; i < N; i++) {
		const t = i / SR;
		const s = sceneAt(t);
		ph += (2 * Math.PI * hz(root0 - 12)) / SR;
		const quiet = s.id === 'gecis' ? 0.2 : 1;
		const sub = Math.sin(ph) * 0.06 * Math.min(1, t / 3) * quiet * Math.min(1, (total - t) / 3);
		add(i, sub, sub, 0);
	}
	const beat = (t0, amp) => {
		const n = Math.floor(0.35 * SR);
		let p = 0;
		for (let k = 0; k < n; k++) {
			const tt = k / SR;
			p += (2 * Math.PI * (55 * Math.exp(-tt * 9) + 38)) / SR;
			const v = Math.sin(p) * Math.exp(-tt * 12) * amp;
			add(Math.floor(t0 * SR) + k, v, v, 0.1);
		}
	};
	for (let t = 2; t < total - 4; t += 1) {
		const s = sceneAt(t);
		const a = {spagetti: 0.32, yaklasma: 0.2, dis: 0.16, ic: 0.26, dogum: 0.14}[s.id] ?? 0;
		if (a > 0) { beat(t, a); beat(t + 0.28, a * 0.6); }
	}
}

// ── 3. Hit sound design
const noiseBurst = (t0, dur, amp, lpStart, lpEnd, rev = 0.5, stereo = 0.3) => {
	const n = Math.floor(dur * SR);
	let yl = 0, yr = 0;
	for (let k = 0; k < n; k++) {
		const tt = k / n;
		const fc = lpStart * (lpEnd / lpStart) ** tt;
		const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
		yl += a * ((rnd() * 2 - 1) - yl);
		yr += a * ((rnd() * 2 - 1) - yr);
		const env = Math.min(1, k / (0.004 * SR)) * Math.exp(-tt * 5);
		add(Math.floor(t0 * SR) + k, yl * env * amp * (1 + stereo), yr * env * amp * (1 - stereo), rev);
	}
};
const boom = (t0, amp = 0.6) => {
	const n = Math.floor(3.5 * SR);
	let p = 0;
	for (let k = 0; k < n; k++) {
		const tt = k / SR;
		p += (2 * Math.PI * (30 + 70 * Math.exp(-tt * 6))) / SR;
		const v = Math.sin(p) * Math.exp(-tt * 1.3) * amp;
		add(Math.floor(t0 * SR) + k, v, v, 0.35);
	}
	noiseBurst(t0, 2.2, amp * 0.5, 2500, 80, 0.8, 0);
};
const swell = (t0, dur = 2.5, amp = 0.2) => {
	// reversed-cymbal style: noise rising into t0
	const n = Math.floor(dur * SR);
	let y = 0;
	for (let k = 0; k < n; k++) {
		const tt = k / n;
		const fc = 300 * (8000 / 300) ** tt;
		const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
		y += a * ((rnd() * 2 - 1) - y);
		const env = tt ** 3 * amp;
		add(Math.floor((t0 - dur) * SR) + k, y * env, y * env * 0.9, 0.7);
	}
};
const sting = (t0, amp = 0.12) => {
	[root0 + 37, root0 + 38, root0 + 44, root0 + 49].forEach((m, j) => {
		const n = Math.floor(3 * SR);
		let p = 0;
		for (let k = 0; k < n; k++) {
			const tt = k / SR;
			p += (2 * Math.PI * hz(m) * (1 + 0.004 * Math.sin(tt * 6 + j))) / SR;
			const env = Math.min(1, tt / 0.03) * Math.exp(-tt * 1.1) * amp;
			const v = (Math.sin(p) + 0.3 * Math.sin(2 * p)) * env;
			add(Math.floor(t0 * SR) + k, v * (j % 2 ? 0.6 : 1), v * (j % 2 ? 1 : 0.6), 0.8);
		}
	});
};
const tick = (t0, amp = 0.25) => {
	for (const [dt, f] of [[0, 2800], [0.012, 1900]]) {
		const n = Math.floor(0.05 * SR);
		for (let k = 0; k < n; k++) {
			const tt = k / SR;
			const v = Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * 140) * amp;
			add(Math.floor((t0 + dt) * SR) + k, v, v * 0.8, 0.4);
		}
	}
};
const stretch = (t0, dur = 3.5, amp = 0.09) => {
	const n = Math.floor(dur * SR);
	let p1 = 0, p2 = 0;
	for (let k = 0; k < n; k++) {
		const tt = k / n;
		const f = hz(root0 + 24) * 2 ** (tt * 2.5);
		p1 += (2 * Math.PI * f) / SR;
		p2 += (2 * Math.PI * f * 1.013) / SR;
		const env = Math.sin(Math.PI * Math.min(1, tt * 1.2)) * amp;
		add(Math.floor(t0 * SR) + k, Math.sin(p1) * env, Math.sin(p2) * env, 0.6);
	}
};
const implode = (t0) => {
	swell(t0, 1.6, 0.25);
	boom(t0 + 0.02, 0.7);
};

for (const h of tl.hits) {
	const t = sec(h.frame);
	({boom: () => boom(t), implode: () => implode(t), swell: () => swell(t + 0.2, 2.2, 0.16), sting: () => sting(t), tick: () => tick(t), stretch: () => stretch(t - 1.5), hush: () => noiseBurst(t, 1.5, 0.05, 900, 200, 1)})[h.kind]?.();
}
// clock ticks while the outside observer watches you freeze — slowing down
{
	const dis = tl.scenes.find((s) => s.id === 'dis');
	if (dis) {
		let t = sec(dis.from) + 0.3, gap = 0.5;
		while (t < sec(dis.to) - 0.2) { tick(t, 0.18); gap *= 1.18; t += gap; }
	}
}
// transitions: soft whoosh on flash cuts
for (const s of tl.scenes) if (s.transition === 'flash') noiseBurst(sec(s.from) - 0.05, 1.2, 0.12, 6000, 300, 0.6);

// ── 4. Reverb (Schroeder: 4 combs + 2 allpasses), long hall
{
	const combs = [1687, 1601, 2053, 2251].map((d) => ({d: Math.round(d * 1.6), b: new Float32Array(Math.round(d * 1.6)), i: 0}));
	const aps = [347, 113].map((d) => ({d, b: new Float32Array(d), i: 0}));
	for (let n = 0; n < N; n++) {
		let s = 0;
		for (const c of combs) {
			const y = c.b[c.i];
			c.b[c.i] = send[n] + y * 0.86;
			c.i = (c.i + 1) % c.d;
			s += y;
		}
		s *= 0.18;
		for (const a of aps) {
			const y = a.b[a.i];
			const x = s + y * 0.5;
			a.b[a.i] = x;
			a.i = (a.i + 1) % a.d;
			s = y - x * 0.5;
		}
		L[n] += s;
		R[n] += s * 0.96;
	}
}

// ── 5. Normalise to -3 dBFS peak, write WAV
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.7 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
	buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g)) * 32767), 44 + i * 4);
	buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g)) * 32767), 46 + i * 4);
}
writeFileSync(path.join(root, 'public', id, 'score.wav'), buf);
console.log(`score.wav: ${(N / SR).toFixed(2)}s, ${tl.hits.length} hits, peak gain ${g.toFixed(2)}`);
