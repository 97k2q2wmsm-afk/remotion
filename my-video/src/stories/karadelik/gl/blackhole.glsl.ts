// Full-screen Schwarzschild black-hole ray-marcher (units: Schwarzschild radius rs = 1).
// Light rays are bent with the classic photon-geodesic acceleration a = -1.5·h²·r̂/r⁴ (h = |r × v|),
// which reproduces the photon sphere (1.5 rs), the shadow (~2.6 rs) and Einstein-ring lensing.
// A thin accretion disk (ISCO 3 rs → 14 rs) has Keplerian swirl, Doppler beaming and gravitational
// redshift. Background stars + a Milky-Way band are looked up in the ray's FINAL direction, so they
// are lensed for free.

export const BH_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

export const BH_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform mat3 uCamRot;
uniform float uTanHalfFov;
uniform float uMass;      // 0 = flat space (no hole), 1 = full black hole
uniform float uDisk;      // accretion disk brightness
uniform float uDiskTilt;  // radians, tilts disk plane around x
uniform float uStars;     // star brightness
uniform float uBand;      // milky way band brightness
uniform float uExposure;
uniform float uRedshift;  // extra global redshift (outside-observer look)
uniform float uSteps;

float hash13(vec3 p) {
	p = fract(p * 0.1031);
	p += dot(p, p.zyx + 31.32);
	return fract((p.x + p.y) * p.z);
}
float hash12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
	return s;
}
float vnoise3(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	vec3 u = f * f * (3.0 - 2.0 * f);
	float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y);
	float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y);
	return mix(a, b, u.z);
}

// Star layer: one candidate star per cell on a direction grid.
vec3 starLayer(vec3 d, float scale) {
	vec3 p = d * scale;
	vec3 c = floor(p);
	vec3 f = fract(p) - 0.5;
	float h = hash13(c);
	if (h < 0.82) return vec3(0.0);
	vec3 off = vec3(hash13(c + 7.1), hash13(c + 3.7), hash13(c + 1.3)) - 0.5;
	float dist = length(f - off * 0.7);
	float mag = pow((h - 0.82) / 0.18, 3.0);
	float core = exp(-dist * dist * 600.0) * (0.4 + 3.5 * mag);
	vec3 tint = mix(vec3(1.0, 0.78, 0.55), vec3(0.65, 0.8, 1.0), hash13(c + 11.0));
	return tint * core;
}

vec3 sky(vec3 d) {
	vec3 col = vec3(0.0);
	col += starLayer(d, 70.0) * 1.6 + starLayer(d, 150.0) * 1.1 + starLayer(d, 300.0) * 0.7 + starLayer(d, 600.0) * 0.45;
	col *= uStars;
	// Milky-Way band around a tilted great circle
	vec3 bandN = normalize(vec3(0.25, 1.0, 0.35));
	float lat = dot(d, bandN);
	float band = exp(-lat * lat * 60.0);
	vec2 bp = vec2(atan(d.z, d.x) * 3.0, lat * 9.0);
	float dust = fbm(bp * 2.0);
	float glow = band * (0.35 + 0.9 * fbm(bp * 0.8 + 3.0));
	float lanes = smoothstep(0.45, 0.75, dust) * band;
	vec3 bandCol = mix(vec3(0.22, 0.28, 0.45), vec3(0.85, 0.68, 0.55), fbm(bp * 0.5 + 9.0));
	col += uBand * (bandCol * glow * 0.09 - lanes * 0.04 * bandCol);
	col += uBand * starLayer(d, 900.0) * band * 2.0;
	// faint nebula wash
	float neb = fbm(vec2(atan(d.y, d.x), d.z) * 1.7 + 4.0);
	col += uBand * 0.02 * vec3(0.25, 0.08, 0.18) * neb;
	return max(col, 0.0);
}

vec3 blackbody(float t) {
	// t in 0..1  (cool red → orange → white-hot)
	vec3 c = mix(vec3(0.55, 0.06, 0.02), vec3(1.0, 0.42, 0.08), smoothstep(0.0, 0.45, t));
	c = mix(c, vec3(1.0, 0.86, 0.62), smoothstep(0.4, 0.8, t));
	c = mix(c, vec3(0.95, 0.97, 1.0), smoothstep(0.8, 1.0, t));
	return c;
}

mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); }

void main() {
	vec2 ndc = vUv * 2.0 - 1.0;
	ndc.x *= uRes.x / uRes.y;
	vec3 dir = normalize(uCamRot * vec3(ndc * uTanHalfFov, -1.0));
	vec3 pos = uCamPos;

	mat3 tilt = rotX(uDiskTilt);
	mat3 untilt = rotX(-uDiskTilt);
	// work in disk space (disk on y = 0)
	pos = untilt * pos;
	dir = untilt * dir;

	vec3 col = vec3(0.0);
	float alpha = 1.0; // remaining transmittance
	bool captured = false;
	float minR = 1e9;

	if (uMass > 0.001) {
		vec3 h3 = cross(pos, dir);
		float h2 = dot(h3, h3);
		int N = int(uSteps);
		for (int i = 0; i < 400; i++) {
			if (i >= N) break;
			float r = length(pos);
			minR = min(minR, r);
			if (r < 1.0) { captured = true; break; }
			if (r > 60.0 && dot(pos, dir) > 0.0) break;
			float dt = clamp(0.08 * r, 0.03, 2.5);
			vec3 prev = pos;
			vec3 acc = -1.5 * uMass * h2 * pos / pow(r, 5.0);
			dir += acc * dt;
			pos += dir * dt;
			// disk crossing
			if (uDisk > 0.0 && prev.y * pos.y < 0.0) {
				float t = prev.y / (prev.y - pos.y);
				vec3 hit = mix(prev, pos, t);
				float rr = length(hit.xz);
				if (rr > 3.0 && rr < 14.0) {
					float ang = atan(hit.z, hit.x);
					float omega = 2.2 / pow(rr, 1.5);
					float swirl = ang + uTime * omega * 4.0;
					float n = fbm(vec2(swirl * 3.0, log(rr) * 9.0)) ;
					float n2 = fbm(vec2(swirl * 9.0 + 3.0, rr * 2.4));
					float ring = smoothstep(3.0, 3.6, rr) * (1.0 - smoothstep(9.0, 14.0, rr));
					float temp = pow(3.0 / rr, 0.75);
					// Doppler: disk orbital velocity (prograde, around +y)
					vec3 vel = normalize(vec3(-hit.z, 0.0, hit.x)) * sqrt(0.5 / rr);
					float dop = 1.0 / (1.0 - dot(vel, -normalize(dir)) * 1.6);
					float grav = sqrt(max(0.0, 1.0 - 1.0 / rr));
					float boost = pow(dop, 3.0) * grav;
					float dens = ring * (0.35 + 0.9 * n) * (0.6 + 0.6 * n2);
					vec3 c = blackbody(clamp(temp * dop * grav * 1.05 - uRedshift * 0.4, 0.0, 1.0)) * dens * boost * 1.5 * uDisk;
					float a = clamp(dens * 1.4, 0.0, 0.97);
					col += alpha * c;
					alpha *= 1.0 - a;
					if (alpha < 0.02) break;
				}
			}
		}
	}

	if (!captured) {
		vec3 d = normalize(tilt * dir);
		col += alpha * sky(d);
	}
	// photon-ring glow + soft halo
	if (uMass > 0.001 && !captured) {
		float pr = exp(-pow((minR - 1.55) * 6.0, 2.0));
		col += alpha * vec3(1.0, 0.75, 0.5) * pr * 0.5 * uDisk;
		col += alpha * vec3(0.9, 0.5, 0.25) * 0.03 * uDisk / (1.0 + minR * minR * 0.08);
	}

	// outside-observer redshift: shift toward deep red and dim
	col = mix(col, vec3(dot(col, vec3(0.6, 0.3, 0.1))) * vec3(1.0, 0.25, 0.12), clamp(uRedshift, 0.0, 1.0));

	col *= uExposure;
	// ACES-ish filmic tone map
	col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
	col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
	gl_FragColor = vec4(col, 1.0);
}
`;
