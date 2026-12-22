// three.js actors for the documentary: a dying star, its supernova shell, a spaceship,
// an astronaut and the "inside the horizon" light tunnel. All deterministic (seeded), so
// every Remotion frame renders identically on every machine.
import React, {useMemo} from 'react';
import * as THREE from 'three';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

// ── Star with boiling granulation, limb darkening and a corona billboard ─────────────────────
const STAR_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec3 vView;
void main() {
	vN = normalize(normalMatrix * normal);
	vP = position;
	vec4 mv = modelViewMatrix * vec4(position, 1.0);
	vView = normalize(-mv.xyz);
	gl_Position = projectionMatrix * mv;
}`;
const STAR_FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uHot; uniform vec3 uCool; uniform float uBright;
varying vec3 vN; varying vec3 vP; varying vec3 vView;
float h(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);vec3 u=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),u.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),u.x),u.y),
 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),u.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),u.x),u.y),u.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.1+3.1;a*=.5;}return s;}
void main(){
	vec3 p = normalize(vP);
	float g = fbm(p * 6.0 + vec3(0.0, uTime * 0.25, uTime * 0.1));
	float cells = fbm(p * 22.0 - uTime * 0.4);
	float spots = smoothstep(0.62, 0.75, fbm(p * 3.0 + 11.0 + uTime * 0.05));
	float mu = max(dot(normalize(vN), vView), 0.0);
	float limb = pow(mu, 0.55);
	vec3 c = mix(uCool, uHot, g * 0.8 + cells * 0.35) * (0.55 + 0.75 * limb);
	c *= 1.0 - spots * 0.55;
	c += uHot * pow(1.0 - mu, 3.0) * 0.6;
	gl_FragColor = vec4(c * uBright, 1.0);
}`;

const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAmt; varying vec2 vUv;
void main(){ float d = length(vUv - 0.5) * 2.0; float a = exp(-d * d * 3.5) * 0.9 + exp(-d * 9.0) * 0.6; gl_FragColor = vec4(uColor * a * uAmt, 1.0); }`;
const UV_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

export const Glow: React.FC<{position: [number, number, number]; size: number; color: string; amount: number}> = ({position, size, color, amount}) => {
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: UV_VERT,
				fragmentShader: GLOW_FRAG,
				transparent: true,
				blending: THREE.AdditiveBlending,
				depthWrite: false,
				uniforms: {uColor: {value: new THREE.Color()}, uAmt: {value: 1}},
			}),
		[],
	);
	mat.uniforms.uColor.value.set(color);
	mat.uniforms.uAmt.value = amount;
	return (
		<sprite position={position} scale={[size, size, 1]}>
			<primitive object={mat} attach="material" />
		</sprite>
	);
};

export const Star: React.FC<{
	radius: number;
	time: number;
	hot: string;
	cool: string;
	bright?: number;
	glow?: number;
	position?: [number, number, number];
}> = ({radius, time, hot, cool, bright = 1, glow = 1, position = [0, 0, 0]}) => {
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: STAR_VERT,
				fragmentShader: STAR_FRAG,
				toneMapped: false,
				uniforms: {uTime: {value: 0}, uHot: {value: new THREE.Color()}, uCool: {value: new THREE.Color()}, uBright: {value: 1}},
			}),
		[],
	);
	mat.uniforms.uTime.value = time;
	mat.uniforms.uHot.value.set(hot);
	mat.uniforms.uCool.value.set(cool);
	mat.uniforms.uBright.value = bright;
	return (
		<group position={position}>
			<mesh scale={radius} rotation={[0.3, time * 0.05, 0]}>
				<sphereGeometry args={[1, 96, 64]} />
				<primitive object={mat} attach="material" />
			</mesh>
			<Glow position={[0, 0, 0]} size={radius * 5.5} color={hot} amount={0.55 * glow} />
		</group>
	);
};

let DOT: THREE.Texture | null = null;
const dotTexture = () => {
	if (DOT) return DOT;
	const n = 64;
	const data = new Uint8Array(n * n * 4);
	for (let y = 0; y < n; y++)
		for (let x = 0; x < n; x++) {
			const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
			const a = Math.max(0, Math.exp(-d * d * 5) - 0.007);
			data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
		}
	DOT = new THREE.DataTexture(data, n, n);
	DOT.needsUpdate = true;
	return DOT;
};

// ── Supernova / remnant shell: radial particles with per-particle speed + colour ──────────────
export const Shell: React.FC<{t: number; count?: number; radius: number; opacity: number; seed?: number}> = ({t, count = 9000, radius, opacity, seed = 7}) => {
	const {geo, mat} = useMemo(() => {
		const r = rng(seed);
		const pos = new Float32Array(count * 3);
		const col = new Float32Array(count * 3);
		const dirs = new Float32Array(count * 3);
		const spd = new Float32Array(count);
		const palette = [new THREE.Color('#ff6a2b'), new THREE.Color('#ffd27a'), new THREE.Color('#6fc3ff'), new THREE.Color('#ff3d6e'), new THREE.Color('#ffffff')];
		for (let i = 0; i < count; i++) {
			const u = r() * 2 - 1;
			const a = r() * Math.PI * 2;
			const s = Math.sqrt(1 - u * u);
			// clumpy filaments: perturb direction with low-frequency lobes
			const lobe = 0.75 + 0.25 * Math.sin(a * 5 + u * 7) * Math.cos(u * 4);
			dirs.set([s * Math.cos(a), u, s * Math.sin(a)], i * 3);
			spd[i] = lobe * (0.7 + 0.3 * r());
			const c = palette[Math.floor(r() * palette.length)];
			col.set([c.r, c.g, c.b], i * 3);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('color', new THREE.BufferAttribute(col, 3));
		g.userData = {dirs, spd};
		const m = new THREE.PointsMaterial({size: 0.07, map: dotTexture(), alphaTest: 0.01, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true});
		return {geo: g, mat: m};
	}, [count, seed]);
	const p = geo.getAttribute('position') as THREE.BufferAttribute;
	const {dirs, spd} = geo.userData as {dirs: Float32Array; spd: Float32Array};
	for (let i = 0; i < count; i++) {
		const rr = radius * spd[i] * (0.92 + 0.08 * Math.sin(i * 1.7 + t));
		p.setXYZ(i, dirs[i * 3] * rr, dirs[i * 3 + 1] * rr, dirs[i * 3 + 2] * rr);
	}
	p.needsUpdate = true;
	mat.opacity = opacity;
	return <points geometry={geo} material={mat} frustumCulled={false} />;
};

// ── Spaceship: long hull, rotating habitat ring, engine glow ─────────────────────────────────
export const Ship: React.FC<{position: [number, number, number]; rotation?: [number, number, number]; t: number; scale?: number; engine?: number}> = ({position, rotation = [0, 0, 0], t, scale = 1, engine = 1}) => {
	const hull = '#c9ccd2';
	const dark = '#3a3f4a';
	return (
		<group position={position} rotation={rotation} scale={scale}>
			{/* main spine along -z (nose forward) */}
			<mesh rotation={[Math.PI / 2, 0, 0]}>
				<cylinderGeometry args={[0.32, 0.38, 6, 24]} />
				<meshStandardMaterial color={hull} metalness={0.7} roughness={0.35} />
			</mesh>
			<mesh position={[0, 0, -3.6]} rotation={[-Math.PI / 2, 0, 0]}>
				<coneGeometry args={[0.32, 1.2, 24]} />
				<meshStandardMaterial color={hull} metalness={0.7} roughness={0.3} />
			</mesh>
			{/* cockpit band */}
			<mesh position={[0, 0, -2.6]} rotation={[Math.PI / 2, 0, 0]}>
				<cylinderGeometry args={[0.34, 0.34, 0.25, 24]} />
				<meshStandardMaterial color="#0d1118" emissive="#5fd0ff" emissiveIntensity={0.8} />
			</mesh>
			{/* habitat ring */}
			<group position={[0, 0, -0.6]} rotation={[0, 0, t * 0.35]}>
				<mesh>
					<torusGeometry args={[1.7, 0.16, 16, 96]} />
					<meshStandardMaterial color={hull} metalness={0.6} roughness={0.4} />
				</mesh>
				{[0, 1, 2, 3].map((k) => (
					<mesh key={k} rotation={[0, 0, (k * Math.PI) / 2]}>
						<boxGeometry args={[3.4, 0.07, 0.07]} />
						<meshStandardMaterial color={dark} metalness={0.5} roughness={0.5} />
					</mesh>
				))}
				{Array.from({length: 24}).map((_, k) => {
					const a = (k / 24) * Math.PI * 2;
					return (
						<mesh key={k} position={[Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0.17]}>
							<boxGeometry args={[0.08, 0.08, 0.02]} />
							<meshBasicMaterial color="#ffd9a0" toneMapped={false} />
						</mesh>
					);
				})}
			</group>
			{/* tanks */}
			{[-1, 1].map((s) => (
				<mesh key={s} position={[s * 0.55, 0, 1.6]} rotation={[Math.PI / 2, 0, 0]}>
					<capsuleGeometry args={[0.22, 1.6, 8, 16]} />
					<meshStandardMaterial color={dark} metalness={0.5} roughness={0.6} />
				</mesh>
			))}
			{/* engines */}
			<mesh position={[0, 0, 3.15]} rotation={[Math.PI / 2, 0, 0]}>
				<cylinderGeometry args={[0.45, 0.3, 0.5, 24]} />
				<meshStandardMaterial color={dark} metalness={0.8} roughness={0.3} />
			</mesh>
			<Glow position={[0, 0, 3.6]} size={2.2 * engine} color="#7fc8ff" amount={0.9 * engine} />
			<Glow position={[0, 0, 4.4]} size={1.2 * engine} color="#ffffff" amount={0.5 * engine} />
		</group>
	);
};

// ── Astronaut built from primitives; `stretch` > 1 elongates along local y (tidal axis) ───────
export const Astronaut: React.FC<{
	position: [number, number, number];
	rotation?: [number, number, number];
	t: number;
	stretch?: number;
	tint?: number; // 0 = white suit, 1 = deep red (redshift)
	opacity?: number;
	scale?: number;
}> = ({position, rotation = [0, 0, 0], t, stretch = 1, tint = 0, opacity = 1, scale = 1}) => {
	const suit = new THREE.Color('#e9e7e2').lerp(new THREE.Color('#7a0d05'), tint);
	const trim = new THREE.Color('#ff6b1a').lerp(new THREE.Color('#3a0402'), tint);
	const visor = new THREE.Color('#d9a441').lerp(new THREE.Color('#2a0300'), tint);
	const transparent = opacity < 1;
	const m = (c: THREE.Color, metal = 0.1, rough = 0.6) => (
		<meshStandardMaterial color={c} metalness={metal} roughness={rough} transparent={transparent} opacity={opacity} />
	);
	const sway = Math.sin(t * 0.8) * 0.15;
	const squash = 1 / Math.sqrt(stretch);
	return (
		<group position={position} rotation={rotation} scale={[scale * squash, scale * stretch, scale * squash]}>
			{/* torso */}
			<mesh position={[0, 0.2, 0]}>
				<capsuleGeometry args={[0.42, 0.7, 8, 20]} />
				{m(suit)}
			</mesh>
			{/* backpack */}
			<mesh position={[0, 0.3, -0.42]}>
				<boxGeometry args={[0.7, 0.9, 0.3]} />
				{m(suit, 0.2, 0.5)}
			</mesh>
			{/* chest panel */}
			<mesh position={[0, 0.35, 0.4]}>
				<boxGeometry args={[0.36, 0.22, 0.08]} />
				{m(trim, 0.3, 0.4)}
			</mesh>
			{/* helmet */}
			<mesh position={[0, 1.08, 0]}>
				<sphereGeometry args={[0.4, 32, 24]} />
				{m(suit, 0.1, 0.4)}
			</mesh>
			<mesh position={[0, 1.08, 0.12]} scale={[0.85, 0.7, 0.8]}>
				<sphereGeometry args={[0.4, 32, 24]} />
				<meshStandardMaterial color={visor} metalness={1} roughness={0.12} transparent={transparent} opacity={opacity} />
			</mesh>
			{/* arms */}
			{[-1, 1].map((s) => (
				<group key={s} position={[s * 0.52, 0.55, 0]} rotation={[0.3 + sway * s, 0, s * (0.55 + sway)]}>
					<mesh position={[0, -0.38, 0]}>
						<capsuleGeometry args={[0.15, 0.55, 6, 12]} />
						{m(suit)}
					</mesh>
					<mesh position={[0, -0.78, 0]}>
						<sphereGeometry args={[0.15, 12, 10]} />
						{m(trim, 0.2, 0.5)}
					</mesh>
				</group>
			))}
			{/* legs */}
			{[-1, 1].map((s) => (
				<group key={s} position={[s * 0.22, -0.45, 0]} rotation={[s * 0.15 - sway * 0.5, 0, s * 0.12]}>
					<mesh position={[0, -0.42, 0]}>
						<capsuleGeometry args={[0.17, 0.62, 6, 12]} />
						{m(suit)}
					</mesh>
					<mesh position={[0, -0.86, 0.06]}>
						<boxGeometry args={[0.3, 0.18, 0.42]} />
						{m(trim, 0.2, 0.5)}
					</mesh>
				</group>
			))}
		</group>
	);
};

// ── Light tunnel inside the horizon: streaks rushing toward a single point ────────────────────
export const Tunnel: React.FC<{offset: number; speed: number; t: number; brightness: number; count?: number}> = ({offset, speed, t, brightness, count = 1400}) => {
	const {mesh, data} = useMemo(() => {
		const r = rng(99);
		const geo = new THREE.BoxGeometry(0.03, 0.03, 1);
		const mat = new THREE.MeshBasicMaterial({vertexColors: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false});
		const im = new THREE.InstancedMesh(geo, mat, count);
		im.frustumCulled = false;
		const d = Array.from({length: count}, () => ({a: r() * Math.PI * 2, rad: 0.6 + r() * 5, z: r() * 120, len: 1 + r() * 5, hue: r()}));
		const pal = [new THREE.Color('#ffb36b'), new THREE.Color('#ff5a2b'), new THREE.Color('#ffe7c2'), new THREE.Color('#8fd3ff')];
		d.forEach((p, i) => im.setColorAt(i, pal[Math.floor(p.hue * pal.length)]));
		return {mesh: im, data: d};
	}, [count]);
	const o = new THREE.Object3D();
	data.forEach((p, i) => {
		const z = -((p.z + offset) % 120); // 0 → -120 (into the screen), wraps
		const depth = -z / 120;
		const rad = p.rad * (1 - depth * 0.92); // funnel toward the singularity
		o.position.set(Math.cos(p.a + t * 0.6 * (1 - depth)) * rad, Math.sin(p.a + t * 0.6 * (1 - depth)) * rad, z);
		o.lookAt(0, 0, -200);
		o.scale.set(1, 1, p.len * (0.5 + speed * 0.05));
		o.updateMatrix();
		mesh.setMatrixAt(i, o.matrix);
	});
	mesh.instanceMatrix.needsUpdate = true;
	(mesh.material as THREE.MeshBasicMaterial).opacity = brightness;
	return <primitive object={mesh} />;
};
