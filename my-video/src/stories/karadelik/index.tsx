import React from 'react';
import {AbsoluteFill, Audio, Composition, interpolate, Sequence, staticFile, Still, useCurrentFrame} from 'remotion';
import {BODY_FONT} from '../../channels/basina-gelseydi/brand';
import {orbit, Stage} from './gl/Stage';
import {Chapter, EndCard, FilmFinish, LowerThird, Meter, Readout, RedAlarm, Subtitles, TitleCard} from './overlays';
import * as S from './scenes';
import timeline from './timeline.json';

const COMPONENTS: Record<string, React.FC<S.SceneProps>> = {
	cold: S.Cold,
	title: S.Title,
	dogum: S.Birth,
	kalan: S.Remnant,
	gemi: S.Journey,
	yaklasma: S.Approach,
	spagetti: S.Spaghetti,
	gecis: S.Crossing,
	dis: S.Outside,
	ic: S.Inside,
	son: S.Unknown,
	final: S.Final,
};
const hit = (id: string) => timeline.hits.find((h) => h.id === id)!.frame;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');

// Per-scene graphics (local frame f, scene length d, scene start `from`)
const SceneGraphics: React.FC<{id: string; f: number; d: number; from: number}> = ({id, f, d, from}) => {
	switch (id) {
		case 'title':
			return <TitleCard f={f} d={d} />;
		case 'gemi':
			return (
				<LowerThird
					f={f}
					at={hit('sgr') - from - 6}
					len={d - (hit('sgr') - from) + 4}
					title="SAGITTARIUS A*"
					lines={['Samanyolu’nun merkezi', '≈ 26.000 ışık yılı uzakta', '≈ 4,3 milyon Güneş kütlesi']}
				/>
			);
		case 'yaklasma': {
			const t = interpolate(f, [0, d], [0, 1], clamp);
			const rs = 42 - 33.5 * (t * t * (3 - 2 * t));
			return <Readout label="OLAY UFKUNA UZAKLIK" value={`${rs.toFixed(1)} rₛ`} a={interpolate(f, [10, 30, d - 12, d], [0, 0.9, 0.9, 0], clamp)} />;
		}
		case 'spagetti': {
			const die = hit('die') - from;
			const v = interpolate(f, [0, die, d], [0.08, 0.45, 1], clamp);
			return (
				<>
					<RedAlarm amt={interpolate(f, [die - 5, d], [0, 1], clamp)} />
					<Meter f={f} label="GELGİT KUVVETİ" sub="~10 Güneş kütleli kara delik" value={v} danger={f > die} a={interpolate(f, [8, 24], [0, 1], clamp)} />
				</>
			);
		}
		case 'dis': {
			const k = 1 - Math.exp(-f / 55);
			const secs = 6 * k;
			const a = interpolate(f, [8, 24, d - 10, d], [0, 0.9, 0.9, 0], clamp);
			return (
				<>
					<Readout right={false} label="DIŞARIDAKİ SAAT" value={`00:${pad(f / 30)}.${pad(((f % 30) / 30) * 100)}`} a={a} />
					<Readout label="ONUN SAATİ · GÖRÜNEN" value={`00:${pad(secs)}.${pad((secs % 1) * 100)}`} a={a} color={`rgb(255,${Math.round(255 - 200 * k)},${Math.round(255 - 220 * k)})`} />
				</>
			);
		}
		case 'ic': {
			const left = interpolate(f, [0, d], [66, 2], clamp);
			return <Readout label="TEKİLLİĞE KALAN ÖZ-ZAMAN" value={`≤ 00:${pad(left)}`} a={interpolate(f, [10, 26, d - 8, d], [0, 0.9, 0.9, 0], clamp)} color="#ffe2c4" />;
		}
		case 'final':
			return <EndCard f={f} startQ={110} />;
		default:
			return null;
	}
};

const Transition: React.FC<{kind: string; f: number; d: number; nextKind?: string}> = ({kind, f, d, nextKind}) => {
	let black = 0;
	let white = 0;
	if (kind === 'fade') black = Math.max(black, interpolate(f, [0, 14], [1, 0], clamp));
	if (nextKind === 'fade') black = Math.max(black, interpolate(f, [d - 10, d], [0, 1], clamp));
	if (kind === 'flash') white = interpolate(f, [0, 14], [1, 0], clamp);
	if (black === 0 && white === 0) return null;
	return (
		<>
			{black > 0 && <AbsoluteFill style={{background: '#000', opacity: black}} />}
			{white > 0 && <AbsoluteFill style={{background: '#fff8ee', opacity: white}} />}
		</>
	);
};

const SceneSlot: React.FC<{i: number}> = ({i}) => {
	const s = timeline.scenes[i];
	const f = useCurrentFrame();
	const d = s.to - s.from;
	const C = COMPONENTS[s.id];
	const chapter = (s as {chapter?: string}).chapter;
	return (
		<AbsoluteFill>
			<C f={f} d={d} g={f + s.from} />
			<SceneGraphics id={s.id} f={f} d={d} from={s.from} />
			{chapter && <Chapter f={f} label={chapter} />}
			<Transition kind={s.transition} f={f} d={d} nextKind={timeline.scenes[i + 1]?.transition} />
		</AbsoluteFill>
	);
};

export const KaraDelik: React.FC = () => {
	const frame = useCurrentFrame();
	return (
		<AbsoluteFill style={{background: '#000'}}>
			{timeline.scenes.map((s, i) => (
				<Sequence key={s.id} from={s.from} durationInFrames={s.to - s.from} name={s.id}>
					<SceneSlot i={i} />
				</Sequence>
			))}
			<Subtitles frame={frame} until={timeline.durationInFrames} />
			<FilmFinish frame={frame} />
			<Sequence from={timeline.voiceStartFrame}>
				<Audio src={staticFile('karadelik/voice.mp3')} />
			</Sequence>
			<Audio src={staticFile('karadelik/score.wav')} volume={0.5} />
		</AbsoluteFill>
	);
};

// Thumbnail: lensed black hole + title
export const KaraDelikCover: React.FC = () => (
	<AbsoluteFill style={{background: '#000'}}>
		<Stage cam={{pos: orbit(17, 16, 5), target: [3.2, -0.6, 0], fov: 50, roll: 0.05}} sky={{mass: 1, disk: 1.15, time: 6, tilt: 0.05, steps: 260}} />
		<AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(0,0,0,.82) 0%, rgba(0,0,0,.35) 45%, rgba(0,0,0,0) 70%)'}} />
		<div style={{position: 'absolute', left: 110, top: 250, fontFamily: BODY_FONT, color: '#fff'}}>
			<div style={{fontSize: 34, fontWeight: 700, letterSpacing: '0.5em', color: '#E3122B'}}>BAŞINA GELSEYDİ</div>
			<div style={{fontSize: 170, fontWeight: 800, letterSpacing: '0.08em', lineHeight: 1, marginTop: 30}}>OLAY</div>
			<div style={{fontSize: 170, fontWeight: 800, letterSpacing: '0.08em', lineHeight: 1}}>UFKU</div>
			<div style={{height: 6, width: 260, background: '#E3122B', margin: '36px 0 30px'}} />
			<div style={{fontSize: 56, fontWeight: 600, lineHeight: 1.2}}>Bir kara deliğe<br />düşseydin?</div>
		</div>
	</AbsoluteFill>
);

export const KaraDelikComposition: React.FC = () => (
	<>
		<Composition id="KaraDelik" component={KaraDelik} width={1920} height={1080} fps={timeline.fps} durationInFrames={timeline.durationInFrames} />
		<Still id="KaraDelik-Kapak" component={KaraDelikCover} width={1920} height={1080} />
	</>
);
