import { registerDll } from './registry.dll';

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col;
  if (h > 0.0) {
    col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  } else {
    col = mix(uHorizon, uHorizon * 0.75, clamp(-h * 3.0, 0.0, 1.0));
  }
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  float disc = smoothstep(0.9972, 0.9982, sd);
  float glow = pow(sd, 22.0) * 0.4 + pow(sd, 300.0) * 0.7;
  col += uSunColor * (glow + disc * 1.6);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export const PARTICLE_VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.2, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

export const PARTICLE_FRAG = /* glsl */ `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.12, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

registerDll({
  name: 'shaders.dll',
  version: '1.1.0',
  description: 'GLSL programs: procedural sky dome with sun glow, soft round particle sprites.',
  layer: 'render',
  sizeKB: 4,
  exports: ['SKY_VERT', 'SKY_FRAG', 'PARTICLE_VERT', 'PARTICLE_FRAG'],
  stats: () => '3 programs compiled',
});
