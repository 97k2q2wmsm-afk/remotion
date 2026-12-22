// Streaming-documentary graphics layer: title, chapter cards, lower thirds, HUDs, subtitles, grain.
import React from 'react';
import {AbsoluteFill, Easing, interpolate, random} from 'remotion';
import {BODY_FONT} from '../../channels/basina-gelseydi/brand';
import timeline from './timeline.json';

export const RED = '#E3122B';
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ease = Easing.bezier(0.3, 0, 0.1, 1);
const fadeInOut = (f: number, a: number, b: number, len = 12) =>
	interpolate(f, [a, a + len, b - len, b], [0, 1, 1, 0], {...clamp, easing: Easing.inOut(Easing.quad)});

const font: React.CSSProperties = {fontFamily: BODY_FONT, color: '#fff'};

// ── Brand open + main title ──────────────────────────────────────────────────────────────────
export const TitleCard: React.FC<{f: number; d: number}> = ({f, d}) => {
	const sweep = interpolate(f, [0, 22], [-0.2, 1.25], {...clamp, easing: ease});
	const a = fadeInOut(f, 8, d + 6, 16);
	const track = interpolate(f, [8, d], [0.55, 0.32], {...clamp, easing: Easing.out(Easing.cubic)});
	return (
		<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center'}}>
			{/* red light ribbons */}
			{[0, 1, 2, 3, 4].map((i) => (
				<div
					key={i}
					style={{
						position: 'absolute',
						left: `${(sweep - i * 0.05) * 100}%`,
						top: 0,
						bottom: 0,
						width: 18 + i * 10,
						background: `linear-gradient(180deg, transparent, ${RED} 30%, #ff5a6e 50%, ${RED} 70%, transparent)`,
						opacity: interpolate(f, [0, 6, 22, 30], [0, 0.9 - i * 0.12, 0.6, 0], clamp),
						filter: 'blur(6px)',
						transform: 'skewX(-8deg)',
					}}
				/>
			))}
			<div style={{...font, opacity: a, textAlign: 'center', textShadow: '0 0 40px rgba(0,0,0,.6)'}}>
				<div style={{fontSize: 26, fontWeight: 700, letterSpacing: '0.55em', color: RED, marginBottom: 18}}>BAŞINA GELSEYDİ</div>
				<div style={{fontSize: 22, fontWeight: 500, letterSpacing: '0.6em', opacity: 0.85, marginBottom: 26}}>BİR BELGESEL</div>
				<div style={{fontSize: 168, fontWeight: 800, letterSpacing: `${track}em`, lineHeight: 1, marginRight: `-${track}em`}}>OLAY UFKU</div>
				<div style={{height: 3, width: 220, background: RED, margin: '34px auto 26px', transform: `scaleX(${interpolate(f, [20, 60], [0, 1], {...clamp, easing: ease})})`}} />
				<div style={{fontSize: 38, fontWeight: 400, letterSpacing: '0.08em', fontStyle: 'italic', opacity: 0.9}}>Bir kara deliğe düşseydin?</div>
			</div>
		</AbsoluteFill>
	);
};

// ── Chapter card (top-left, appears at chapter starts) ───────────────────────────────────────
export const Chapter: React.FC<{f: number; label: string}> = ({f, label}) => {
	const [num, name] = label.split('·').map((s) => s.trim());
	const a = fadeInOut(f, 6, 110, 14);
	const x = interpolate(f, [6, 30], [-30, 0], {...clamp, easing: ease});
	return (
		<div style={{position: 'absolute', left: 110, top: 96, opacity: a, transform: `translateX(${x}px)`, ...font}}>
			<div style={{display: 'flex', alignItems: 'center', gap: 18}}>
				<div style={{width: 6, height: 74, background: RED}} />
				<div>
					<div style={{fontSize: 22, letterSpacing: '0.5em', fontWeight: 600, opacity: 0.8}}>BÖLÜM {num}</div>
					<div style={{fontSize: 54, letterSpacing: '0.22em', fontWeight: 800, marginTop: 4}}>{name}</div>
				</div>
			</div>
		</div>
	);
};

// ── Lower third (facts) ──────────────────────────────────────────────────────────────────────
export const LowerThird: React.FC<{f: number; at: number; len: number; title: string; lines: string[]}> = ({f, at, len, title, lines}) => {
	const a = fadeInOut(f, at, at + len, 14);
	const w = interpolate(f, [at, at + 24], [0, 1], {...clamp, easing: ease});
	return (
		<div style={{position: 'absolute', right: 120, top: 120, opacity: a, textAlign: 'right', ...font}}>
			<div style={{fontSize: 52, fontWeight: 800, letterSpacing: '0.12em'}}>{title}</div>
			<div style={{height: 3, background: RED, margin: '14px 0 16px auto', width: 320 * w}} />
			{lines.map((l, i) => (
				<div key={i} style={{fontSize: 28, fontWeight: 500, letterSpacing: '0.06em', opacity: interpolate(f, [at + 14 + i * 8, at + 28 + i * 8], [0, 0.9], clamp), marginTop: 6}}>
					{l}
				</div>
			))}
		</div>
	);
};

// ── HUD readouts ─────────────────────────────────────────────────────────────────────────────
const hudBox: React.CSSProperties = {position: 'absolute', ...font, fontVariantNumeric: 'tabular-nums', letterSpacing: '0.12em'};

export const Meter: React.FC<{f: number; label: string; sub: string; value: number; danger?: boolean; a: number}> = ({label, sub, value, danger, a}) => (
	<div style={{...hudBox, right: 120, top: 120, width: 420, opacity: a}}>
		<div style={{fontSize: 22, fontWeight: 600, opacity: 0.85}}>{label}</div>
		<div style={{height: 10, background: 'rgba(255,255,255,.18)', marginTop: 12}}>
			<div style={{height: '100%', width: `${Math.min(1, value) * 100}%`, background: danger ? RED : '#fff', boxShadow: danger ? `0 0 18px ${RED}` : 'none'}} />
		</div>
		<div style={{fontSize: 20, marginTop: 10, opacity: 0.7}}>{sub}</div>
	</div>
);

export const Readout: React.FC<{label: string; value: string; a: number; color?: string; right?: boolean}> = ({label, value, a, color = '#fff', right = true}) => (
	<div style={{...hudBox, [right ? 'right' : 'left']: 120, top: 120, opacity: a, textAlign: right ? 'right' : 'left'}}>
		<div style={{fontSize: 22, fontWeight: 600, opacity: 0.8}}>{label}</div>
		<div style={{fontSize: 64, fontWeight: 300, color, marginTop: 6}}>{value}</div>
	</div>
);

export const RedAlarm: React.FC<{amt: number}> = ({amt}) => (
	<AbsoluteFill style={{boxShadow: `inset 0 0 ${260 * amt}px rgba(227,18,43,${0.55 * amt})`, pointerEvents: 'none'}} />
);

// ── End card ─────────────────────────────────────────────────────────────────────────────────
export const EndCard: React.FC<{f: number; startQ: number}> = ({f, startQ}) => {
	const a = interpolate(f, [startQ, startQ + 20], [0, 1], clamp);
	const b = interpolate(f, [startQ + 60, startQ + 85], [0, 1], clamp);
	return (
		<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', ...font, textAlign: 'center'}}>
			<div style={{opacity: a}}>
				<div style={{fontSize: 24, fontWeight: 700, letterSpacing: '0.55em', color: RED}}>BAŞINA GELSEYDİ</div>
				<div style={{fontSize: 92, fontWeight: 800, letterSpacing: '0.28em', marginTop: 18, marginRight: '-0.28em'}}>OLAY UFKU</div>
			</div>
			<div style={{opacity: b, marginTop: 70}}>
				<div style={{fontSize: 22, letterSpacing: '0.5em', opacity: 0.7}}>SONRAKİ BÖLÜM</div>
				<div style={{fontSize: 46, fontWeight: 600, letterSpacing: '0.1em', marginTop: 12}}>Güneş bir anda sönseydi?</div>
				<div style={{fontSize: 26, marginTop: 34, opacity: 0.75, letterSpacing: '0.08em'}}>Cevabını yorumlara yaz.</div>
			</div>
		</AbsoluteFill>
	);
};

// ── Subtitles: streaming style (sentence chunks, max ~2 lines, white with soft shadow) ───────
type Cue = {start: number; end: number; text: string};
const buildCues = (): Cue[] => {
	const cues: Cue[] = [];
	let cur: typeof timeline.words = [];
	timeline.words.forEach((w, i) => {
		cur.push(w);
		const text = cur.map((x) => x.text).join(' ');
		const next = timeline.words[i + 1];
		const gap = next ? next.startMs - w.endMs : 1e9;
		if (/[.!?…;:]$/.test(w.text) || text.length > 64 || gap > 450 || !next || (/,$/.test(w.text) && text.length > 34)) {
			cues.push({start: cur[0].startMs, end: w.endMs + 250, text});
			cur = [];
		}
	});
	cues.forEach((c, i) => {
		if (cues[i + 1] && c.end > cues[i + 1].start) c.end = cues[i + 1].start - 20;
	});
	return cues;
};
const CUES = buildCues();

export const Subtitles: React.FC<{frame: number; until: number}> = ({frame, until}) => {
	const ms = (frame / timeline.fps) * 1000;
	if (frame >= until) return null;
	const c = CUES.find((q) => ms >= q.start && ms <= q.end);
	if (!c) return null;
	return (
		<div style={{position: 'absolute', left: 0, right: 0, bottom: 92, display: 'flex', justifyContent: 'center'}}>
			<div
				style={{
					...font,
					maxWidth: 1300,
					textAlign: 'center',
					fontSize: 50,
					fontWeight: 600,
					lineHeight: 1.25,
					textShadow: '0 2px 4px rgba(0,0,0,.95), 0 0 18px rgba(0,0,0,.7)',
				}}
			>
				{c.text}
			</div>
		</div>
	);
};

// ── Film finish: grain, vignette, subtle gate weave ─────────────────────────────────────────
export const FilmFinish: React.FC<{frame: number}> = ({frame}) => {
	const seed = Math.floor(random(`g${frame}`) * 1000);
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<AbsoluteFill style={{background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)'}} />
			<svg width="1920" height="1080" style={{position: 'absolute', inset: 0, opacity: 0.09, mixBlendMode: 'screen'}}>
				<filter id={`n${seed}`}>
					<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={seed} stitchTiles="stitch" />
					<feColorMatrix type="saturate" values="0" />
				</filter>
				<rect width="100%" height="100%" filter={`url(#n${seed})`} />
			</svg>
		</AbsoluteFill>
	);
};
