import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import React, {useLayoutEffect, useMemo} from 'react';
import * as THREE from 'three';
import {BH_FRAG, BH_VERT} from './blackhole.glsl';

export type Vec3 = [number, number, number];
export type CamPose = {pos: Vec3; target: Vec3; fov?: number; roll?: number};
export type SkyParams = {
	mass?: number;
	disk?: number;
	tilt?: number;
	stars?: number;
	band?: number;
	exposure?: number;
	redshift?: number;
	steps?: number;
	time?: number;
};

// Internal render size: the ray-marcher is expensive in software GL, so we render at 1280×720
// and let the browser upscale to 1920×1080 (grain + bloom overlays hide the softness).
export const RW = 1280;
export const RH = 720;

const Rig: React.FC<{cam: CamPose; sky: SkyParams}> = ({cam, sky}) => {
	const {camera, size} = useThree();
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: BH_VERT,
				fragmentShader: BH_FRAG,
				depthWrite: false,
				depthTest: false,
				uniforms: {
					uRes: {value: new THREE.Vector2(RW, RH)},
					uTime: {value: 0},
					uCamPos: {value: new THREE.Vector3()},
					uCamRot: {value: new THREE.Matrix3()},
					uTanHalfFov: {value: 0.5},
					uMass: {value: 1},
					uDisk: {value: 1},
					uDiskTilt: {value: 0},
					uStars: {value: 1},
					uBand: {value: 1},
					uExposure: {value: 1},
					uRedshift: {value: 0},
					uSteps: {value: 160},
				},
			}),
		[],
	);

	// Camera + uniforms are set synchronously for every Remotion frame.
	const cp = camera as THREE.PerspectiveCamera;
	cp.fov = cam.fov ?? 50;
	cp.aspect = size.width / size.height;
	cp.near = 0.05;
	cp.far = 2000;
	cp.position.set(...cam.pos);
	cp.up.set(Math.sin(cam.roll ?? 0), Math.cos(cam.roll ?? 0), 0);
	cp.lookAt(...cam.target);
	cp.updateProjectionMatrix();
	cp.updateMatrixWorld(true);

	const u = mat.uniforms;
	u.uCamPos.value.copy(cp.position);
	u.uCamRot.value.setFromMatrix4(cp.matrixWorld);
	u.uTanHalfFov.value = Math.tan(((cam.fov ?? 50) * Math.PI) / 360);
	u.uRes.value.set(size.width, size.height);
	u.uTime.value = sky.time ?? 0;
	u.uMass.value = sky.mass ?? 1;
	u.uDisk.value = sky.disk ?? 1;
	u.uDiskTilt.value = sky.tilt ?? 0;
	u.uStars.value = sky.stars ?? 1;
	u.uBand.value = sky.band ?? 1;
	u.uExposure.value = sky.exposure ?? 1;
	u.uRedshift.value = sky.redshift ?? 0;
	u.uSteps.value = sky.steps ?? 160;

	return (
		<mesh frustumCulled={false} renderOrder={-1000} material={mat}>
			<planeGeometry args={[2, 2]} />
		</mesh>
	);
};

const Exposure: React.FC = () => {
	const {gl} = useThree();
	useLayoutEffect(() => {
		gl.toneMapping = THREE.ACESFilmicToneMapping;
		gl.toneMappingExposure = 1.1;
	}, [gl]);
	return null;
};

export const Stage: React.FC<{
	cam: CamPose;
	sky: SkyParams;
	children?: React.ReactNode;
	style?: React.CSSProperties;
}> = ({cam, sky, children, style}) => {
	return (
		<div style={{position: 'absolute', inset: 0, overflow: 'hidden', background: '#000', ...style}}>
			<div style={{width: RW, height: RH, transform: `scale(${1920 / RW})`, transformOrigin: '0 0'}}>
				<ThreeCanvas width={RW} height={RH} gl={{antialias: true, preserveDrawingBuffer: true}} dpr={1}>
					<Exposure />
					<Rig cam={cam} sky={sky} />
					{children}
				</ThreeCanvas>
			</div>
		</div>
	);
};

// Helpers
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const orbit = (r: number, azDeg: number, elDeg: number, c: Vec3 = [0, 0, 0]): Vec3 => {
	const az = (azDeg * Math.PI) / 180;
	const el = (elDeg * Math.PI) / 180;
	return [c[0] + r * Math.cos(el) * Math.sin(az), c[1] + r * Math.sin(el), c[2] + r * Math.cos(el) * Math.cos(az)];
};
