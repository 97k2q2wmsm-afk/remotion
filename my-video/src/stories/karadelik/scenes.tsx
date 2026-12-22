// OLAY UFKU — the twelve three.js shots. Every scene receives its local frame `f`,
// its length `d` and the global frame `g` (for motion that continues across a cut).
import React from 'react';
import {Easing, interpolate} from 'remotion';
import {Astronaut, Glow, Shell, Ship, Star, Tunnel} from './gl/Objects';
import {lerp, orbit, Stage, Vec3} from './gl/Stage';
import timeline from './timeline.json';

export type SceneProps = {f: number; d: number; g: number};
const FPS = 30;
const ease = Easing.bezier(0.45, 0, 0.2, 1);
const ramp = (f: number, a: number, b: number, from = 0, to = 1, e = ease) =>
	interpolate(f, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: e});
const hit = (id: string) => timeline.hits.find((h) => h.id === id)!.frame;
const sceneFrom = (id: string) => timeline.scenes.find((s) => s.id === id)!.from;
const sec = (g: number) => g / FPS;

const Lights: React.FC<{warm?: number; keyPos?: Vec3}> = ({warm = 1, keyPos = [0, -3, -6]}) => (
	<>
		<ambientLight intensity={0.25} color="#8aa0c8" />
		<directionalLight position={keyPos} intensity={3.2 * warm} color="#ffb36a" />
		<directionalLight position={[4, 6, 8]} intensity={0.9} color="#9fc4ff" />
	</>
);

// 1 · COLD OPEN — a dark ring in the void, slowly revealed
export const Cold: React.FC<SceneProps> = ({g}) => {
	const t = ramp(g, 0, 330, 0, 1, Easing.linear);
	return (
		<Stage
			cam={{pos: orbit(lerp(78, 50, t), lerp(24, 12, t), lerp(3.5, 5, t)), target: [0, 0.4, 0], fov: 42, roll: 0.06}}
			sky={{mass: 1, disk: ramp(g, 20, 150, 0.05, 1), exposure: ramp(g, 0, 70, 0, 1), time: sec(g), tilt: 0.04}}
		/>
	);
};

// 2 · TITLE — same shot, the disk flares as the title lands
export const Title: React.FC<SceneProps> = ({g}) => {
	const t = ramp(g, 0, 330, 0, 1, Easing.linear);
	const flare = 1 + 0.6 * Math.exp(-Math.max(0, g - hit('titleIn')) / 18) * (g >= hit('titleIn') ? 1 : 0);
	return (
		<Stage
			cam={{pos: orbit(lerp(78, 50, t), lerp(24, 12, t), lerp(3.5, 5, t)), target: [0, 0.4, 0], fov: 42, roll: 0.06}}
			sky={{mass: 1, disk: flare, exposure: 0.75, time: sec(g), tilt: 0.04}}
		/>
	);
};

// 3 · DOĞUM — a blue giant → red supergiant → core collapse
export const Birth: React.FC<SceneProps> = ({f, g}) => {
	const from = sceneFrom('dogum');
	const swellAt = hit('biter') - from;
	const collapseAt = hit('collapse') - from - 6;
	const swell = ramp(f, swellAt, swellAt + 70);
	const crush = ramp(f, collapseAt, collapseAt + 9, 0, 1, Easing.in(Easing.cubic));
	const radius = lerp(lerp(2.6, 4.6, swell), 0.04, crush);
	const shake = crush > 0 && crush < 1 ? Math.sin(f * 7) * 0.08 : 0;
	const after = f - (collapseAt + 9);
	const cam: Vec3 = orbit(lerp(15, 12.5, ramp(f, 0, 290, 0, 1, Easing.linear)) + swell * 2, lerp(-12, 6, f / 290), 6 + shake * 10);
	return (
		<Stage cam={{pos: cam, target: [0, 0, 0], fov: 45}} sky={{mass: 0, disk: 0, stars: 0.9, band: 0.7, exposure: 1}}>
			<Lights warm={0.5} />
			{crush < 1 && (
				<Star
					radius={radius}
					time={sec(g)}
					hot={swell < 0.5 ? '#cfe6ff' : '#ffb15a'}
					cool={swell < 0.5 ? '#4f8dff' : '#b8240c'}
					bright={lerp(1.25, 1.0, swell) * (1 + crush * 3) * (0.97 + 0.03 * Math.sin(f * 0.9))}
					glow={1 + swell * 0.6 + crush * 4}
				/>
			)}
			{after >= 0 && (
				<>
					<Glow position={[0, 0, 0]} size={30 * Math.exp(-after / 10) + 2} color="#ffffff" amount={Math.exp(-after / 14)} />
					<Shell t={after / FPS} radius={after * 0.35} opacity={1} />
				</>
			)}
		</Stage>
	);
};

// 4 · GERİYE KALAN — the remnant expands, and in its heart space folds into a black hole
export const Remnant: React.FC<SceneProps> = ({f, g}) => {
	const birthAfter = sceneFrom('kalan') - (hit('collapse') - 6 + 9) + f;
	const mass = ramp(f, 4, 50);
	return (
		<Stage
			cam={{pos: orbit(lerp(26, 20, f / 123), lerp(10, 26, f / 123), lerp(6, 9, f / 123)), target: [0, 0, 0], fov: 48}}
			sky={{mass, disk: ramp(f, 30, 120, 0, 0.75), exposure: 1, time: sec(g), tilt: 0.12, stars: 1, band: 0.7}}
		>
			<Shell t={birthAfter / FPS} radius={birthAfter * 0.35} opacity={ramp(f, 40, 123, 0.9, 0.25)} />
			<Glow position={[0, 0, 0]} size={6} color="#ffffff" amount={ramp(f, 0, 20, 0.7, 0)} />
		</Stage>
	);
};

// 5 · YOLCULUK — a ship heads for the galactic centre (Sagittarius A*)
export const Journey: React.FC<SceneProps> = ({f, d, g}) => {
	const t = f / d;
	const camZ = lerp(150, 118, t);
	const camPos: Vec3 = [lerp(-5, 3, t), lerp(2.2, 1.4, t), camZ];
	const shipPos: Vec3 = [camPos[0] + lerp(3.6, 2.6, t), camPos[1] - 1.3, camZ - lerp(10, 14, t)];
	return (
		<Stage
			cam={{pos: camPos, target: [shipPos[0] * 0.15, 0, 0], fov: 40, roll: lerp(-0.05, 0.02, t)}}
			sky={{mass: 1, disk: 1.2, exposure: 1.05, time: sec(g), tilt: 0.28, steps: 120}}
		>
			<Lights warm={0.7} keyPos={[0, 0, -100]} />
			<pointLight position={[camPos[0] - 2, camPos[1] + 3, camPos[2] + 2]} intensity={220} distance={40} color="#cfe0ff" />
			<Ship position={shipPos} rotation={[0.03, lerp(0.25, 0.08, t), 0.12]} t={sec(g)} engine={1} />
		</Stage>
	);
};

// 6 · YAKLAŞMA — dive toward the ring, lensing grows
export const Approach: React.FC<SceneProps> = ({f, d, g}) => {
	const t = ramp(f, 0, d, 0, 1, Easing.bezier(0.3, 0, 0.6, 1));
	return (
		<Stage
			cam={{pos: orbit(lerp(42, 8.5, t), lerp(34, -18, t), lerp(9, 2.2, t)), target: [0, 0, 0], fov: lerp(46, 62, t), roll: lerp(0.08, -0.12, t)}}
			sky={{mass: 1, disk: 1.05, exposure: 1, time: sec(g), tilt: 0.05, steps: 220}}
		/>
	);
};

// 7 · SPAGETTİLEŞME — near a small black hole the tidal force tears you apart
export const Spaghetti: React.FC<SceneProps> = ({f, d, g}) => {
	const from = sceneFrom('spagetti');
	const dieAt = hit('die') - from;
	const spagAt = hit('spag') - from;
	const stretch = 1 + ramp(f, 10, dieAt, 0, 0.5) + ramp(f, dieAt, spagAt, 0, 3.2, Easing.in(Easing.quad)) + ramp(f, spagAt, d, 0, 1.6, Easing.in(Easing.quad));
	const y = lerp(4.4, 3.4, ramp(f, 0, d, 0, 1, Easing.in(Easing.quad)));
	const shake = f > dieAt ? Math.sin(f * 2.3) * 0.03 * ramp(f, dieAt, d) : 0;
	return (
		<Stage
			cam={{pos: [shake, 6.5 + shake, 13 - ramp(f, 0, d) * 1.5], target: [0, 2.2, 0], fov: 46, roll: 0.03}}
			sky={{mass: 1, disk: 0.3, exposure: 0.9, time: sec(g) * 3, tilt: 0.25, steps: 200}}
		>
			<Lights warm={1.2} keyPos={[0, -10, 2]} />
			<Astronaut position={[0, y, 0]} rotation={[0.15, sec(g) * 0.25, 0.08]} t={sec(g)} stretch={stretch} tint={ramp(f, dieAt, d, 0, 0.35)} scale={0.85} />
		</Stage>
	);
};

// 8 · OLAY UFKU — at a giant black hole you drift across without feeling a thing
export const Crossing: React.FC<SceneProps> = ({f, d, g}) => {
	const t = ramp(f, 0, d, 0, 1, Easing.bezier(0.4, 0, 0.7, 1));
	const r = lerp(5.2, 1.45, t);
	const cam = orbit(r, 18, 6);
	const dir: Vec3 = [-cam[0] / r, -cam[1] / r, -cam[2] / r];
	const ad = Math.min(2.4, r * 0.55);
	const astro: Vec3 = [cam[0] + dir[0] * ad + 0.2, cam[1] + dir[1] * ad - 0.1, cam[2] + dir[2] * ad];
	return (
		<Stage cam={{pos: cam, target: [0, 0, 0], fov: 60, roll: -0.05}} sky={{mass: 1, disk: 0.8, exposure: 1, time: sec(g), tilt: 0.08, steps: 240}}>
			<Lights warm={0.8} keyPos={[0, 0, 0.1]} />
			<Astronaut position={astro} rotation={[0.2, Math.PI + 0.3, 0.2]} t={sec(g) * 0.6} scale={0.16} opacity={ramp(f, d - 30, d, 1, 0)} />
		</Stage>
	);
};

// 9 · DIŞARIDAN — the outside view: slowing, reddening, fading at the edge
export const Outside: React.FC<SceneProps> = ({f, g}) => {
	const k = 1 - Math.exp(-f / 55);
	const r = 1.6 + 6 * (1 - k);
	const cam = orbit(24, -8, 9);
	const n: Vec3 = [cam[0] / 24, cam[1] / 24, cam[2] / 24];
	const pos: Vec3 = [n[0] * r + 0.35, n[1] * r + 1.2 * (1 - k) + 0.55, n[2] * r];
	return (
		<Stage cam={{pos: cam, target: [0.3, 0.3, 0], fov: 32}} sky={{mass: 1, disk: 0.9, exposure: 1, time: sec(g), tilt: 0.1}}>
			<Lights warm={1.3} keyPos={[-3, 10, 24]} />
			<pointLight position={[pos[0] + 2, pos[1] + 2, pos[2] + 4]} intensity={8} distance={12} color="#ffd0a0" />
			<Astronaut position={pos} rotation={[0.3, 0.8, -0.4]} t={k * 6} tint={ramp(k, 0.2, 0.97)} opacity={ramp(k, 0.85, 0.99, 1, 0.0)} scale={lerp(1.1, 0.75, k)} />
		</Stage>
	);
};

// 10 · TEKİLLİK — inside: every path leads forward to one point
export const Inside: React.FC<SceneProps> = ({f, d}) => {
	const D = d / FPS;
	const tt = f / FPS;
	const speed = 8 + 52 * (tt / D) ** 2; // accelerating fall (units / s)
	const travelled = 8 * tt + (52 * tt ** 3) / (3 * D * D);
	return (
		<Stage cam={{pos: [0, 0, 0], target: [0, 0, -10], fov: 70, roll: f * 0.004}} sky={{mass: 0, disk: 0, stars: 0, band: 0, exposure: 1}}>
			<Tunnel offset={travelled} speed={speed} t={tt} brightness={ramp(f, 0, 12, 0, 0.95)} />
			<Glow position={[0, 0, -60]} size={lerp(4, 40, ramp(f, 0, d, 0, 1, Easing.in(Easing.cubic)))} color="#fff3e0" amount={ramp(f, 0, d, 0.5, 1.6)} />
		</Stage>
	);
};

// 11 · BİLİNMEYEN — pull back into silence
export const Unknown: React.FC<SceneProps> = ({f, d, g}) => {
	const t = f / d;
	return (
		<Stage
			cam={{pos: orbit(lerp(24, 46, t), lerp(-40, -26, t), lerp(14, 8, t)), target: [0, 0, 0], fov: 40, roll: -0.1}}
			sky={{mass: 1, disk: 0.9, exposure: lerp(1, 0.75, t), time: sec(g) * 0.5, tilt: 0.06}}
		/>
	);
};

// 12 · FINAL — distant, dim, the question hangs
export const Final: React.FC<SceneProps> = ({f, g}) => (
	<Stage
		cam={{pos: orbit(lerp(70, 84, f / 277), lerp(-26, -20, f / 277), 6), target: [0, 0, 0], fov: 38}}
		sky={{mass: 1, disk: 0.8, exposure: ramp(f, 0, 40, 0.2, 0.45), time: sec(g) * 0.5, tilt: 0.05}}
	/>
);
