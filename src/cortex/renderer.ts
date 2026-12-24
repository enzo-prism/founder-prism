// Live ASCII film behind the homepage. The same 20,484 cortex points play every
// scene: the brain, a warp tunnel of voices, light through a prism, an orbit and
// founders' faces. Faces need finer detail, so extra points join in for them.
//
// Pipeline (WebGL2):
//   1. scene   – the fsaverage5 cortex and its effects are drawn as points into a
//                small buffer at twice the character grid, storing
//                (luminance, spectral energy, hue, glyph ramp) per sample.
//   2. cells   – one fragment per character filters a 4×4 neighbourhood and
//                picks the glyph and its colour.
//   3. ascii   – every screen pixel draws its cell's glyph from a monospace atlas.
//   4. bloom   – the glyph layer is downsampled and blurred, and fades slowly, so
//                moving light leaves a trail.
//   5. output  – prism fringes (cyan / magenta channel split), bloom and an edge
//                fade are composited onto a transparent canvas.
//
// Story: white light enters from the left, splits in a prism, and the spectrum
// assembles into the cortex. Afterwards new "insights" travel the same path and
// fire synaptic waves where they land. The pointer tilts the brain and lights
// what it looks at; a click fires a wave. The page sets the current shapes, how
// far one has turned into the next, and the camera with setScene().

const RAMPS = [" .:;=+*ox%#@", " .:+*#", " .-=+#"] as const;
const ATLAS_COLUMNS = 12;
const PULSES = 10;
const STREAM_SLOTS = 2;
const STREAM_POINTS = 280;
const STAR_POINTS = 260;
const ORBIT_POINTS = 340;
const PRISM_POINTS = 420;
const BEAM_POINTS = 180;
const SHOCKS = 4;
// Faces are drawn with this many times the cortex points.
const COPIES = 3;

// Timeline of the opening sequence, in seconds.
export const INTRO = {
  beam: 0.15,
  flightStart: 0.35,
  spread: 1.15,
  flight: 1.2,
  wake: 2.55,
  done: 3.4,
};

// Shapes the cortex points can take.
export const SHAPE = { brain: 0, tunnel: 1, light: 2, orbit: 3, face: 4 } as const;

/** A picture and where it goes: centre x and y, then half its width and height. */
export type Face = { key: string; box: [number, number, number, number] };

/** Positions are fractions of the frame, from -1 to 1, with y up. */
export type Scene = {
  from: number;
  to: number;
  /** 0 is `from`, 1 is `to`. */
  mix: number;
  /** Distance travelled down the tunnel. */
  fly: number;
  /** Rotation of the orbit, in radians. */
  spin: number;
  scale: number;
  center: [number, number];
  prism: [number, number];
  prismScale: number;
  prismGlow: number;
  orbit: [number, number, number, number];
  /** Lines from the middle of the orbit: how many, and the angle of the first. */
  spokes?: [number, number];
  /** Pictures for SHAPE.face, by the key given to addPicture(). */
  fromFace?: Face;
  toFace?: Face;
  /** Scroll speed from 0 to 1. Stretches light and parts its colours. */
  rush?: number;
  /** 1 while a founder is speaking. */
  voice?: number;
  /** Overall brightness, so text can sit on top. */
  level: number;
};

const SHARED = /* glsl */ `
uniform mat3 uView;
uniform vec2 uProj;
uniform vec3 uCenter;
uniform float uTime;
uniform float uAspect;
uniform vec3 uPrism;
uniform float uBeamStart;
uniform vec3 uMouse;

vec4 toClip(vec3 v) {
  return vec4(v.x * uProj.x, v.y * uProj.y, clamp(-v.z * 0.3, -0.99, 0.99), 1.0);
}

float ease(float x) {
  return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
}

// White light along the beam, refracted at the prism, then fanned by hue.
const float SPLIT = 0.34;
vec3 lightPath(float u, vec3 target, float hue, float seed) {
  vec3 start = vec3(uBeamStart - seed * 0.25, uPrism.y + (seed - 0.5) * 0.012, uPrism.z);
  if (u < SPLIT) return mix(start, uPrism, u / SPLIT);
  float k = (u - SPLIT) / (1.0 - SPLIT);
  float angle = (0.5 - hue) * 1.05;
  vec3 bend = uPrism + vec3(cos(angle), sin(angle), 0.0) * 0.95;
  return mix(mix(uPrism, bend, k), mix(bend, target, k), k);
}
`;

const CORTEX_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aFold;
layout(location = 3) in float aSeed;
${SHARED}
uniform float uIntro;
uniform float uFoldScale;
uniform float uPointSize;
uniform vec4 uPulse[${PULSES}];
uniform vec3 uShape; // from, to, mix
uniform float uFly;
uniform float uSpin;
uniform vec4 uRing;
uniform vec2 uHalf; // half the frame, in view units
uniform vec2 uCount; // points in the cortex, points drawn
uniform float uSamples; // width of the scene buffer
uniform sampler2D uFaceA;
uniform sampler2D uFaceB;
uniform vec4 uBoxA;
uniform vec4 uBoxB;
uniform vec2 uTilt;
uniform vec2 uSpokes;
uniform float uRush;
uniform float uVoice;
uniform vec3 uShock[${SHOCKS}]; // where, when
out vec4 vData;

const float TAU = 6.28318;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

// A point's place and look in one shape.
struct Look { vec3 p; float lum; float energy; float hue; float set; float size; };

// Streaks of light rushing past the camera.
Look tunnel(float id) {
  float ray = floor(id / 7.0);
  float along = mod(id, 7.0);
  float d = fract(hash(ray + 0.3) - uFly - uTime * 0.012 + along * 0.006 * (1.0 + uRush * 3.0));
  float z = mix(0.05, 1.0, d);
  float angle = hash(ray + 7.1) * TAU + uFly * 0.35;
  float radius = 0.17 + 0.5 * sqrt(hash(ray + 3.7));
  vec2 xy = vec2(cos(angle), sin(angle)) * radius * 0.62 / z;
  xy.x *= max(uHalf.x, 1.0);
  xy.y *= max(uHalf.y * 0.85, 1.0);
  float near = 1.0 - d;
  float tail = 1.0 - along / 8.0;
  float spark = step(0.8, hash(ray + 11.0));
  Look o;
  o.p = vec3(xy, -1.0 + near);
  o.lum = (0.1 + 1.25 * near * near) * tail * smoothstep(1.0, 0.9, d);
  o.energy = clamp(spark + near * 0.8, 0.0, 1.0);
  o.hue = fract(angle / TAU + 0.1);
  o.set = near > 0.75 ? 1.0 : 2.0;
  o.size = 1.0 + floor(near * near * 3.4);
  return o;
}

// White light enters on the left, leaves the prism as a spectrum.
Look light(float id) {
  float seed = hash(id + 1.7);
  float beam = step(seed, 0.2);
  float u = fract(hash(id + 5.1) + uTime * mix(0.09, 0.34, beam));
  Look o;
  if (beam > 0.5) {
    vec3 start = vec3(-uHalf.x * 1.05, uPrism.y + 0.05 * uHalf.y, 0.0);
    o.p = mix(start, uPrism, u);
    o.p.y += (hash(id + 2.2) - 0.5) * 0.035;
    o.lum = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(u * 40.0 - uTime * 6.0), 3.0);
    o.energy = 0.04;
    o.hue = 0.0;
    o.set = 3.0;
  } else {
    float band = floor(hash(id + 9.4) * 9.0);
    float hue = (band + (hash(id + 4.9) - 0.5) * 0.55 + 0.5) / 9.0;
    float angle = (0.5 - hue) * 0.95;
    float reach = u * u * 0.4 + u * 0.6;
    o.p = uPrism + vec3(cos(angle), sin(angle), 0.0) * (0.08 + reach * uHalf.x * 1.5);
    o.lum = (1.1 - 0.4 * u) * (0.72 + 0.28 * sin(u * 26.0 - uTime * 4.0 + band));
    o.energy = 1.0;
    o.hue = clamp(hue, 0.0, 1.0);
    o.set = 2.0;
  }
  o.size = beam > 0.5 ? 1.0 : 1.0 + step(u, 0.45);
  return o;
}

// A ring of light with particles running round it.
Look orbit(float id) {
  Look o;
  if (uSpokes.x > 0.0 && hash(id + 3.3) < 0.36) {
    // Answers running out to every app.
    float spoke = floor(hash(id + 4.4) * uSpokes.x);
    float angle = spoke / uSpokes.x * TAU + uSpokes.y;
    float u = hash(id + 5.5);
    float packet = pow(0.5 + 0.5 * cos((u - uTime * 0.32 + hash(spoke) * 3.0) * TAU), 18.0);
    vec2 way = vec2(cos(angle), -sin(angle));
    o.p = vec3(uRing.xy + way * uRing.zw * (0.3 + u * 0.7), -0.7);
    o.p.xy += (vec2(hash(id + 6.6), hash(id + 7.7)) - 0.5) * 0.03 * (1.0 + packet);
    o.lum = (0.16 + packet) * smoothstep(0.1, 0.75, u);
    o.energy = 1.0;
    o.hue = spoke / uSpokes.x;
    o.set = 2.0;
    o.size = 1.0 + step(0.5, packet);
    return o;
  }
  float a = hash(id + 2.9) * TAU + uTime * 0.07 + uSpin;
  float b = hash(id + 8.3) * TAU;
  float spread = pow(hash(id + 6.1), 2.6);
  float tube = 0.03 + spread * 0.34;
  float r = 1.0 + cos(b) * tube;
  o.p = vec3(uRing.xy + vec2(cos(a), sin(a)) * uRing.zw * r, -sin(a) * 0.6 + sin(b) * tube);
  float comet = pow(0.5 + 0.5 * cos(a * 3.0 - uTime * 0.9), 14.0);
  o.lum = (1.0 - spread * 0.85) * (0.55 + 0.25 * -sin(a) + 0.7 * comet);
  o.energy = clamp(0.35 + comet, 0.0, 1.0);
  o.hue = 0.5 + 0.5 * sin(a + uTime * 0.2);
  o.set = spread < 0.2 ? 1.0 : 2.0;
  o.size = 1.0;
  return o;
}

// A picture made of points: one point per small square, darkness left empty.
Look face(float id, sampler2D picture, vec4 box) {
  Look o = Look(vec3(box.xy, 0.0), 0.0, 0.0, 0.5, 1.0, 1.0);
  float cols = floor(sqrt(uCount.y * box.z / box.w));
  float rows = floor(uCount.y / cols);
  int cells = int(cols * rows);
  if (int(id) >= cells) return o;
  int cell = (int(id) * 7919) % cells;
  vec2 at = vec2(float(cell % int(cols)), float(cell / int(cols)));
  vec2 uv = (at + 0.5) / vec2(cols, rows);
  vec4 ink = textureLod(picture, uv, 0.0);
  float depth = textureLod(picture, uv, 4.0).r;
  vec2 to = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  o.p = vec3(box.xy + to * box.zw, depth * 0.5);
  // The head turns a little toward the pointer.
  o.p.xy += vec2(uTilt.x, -uTilt.y) * (depth - 0.25) * 0.22;
  o.p.x += sin(uTime * 0.6 + depth * 2.0) * 0.012 * depth;
  float scan = pow(max(0.0, cos(to.x * 1.6 - to.y * 2.4 - uTime * 0.8)), 22.0);
  o.lum = ink.r * (1.0 + scan * 0.25);
  // Speech leaves the mouth as rings of colour.
  float away = length((to - vec2(0.0, -0.05)) * vec2(box.z / box.w, 1.0));
  float ring = pow(0.5 + 0.5 * sin(away * 17.0 - uTime * 11.0), 6.0) * uVoice * smoothstep(1.7, 0.1, away);
  o.lum += (ring * 0.55 + uVoice * 0.06) * step(0.04, ink.r);
  float drift = smoothstep(0.35, 1.0, sin(to.x * 1.9 + to.y * 1.4 - uTime * 0.45)) * 0.4;
  o.energy = clamp(ink.g + drift + ring, 0.0, 1.0);
  o.hue = clamp((ink.g * ink.b + (drift + ring) * clamp(0.5 + to.x * 0.7, 0.0, 1.0)) / max(ink.g + drift + ring, 0.001), 0.0, 1.0);
  o.size = ceil(box.z * uProj.x * uSamples / cols + 0.15);
  return o;
}

Look shape(float kind, float id, Look brain, bool second) {
  if (kind > 3.5) {
    if (second) return face(id, uFaceB, uBoxB);
    return face(id, uFaceA, uBoxA);
  }
  Look o = brain;
  if (kind > 2.5) o = orbit(id);
  else if (kind > 1.5) o = light(id);
  else if (kind > 0.5) o = tunnel(id);
  // The extra points only show up for faces.
  if (id >= uCount.x) o.lum = 0.0;
  return o;
}

void main() {
  float id = float(gl_VertexID);
  vec3 view = uView * aPos + uCenter;
  vec3 normal = normalize(uView * aNormal);
  vec4 clip = toClip(view);

  // Surface shading (matches the original poster's light).
  vec3 light = normalize(vec3(-0.38, 0.7, 0.54));
  float highlight = clamp(dot(normal, light), 0.0, 1.0);
  float rim = pow(1.0 - clamp(normal.z, 0.0, 1.0), 3.0);
  float lum = (74.0 + 150.0 * highlight + 18.0 * rim - 52.0 * aFold * uFoldScale) / 255.0;
  lum = clamp((lum - 0.2) * 1.45, 0.0, 1.0);
  lum = pow(lum, 1.25);

  // Diagonal scan band.
  float scan = pow(max(0.0, cos((clip.x * uAspect * 0.68 - clip.y * 0.43) * 5.2 - uTime * 0.9)), 18.0);
  lum = lum * (0.84 + 0.16 * scan) + 0.1 * scan;

  // Background neural shimmer.
  float shimmer = sin(dot(aPos, vec3(11.1, 7.3, 9.7)) + uTime * 0.9) *
                  sin(dot(aPos, vec3(-6.3, 10.9, 4.1)) - uTime * 0.73);
  lum += pow(max(shimmer, 0.0), 7.0) * 0.28;

  float energy = 0.0;
  float hueSum = 0.0;

  // Prism fringe on the silhouette: cyan on the left, magenta on the right.
  float fringe = pow(rim, 3.0) * 0.18;
  energy += fringe;
  hueSum += fringe * smoothstep(-0.55, 0.55, normal.x + clip.x * 0.35);

  // A slow spectrum drifts across the folds.
  float drift = sin(view.x * 1.7 + view.y * 1.1 - uTime * 0.35);
  float wash = 0.34 * smoothstep(0.05, 1.0, drift) * (0.4 + highlight);
  energy += wash;
  hueSum += wash * clamp(0.5 + view.x * 0.42 - view.y * 0.3, 0.0, 1.0);

  // Synaptic waves.
  for (int i = 0; i < ${PULSES}; i++) {
    vec4 pulse = uPulse[i];
    float age = uTime - pulse.w;
    if (pulse.w < 0.0 || age < 0.0 || age > 3.2) continue;
    float d = distance(aPos, pulse.xyz);
    float radius = age * 0.58;
    float fade = 1.0 - age / 3.2;
    float ring = exp(-pow((d - radius) / 0.075, 2.0)) * fade * fade * 1.3;
    float echo = exp(-pow((d - radius * 0.62) / 0.03, 2.0)) * fade * 0.45;
    float core = exp(-pow(d / 0.06, 2.0)) * exp(-age * 2.4) * 1.4;
    float e = ring + echo + core;
    energy += e;
    hueSum += e * clamp(d * 0.85 + 0.05, 0.0, 1.0);
    lum += e * 0.75;
  }

  // Attention lens around the pointer.
  vec2 offset = (clip.xy - uMouse.xy) * vec2(uAspect, 1.0);
  float lens = exp(-dot(offset, offset) / 0.022) * uMouse.z;
  if (lens > 0.001) {
    view += normal * lens * 0.022;
    clip = toClip(view);
    float angle = atan(offset.y, offset.x);
    float e = lens * 0.9;
    energy += e;
    hueSum += e * (0.5 + 0.5 * sin(angle * 2.0 + uTime * 1.6));
    lum += lens * 0.42;
  }

  float glyphSet = 1.0;

  // Opening: each point rides the light through the prism to its place.
  float u = clamp((uIntro - ${INTRO.flightStart.toFixed(2)} - pow(aSeed, 1.35) * ${INTRO.spread.toFixed(2)}) / ${INTRO.flight.toFixed(2)}, 0.0, 1.0);
  if (u < 1.0) {
    if (u <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
    float hue = clamp(0.5 - view.y * 0.62, 0.0, 1.0);
    float k = ease(u);
    vec3 p = lightPath(k, view, hue, aSeed);
    clip = toClip(p);
    bool dispersed = k > SPLIT;
    lum = dispersed ? 0.72 + 0.28 * (1.0 - k) : 0.95;
    energy = dispersed ? 1.0 : 0.12;
    hueSum = hue * energy;
    glyphSet = dispersed ? 2.0 : 3.0;
  } else {
    // Settling: spectral colour cools to white with a landing flash.
    float landed = uIntro - (${INTRO.flightStart.toFixed(2)} + pow(aSeed, 1.35) * ${INTRO.spread.toFixed(2)} + ${INTRO.flight.toFixed(2)});
    float settle = exp(-landed * 2.6);
    float hue = clamp(0.5 - view.y * 0.62, 0.0, 1.0);
    energy += settle;
    hueSum += settle * hue;
    lum += settle * 0.35;
  }

  float hue = energy > 0.0 ? clamp(hueSum / energy, 0.0, 1.0) : 0.0;
  energy = clamp(energy, 0.0, 1.0);
  float size = uPointSize;

  // Any other shape, and the flight between two.
  if (uShape.x + uShape.y > 0.0) {
    Look brain = Look(view, lum, energy, hue, glyphSet, uPointSize);
    Look a = shape(uShape.x, id, brain, false);
    Look b = shape(uShape.y, id, brain, true);
    float order = hash(id + 0.5);
    float k = smoothstep(0.0, 1.0, clamp(uShape.z * 1.6 - order * 0.6, 0.0, 1.0));
    float air = 4.0 * k * (1.0 - k);
    vec3 p = mix(a.p, b.p, k);
    vec3 swirl = vec3(
      sin(p.y * 3.1 + uTime * 0.5 + order * 5.0),
      cos(p.x * 2.7 - uTime * 0.4 + order * 5.0),
      0.0);
    p += swirl * air * 0.16;
    // Points part around the pointer.
    vec2 from = (p.xy * uProj - uMouse.xy) * vec2(uAspect, 1.0);
    float push = exp(-dot(from, from) / 0.03) * uMouse.z * (1.0 - max(1.0 - uShape.x, 0.0) * (1.0 - k));
    p.xy += normalize(from + 0.0001) * push * (uShape.x > 3.5 ? 0.03 : 0.09);
    // Clicks, taps and arrivals send a shockwave through everything.
    float blast = 0.0;
    for (int i = 0; i < ${SHOCKS}; i++) {
      float age = uTime - uShock[i].z;
      if (uShock[i].z < 0.0 || age > 1.6) continue;
      vec2 out2 = p.xy - uShock[i].xy;
      float d = length(out2);
      float wave = exp(-pow((d - age * 1.9) / 0.13, 2.0)) * (1.0 - age / 1.6);
      p.xy += out2 / max(d, 0.001) * wave * 0.13;
      blast += wave;
    }
    clip = toClip(p);
    lum = mix(a.lum, b.lum, k);
    lum += (air * 0.42 + blast * 0.6 + push * 0.3) * step(0.02, lum);
    energy = clamp(mix(a.energy, b.energy, k) + air * 0.6 + blast + push * 0.8, 0.0, 1.0);
    hue = mix(mix(a.hue, b.hue, k), order, clamp(air * 0.7 + push * 0.5, 0.0, 1.0));
    glyphSet = air > 0.15 ? 2.0 : k < 0.5 ? a.set : b.set;
    size = air > 0.15 ? 1.0 : k < 0.5 ? a.size : b.size;
    if (lum < 0.015) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  }

  gl_Position = clip;
  gl_PointSize = size;
  vData = vec4(clamp(lum, 0.0, 1.0), energy, hue, glyphSet / 3.0);
}`;

const FX_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aMeta; // kind, a, b, seed
${SHARED}
uniform float uIntro;
uniform float uPointSize;
uniform float uBeam;
uniform float uPrismGlow;
uniform vec4 uStream[${STREAM_SLOTS}];   // target view position, start time
uniform vec4 uOrbit[3];                  // radius, incline, roll, speed
uniform float uBrain;      // how much of the brain scene is showing
uniform float uScale;
uniform float uPrismScale;
out vec4 vData;

void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }

void main() {
  float kind = aMeta.x;
  float a = aMeta.y;
  float b = aMeta.z;
  float seed = aMeta.w;
  float fadeIn = smoothstep(${INTRO.flightStart.toFixed(2)}, ${INTRO.done.toFixed(2)}, uIntro);
  vec3 p;
  float lum = 0.0;
  float energy = 0.0;
  float hue = 0.0;
  float glyphSet = 2.0;
  float size = uPointSize;

  if (kind < 0.5) {
    // Star field with depth parallax.
    float depth = aPos.z;
    p = aPos;
    p.xy += uMouse.xy * (0.05 + depth * 0.03) * vec2(-1.0, -1.0);
    p.x += sin(uTime * 0.05 + seed * 6.28) * 0.02;
    float twinkle = 0.5 + 0.5 * sin(uTime * (0.6 + seed * 1.7) + seed * 40.0);
    lum = (0.2 + 0.55 * pow(twinkle, 8.0)) * fadeIn * step(0.35, seed);
    energy = pow(twinkle, 12.0) * 0.6 * step(0.82, seed);
    hue = seed;
    if (lum < 0.02) { hide(); return; }
  } else if (kind < 1.5) {
    // Tilted orbits with travelling comets, occluded by the cortex.
    vec4 o = uOrbit[int(a)];
    float theta = b + uTime * o.w * 0.12;
    vec3 ring = vec3(cos(theta) * o.x, 0.0, sin(theta) * o.x);
    float ci = cos(o.y), si = sin(o.y);
    ring = vec3(ring.x, ring.y * ci - ring.z * si, ring.y * si + ring.z * ci);
    float cr = cos(o.z), sr = sin(o.z);
    ring = vec3(ring.x * cr - ring.y * sr, ring.x * sr + ring.y * cr, ring.z);
    p = ring * uScale + uCenter;
    float head = mod(b - uTime * o.w * 0.55 - a * 2.1, 6.28318);
    float comet = exp(-head * 3.2) + exp(-(6.28318 - head) * 40.0);
    float tick = step(0.85, fract(b / 6.28318 * ${ORBIT_POINTS}.0 / 7.0));
    lum = (0.2 + 0.08 * tick + 0.85 * comet) * fadeIn * uBrain;
    energy = comet * 0.85;
    hue = a * 0.5;
    if (lum < 0.03) { hide(); return; }
  } else if (kind < 2.5) {
    // The prism: a glyph triangle that flares when light passes through.
    p = uPrism + aPos * uPrismScale;
    lum = 0.3 + 0.7 * uPrismGlow;
    energy = 0.55 + 0.45 * uPrismGlow;
    hue = b;
    glyphSet = 1.0;
    lum *= smoothstep(0.0, ${INTRO.beam.toFixed(2)} + 0.25, uIntro);
    if (uPrismScale < 0.02) { hide(); return; }
  } else if (kind < 3.5) {
    // The incoming beam: dashes flowing toward the prism.
    p = mix(vec3(uBeamStart, uPrism.y, uPrism.z), uPrism, b);
    float flow = pow(0.5 + 0.5 * sin(b * 46.0 - uTime * 14.0), 5.0);
    lum = (0.22 + 0.7 * flow) * uBeam * smoothstep(0.0, 0.15, b);
    energy = 0.05;
    glyphSet = 3.0;
    if (lum < 0.02) { hide(); return; }
  } else {
    // Insight streams: a burst of light that lands on the cortex.
    vec4 stream = uStream[int(a)];
    float u = (uTime - stream.w - seed * 0.42) / 1.15;
    if (stream.w < 0.0 || u <= 0.0 || u >= 1.0) { hide(); return; }
    float k = ease(u);
    vec3 jitter = (vec3(fract(seed * 91.7), fract(seed * 37.3), fract(seed * 13.1)) - 0.5) * 0.09;
    p = lightPath(k, stream.xyz + jitter, b, seed);
    bool dispersed = k > SPLIT;
    lum = dispersed ? 0.8 : 0.95;
    energy = dispersed ? 1.0 : 0.1;
    hue = b;
    glyphSet = dispersed ? 2.0 : 3.0;
  }

  gl_Position = toClip(p);
  gl_PointSize = size;
  vData = vec4(clamp(lum, 0.0, 1.0), clamp(energy, 0.0, 1.0), hue, glyphSet / 3.0);
}`;

const POINT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vData;
out vec4 color;
void main() { color = vData; }`;

const QUAD_VS = /* glsl */ `#version 300 es
precision highp float;
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0); }`;

// One fragment per character cell: filter the scene, choose glyph and colour.
const CELL_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uGrid;
uniform float uTime;
uniform float uFlicker;
uniform vec3 uRamp;
out vec4 color;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 spectrum(float h) {
  vec3 cyan = vec3(0.30, 0.86, 1.0);
  vec3 violet = vec3(0.68, 0.58, 1.0);
  vec3 magenta = vec3(1.0, 0.30, 0.88);
  return h < 0.5 ? mix(cyan, violet, h * 2.0) : mix(violet, magenta, h * 2.0 - 1.0);
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  ivec2 origin = cell * 2;
  ivec2 limit = ivec2(uGrid) * 2 - 1;
  float inner = 0.0;
  float outer = 0.0;
  float outerSet = 0.0;
  float set = 0.0;
  float lum = 0.0;
  float weight = 0.0;
  vec4 hot = vec4(0.0);
  for (int y = -1; y <= 2; y++) {
    for (int x = -1; x <= 2; x++) {
      vec4 s = texelFetch(uScene, clamp(origin + ivec2(x, y), ivec2(0), limit), 0);
      bool core = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      float w = core ? 1.0 : 0.3;
      if (core && s.a > 0.05) {
        inner += 1.0;
        set = max(set, s.a);
        if (s.g > hot.g) hot = s;
      } else if (!core && s.a > 0.05) {
        outer += 1.0;
        outerSet = max(outerSet, s.a);
      }
      lum += s.r * w;
      weight += w;
    }
  }
  // Fill pinholes where the surface is steep and vertices splat sparsely.
  if (inner < 0.5) {
    if (outer < 9.0 || outerSet > 0.4) { color = vec4(0.0); return; }
    inner = 4.0 * outer / 12.0;
    set = outerSet;
  }
  lum = lum / weight * mix(1.0, 4.0 / inner, 0.35);
  lum = max(lum, hot.r * 0.55);
  int ramp = int(floor(set * 3.0 + 0.5)) - 1;
  float count = ramp == 0 ? uRamp.x : ramp == 1 ? uRamp.y : uRamp.z;
  vec2 id = vec2(cell);
  float g = floor(clamp(lum, 0.0, 1.0) * (count - 1.0) + hash(id) * 0.3 + 0.55);
  float roll = hash(id + floor(uTime * 11.0) * vec2(0.37, 0.11));
  if (roll < uFlicker * lum + hot.g * 0.06) {
    g = floor(1.0 + hash(id * 1.7 + floor(uTime * 17.0)) * (count - 1.0));
  }
  g = clamp(g, 0.0, count - 1.0);
  // Covered cells never go blank: the deepest sulci read as faint dots.
  g = max(g, 1.0);
  float intensity = 0.28 + 0.92 * clamp(lum, 0.0, 1.0);
  vec3 white = vec3(0.92, 0.93, 0.96);
  vec3 tint = mix(white, spectrum(hot.b) * 1.2, hot.g);
  // Exact byte: the atlas index survives the 8-bit target unrounded.
  color = vec4(tint * intensity / 1.25, (float(ramp) * ${ATLAS_COLUMNS}.0 + g) / 255.0);
}`;

// Full resolution: draw each cell's glyph from the atlas.
const ASCII_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform vec2 uGrid;
uniform vec2 uCanvas;
out vec4 color;
void main() {
  vec2 position = gl_FragCoord.xy / uCanvas * uGrid;
  ivec2 cell = ivec2(position);
  vec4 data = texelFetch(uCells, cell, 0);
  if (data.a <= 0.0) { color = vec4(0.0); return; }
  float index = floor(data.a * 255.0 + 0.5);
  vec2 glyph = vec2(mod(index, ${ATLAS_COLUMNS}.0), floor(index / ${ATLAS_COLUMNS}.0));
  vec2 local = fract(position);
  vec2 uv = (glyph + vec2(local.x, 1.0 - local.y)) / vec2(${ATLAS_COLUMNS}.0, 3.0);
  float alpha = texture(uAtlas, uv).a;
  vec3 c = data.rgb * 1.25 * alpha;
  color = vec4(c, alpha * min(1.0, max(c.r, max(c.g, c.b))));
}`;

const BLUR_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform vec2 uSize;
out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec4 sum = texture(uSource, uv) * 0.227;
  sum += (texture(uSource, uv + uStep * 1.38) + texture(uSource, uv - uStep * 1.38)) * 0.316;
  sum += (texture(uSource, uv + uStep * 3.23) + texture(uSource, uv - uStep * 3.23)) * 0.070;
  color = sum;
}`;

// Light fades instead of vanishing: keep the brighter of now and a dimmer before.
const TRAIL_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uNow;
uniform sampler2D uBefore;
uniform float uKeep;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  color = max(texelFetch(uNow, at, 0), texelFetch(uBefore, at, 0) * uKeep - 0.004);
}`;

const OUTPUT_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uGlyphs;
uniform sampler2D uBloom;
uniform vec2 uCanvas;
uniform float uFringe;
uniform float uSplit;
uniform float uBloomStrength;
uniform float uLevel;
uniform vec4 uFade; // left, right, top, bottom edge fade widths in uv
out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy / uCanvas;
  vec2 dir = uv - vec2(0.62, 0.5);
  vec2 shift = dir * 2.0 * uFringe / uCanvas;
  // Glyphs stay crisp; a tiny split only while light is moving.
  vec2 split = dir * 2.0 * uSplit / uCanvas;
  vec3 c = vec3(
    texture(uGlyphs, uv + split).r,
    texture(uGlyphs, uv - split).g,
    texture(uGlyphs, uv).b);
  // Prism halo: the glow's red and green channels part, so silhouettes pick
  // up cyan on one side and magenta on the other, like the Prism mark.
  const vec3 magenta = vec3(1.0, 0.3, 0.9);
  const vec3 cyan = vec3(0.3, 0.86, 1.0);
  vec3 bloom = (texture(uBloom, uv + shift).rgb * magenta +
                texture(uBloom, uv - shift).rgb * cyan) / (magenta + cyan);
  bloom *= uBloomStrength;
  c += bloom;
  float edge = smoothstep(0.0, uFade.x, uv.x) * smoothstep(1.0, 1.0 - uFade.y, uv.x)
             * smoothstep(1.0, 1.0 - uFade.z, uv.y) * smoothstep(0.0, uFade.w, uv.y);
  c *= edge * uLevel;
  color = vec4(c, min(1.0, max(c.r, max(c.g, c.b))));
}`;

type Program = {
  program: WebGLProgram;
  uniform: (name: string) => WebGLUniformLocation | null;
};

type Target = {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  depth?: WebGLRenderbuffer;
  width: number;
  height: number;
};

type Cortex = {
  count: number;
  positions: Int16Array;
  normals: Int8Array;
  folds: Int8Array;
  foldLimit: number;
};

export function parseCortex(buffer: ArrayBuffer): Cortex {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "CTX1") throw new Error("Unknown cortex format");
  const count = view.getUint32(4, true);
  const foldLimit = view.getFloat32(12, true);
  const header = 16;
  return {
    count,
    foldLimit,
    positions: new Int16Array(buffer, header, count * 3),
    normals: new Int8Array(buffer, header + count * 6, count * 3),
    folds: new Int8Array(buffer, header + count * 9, count),
  };
}

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type RendererOptions = {
  reducedMotion: boolean;
};

export class CortexRenderer {
  private gl: WebGL2RenderingContext;
  private canvas: HTMLCanvasElement;
  private cortex: Cortex;
  private reduced: boolean;
  private programs!: {
    cortex: Program;
    fx: Program;
    cells: Program;
    ascii: Program;
    blur: Program;
    trail: Program;
    output: Program;
  };
  private cortexVao!: WebGLVertexArrayObject;
  private fxVao!: WebGLVertexArrayObject;
  private fxCount = 0;
  private emptyVao!: WebGLVertexArrayObject;
  private atlas!: WebGLTexture;
  private scene?: Target;
  private cells?: Target;
  private glyphs?: Target;
  private bloomA?: Target;
  private bloomB?: Target;
  private trailA?: Target;
  private trailB?: Target;
  private grid = { cols: 1, rows: 1 };
  private size = { width: 1, height: 1, dpr: 1, cell: 6 };
  private frame = 0;
  private quality = 1;
  private slow = 0;
  private average = 0.016;
  private averageBefore = 0;
  private trial = 0;
  private settled = false;
  private running = false;
  private time = 0;
  private last = 0;
  private intro = 0;
  private pulses: number[] = new Array(PULSES * 4).fill(-1);
  private pulseCursor = 0;
  private streams: { target: number; start: number; landed: boolean }[] = [];
  private woke = false;
  private nextAmbient = 3.2;
  private nextStream = 4.6;
  private pointer = { x: 0, y: 0, inside: false, strength: 0, tiltX: 0, tiltY: 0 };
  private tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  private pictures = new Map<string, WebGLTexture>();
  private blank!: WebGLTexture;
  private shocks = new Float32Array(SHOCKS * 3).fill(-1);
  private shockCursor = 0;
  private twist = 0;
  private twistSpeed = 0;
  private held = 0;
  private delta = 0.016;
  /** Seconds since the last drawn frame, when dim frames are left out. */
  private waited = 0;
  private shown = 1;
  private matrix = new Float32Array(9);
  private random = seeded(20261127);
  private random2 = seeded(7);
  private projection = { x: 1, y: 1, aspect: 1 };
  private layout = { center: [0, 0, 0], prism: [0, 0, 0.25], beamStart: -2, orbit: [0, 0, 1, 1], half: [1, 1] };
  private scenery: Scene = {
    from: 0, to: 0, mix: 0, fly: 0, spin: 0, scale: 1,
    center: [0, 0], prism: [-0.5, 0], prismScale: 1, prismGlow: 0, orbit: [0, 0, 0.6, 0.6], level: 1,
  };
  angles = { yaw: 1.32, lift: 0.3, roll: -0.08 };
  onFrame?: (time: number) => void;

  constructor(canvas: HTMLCanvasElement, data: ArrayBuffer, options: RendererOptions) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.canvas = canvas;
    this.cortex = parseCortex(data);
    this.reduced = options.reducedMotion;
    if (this.reduced) {
      this.intro = INTRO.done + 10;
      this.time = 12;
    }
    this.createPrograms();
    this.createGeometry();
    this.blank = this.picture(new ImageData(1, 1));
    this.resize();
  }

  private picture(source: HTMLCanvasElement | ImageData) {
    const gl = this.gl;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  /** Give SHAPE.face a picture from pictures.ts. */
  addPicture(key: string, source: ImageData) {
    if (this.pictures.has(key)) return;
    this.pictures.set(key, this.picture(source));
    if (this.reduced) this.render();
  }

  hasPicture(key: string) {
    return this.pictures.has(key);
  }

  /** Send a wave out from a point in CSS pixels. */
  shock(x: number, y: number) {
    const { half } = this.layout;
    const slot = this.shockCursor++ % SHOCKS;
    this.shocks.set(
      [((x / this.size.width) * 2 - 1) * half[0], (1 - (y / this.size.height) * 2) * half[1], this.time],
      slot * 3,
    );
  }

  /** Turn the brain by hand. It keeps turning for a moment after you let go. */
  turn(radians: number) {
    this.twist += radians;
    this.twistSpeed = Math.max(-6, Math.min(6, this.twistSpeed * 0.6 + radians * 24));
    this.held = 0.05;
  }

  private compile(vertex: string, fragment: string): Program {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(shader) ?? "Shader failed");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? "Link failed");
    const cache = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      uniform: (name) => {
        if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
        return cache.get(name)!;
      },
    };
  }

  private createPrograms() {
    this.programs = {
      cortex: this.compile(CORTEX_VS, POINT_FS),
      fx: this.compile(FX_VS, POINT_FS),
      cells: this.compile(QUAD_VS, CELL_FS),
      ascii: this.compile(QUAD_VS, ASCII_FS),
      blur: this.compile(QUAD_VS, BLUR_FS),
      trail: this.compile(QUAD_VS, TRAIL_FS),
      output: this.compile(QUAD_VS, OUTPUT_FS),
    };
  }

  private createGeometry() {
    const gl = this.gl;
    const { count, positions, normals, folds } = this.cortex;

    // Seeds: the order points leave the prism. Nearby vertices share
    // similar seeds so the cortex fills in flowing patches, not static.
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = positions[i * 3] / 32767;
      const y = positions[i * 3 + 1] / 32767;
      const z = positions[i * 3 + 2] / 32767;
      const wave = 0.5 + 0.5 * Math.sin(x * 3.1 + y * 2.3 - z * 1.7);
      seeds[i] = Math.min(0.999, Math.max(0, wave * 0.55 + this.random() * 0.45));
    }

    this.cortexVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.cortexVao);
    const attribute = (
      location: number,
      data: ArrayBufferView,
      size: number,
      type: number,
      normalized: boolean,
    ) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type, normalized, 0, 0);
    };
    const copied = <T extends Int16Array | Int8Array | Float32Array>(data: T) => {
      const all = new (data.constructor as new (length: number) => T)(data.length * COPIES);
      for (let i = 0; i < COPIES; i++) all.set(data, data.length * i);
      return all;
    };
    attribute(0, copied(positions), 3, gl.SHORT, true);
    attribute(1, copied(normals), 3, gl.BYTE, true);
    attribute(2, copied(folds), 1, gl.BYTE, true);
    attribute(3, copied(seeds), 1, gl.FLOAT, false);

    // Effects: stars, orbits, prism, beam and insight streams.
    const fxPositions: number[] = [];
    const fxMeta: number[] = [];
    const push = (p: number[], meta: number[]) => {
      fxPositions.push(...p);
      fxMeta.push(...meta);
    };
    const rand = this.random2;
    for (let i = 0; i < STAR_POINTS; i++) {
      push(
        [(rand() * 2 - 1) * 3.6, (rand() * 2 - 1) * 1.6, -1.4 - rand() * 1.4],
        [0, 0, 0, rand()],
      );
    }
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < ORBIT_POINTS; i++)
        push([0, 0, 0], [1, ring, (i / ORBIT_POINTS) * Math.PI * 2, rand()]);
    // An open triangle, echoing the Prism mark.
    const size = 0.3;
    const corners = [
      [-size * 0.9, -size * 0.62],
      [0, size * 0.9],
      [size * 0.9, -size * 0.62],
    ];
    for (let i = 0; i < PRISM_POINTS; i++) {
      const t = i / PRISM_POINTS;
      const edge = Math.min(2, Math.floor(t * 3));
      const k = t * 3 - edge;
      const a = corners[edge];
      const b = corners[(edge + 1) % 3];
      push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0], [2, edge, t, rand()]);
    }
    for (let i = 0; i < BEAM_POINTS; i++) push([0, 0, 0], [3, 0, i / BEAM_POINTS, rand()]);
    for (let slot = 0; slot < STREAM_SLOTS; slot++)
      for (let i = 0; i < STREAM_POINTS; i++) push([0, 0, 0], [4, slot, rand(), rand()]);
    this.fxCount = fxPositions.length / 3;

    this.fxVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.fxVao);
    attribute(0, new Float32Array(fxPositions), 3, gl.FLOAT, false);
    attribute(1, new Float32Array(fxMeta), 4, gl.FLOAT, false);
    this.emptyVao = gl.createVertexArray()!;
    gl.bindVertexArray(null);
  }

  private createAtlas() {
    const gl = this.gl;
    const cellW = Math.ceil(this.size.cell * this.size.dpr);
    const cellH = Math.ceil(this.size.cell * 1.42 * this.size.dpr);
    const canvas = document.createElement("canvas");
    canvas.width = cellW * ATLAS_COLUMNS;
    canvas.height = cellH * 3;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `500 ${Math.round(cellH * 1.02)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    RAMPS.forEach((ramp, row) => {
      [...ramp].forEach((glyph, column) => {
        context.fillText(glyph, column * cellW + cellW / 2, row * cellH + cellH * 0.56);
      });
    });
    if (this.atlas) gl.deleteTexture(this.atlas);
    this.atlas = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private target(width: number, height: number, filter: number, depth = false): Target {
    const gl = this.gl;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    let renderbuffer: WebGLRenderbuffer | undefined;
    if (depth) {
      renderbuffer = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, renderbuffer);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, framebuffer, depth: renderbuffer, width, height };
  }

  private release(target?: Target) {
    if (!target) return;
    const gl = this.gl;
    gl.deleteTexture(target.texture);
    gl.deleteFramebuffer(target.framebuffer);
    if (target.depth) gl.deleteRenderbuffer(target.depth);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    // Full-window canvas: cap the pixels so large, dense screens stay smooth.
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5.2e6 / (width * height))) * this.quality;
    // Dense screens can show finer characters.
    const cell = Math.min(dpr > 1.4 ? 4.9 : 5.6, Math.max(4.2, Math.min(width / 200, height / 110)));
    const changed =
      Math.abs(width - this.size.width) > 0.5 ||
      Math.abs(height - this.size.height) > 0.5 ||
      dpr !== this.size.dpr;
    if (!changed && this.scene) return;
    this.size = { width, height, dpr, cell };
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.grid = {
      cols: Math.max(8, Math.round(width / cell)),
      rows: Math.max(6, Math.round(height / (cell * 1.42))),
    };
    const aspect = width / height;
    // Fit the cortex (about ±1.05 units) and its orbits into the frame.
    const fit = Math.min(1.08, aspect / (aspect < 1.3 ? 1.45 : 1.75));
    this.projection = { x: fit / aspect, y: fit, aspect };
    this.place();
    this.createAtlas();
    this.release(this.scene);
    this.release(this.cells);
    this.release(this.glyphs);
    this.release(this.bloomA);
    this.release(this.bloomB);
    this.release(this.trailA);
    this.release(this.trailB);
    const gl = this.gl;
    this.cells = this.target(this.grid.cols, this.grid.rows, gl.NEAREST);
    this.scene = this.target(this.grid.cols * 2, this.grid.rows * 2, gl.NEAREST, true);
    this.glyphs = this.target(this.canvas.width, this.canvas.height, gl.LINEAR);
    const bw = Math.max(1, Math.round(this.canvas.width / 4));
    const bh = Math.max(1, Math.round(this.canvas.height / 4));
    this.bloomA = this.target(bw, bh, gl.LINEAR);
    this.bloomB = this.target(bw, bh, gl.LINEAR);
    this.trailA = this.target(bw, bh, gl.LINEAR);
    this.trailB = this.target(bw, bh, gl.LINEAR);
    if (!this.running) this.render();
  }

  /** Point the film at a moment. Drawn on the next frame. */
  setScene(scene: Scene) {
    this.scenery = scene;
    // Someone already reading should not wait for the opening.
    if (scene.mix > 0 || scene.to > 0) this.intro = Math.max(this.intro, INTRO.done);
    this.place();
  }

  private place() {
    const { center, prism, orbit } = this.scenery;
    const half = [1 / this.projection.x, 1 / this.projection.y];
    this.layout = {
      center: [center[0] * half[0], center[1] * half[1], 0],
      prism: [prism[0] * half[0], prism[1] * half[1], 0.25],
      beamStart: -half[0] - 0.2,
      orbit: [orbit[0] * half[0], orbit[1] * half[1], orbit[2] * half[0], orbit[3] * half[1]],
      half,
    };
  }

  // Pointer position in CSS pixels relative to the canvas.
  setPointer(x: number, y: number, inside: boolean, tiltX: number, tiltY: number) {
    this.pointer.x = (x / this.size.width) * 2 - 1;
    this.pointer.y = 1 - (y / this.size.height) * 2;
    this.pointer.inside = inside;
    this.pointer.tiltX = tiltX;
    this.pointer.tiltY = tiltY;
  }

  /** Tilt without a pointer, from a phone's own angle. */
  lean(x: number, y: number) {
    if (this.pointer.inside) return;
    this.pointer.tiltX = x;
    this.pointer.tiltY = y;
  }

  leave() {
    this.pointer.inside = false;
    this.pointer.tiltX = 0;
    this.pointer.tiltY = 0;
  }

  private view(time: number) {
    const yaw = this.angles.yaw + 0.32 * Math.sin(time * 0.11) + this.tilt.x * 0.5 + this.twist;
    const lift = this.angles.lift + 0.07 * Math.sin(time * 0.17 + 1) - this.tilt.y * 0.35;
    const roll = this.angles.roll;
    const right = [Math.cos(yaw), -Math.sin(yaw), 0];
    const forward = [
      Math.sin(yaw) * Math.cos(lift),
      Math.cos(yaw) * Math.cos(lift),
      Math.sin(lift),
    ];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const r2 = right.map((v, i) => v * c - up[i] * s);
    const u2 = right.map((v, i) => v * s + up[i] * c);
    // Model positions are normalised by the longest (anterior) axis.
    const m = this.matrix;
    m[0] = r2[0]; m[1] = u2[0]; m[2] = forward[0];
    m[3] = r2[1]; m[4] = u2[1]; m[5] = forward[1];
    m[6] = r2[2]; m[7] = u2[2]; m[8] = forward[2];
    for (let i = 0; i < 9; i++) m[i] *= this.scenery.scale;
    return m;
  }

  private toView(index: number) {
    const m = this.matrix;
    const p = this.cortex.positions;
    const x = p[index * 3] / 32767;
    const y = p[index * 3 + 1] / 32767;
    const z = p[index * 3 + 2] / 32767;
    return [
      m[0] * x + m[3] * y + m[6] * z + this.layout.center[0],
      m[1] * x + m[4] * y + m[7] * z + this.layout.center[1],
      m[2] * x + m[5] * y + m[8] * z + this.layout.center[2],
    ];
  }

  private frontVertex(attempts = 40) {
    let best = 0;
    let bestScore = -Infinity;
    const n = this.cortex.normals;
    const m = this.matrix;
    for (let i = 0; i < attempts; i++) {
      const index = Math.floor(this.random() * this.cortex.count);
      const nz = (m[2] * n[index * 3] + m[5] * n[index * 3 + 1] + m[8] * n[index * 3 + 2]) / 127;
      const v = this.toView(index);
      const score = nz + v[2] * 0.6 + this.random() * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    }
    return best;
  }

  private pulseAt(index: number, time = this.time) {
    const p = this.cortex.positions;
    const slot = this.pulseCursor++ % PULSES;
    this.pulses[slot * 4] = p[index * 3] / 32767;
    this.pulses[slot * 4 + 1] = p[index * 3 + 1] / 32767;
    this.pulses[slot * 4 + 2] = p[index * 3 + 2] / 32767;
    this.pulses[slot * 4 + 3] = time;
  }

  // Fire a synaptic wave where the pointer touches the cortex.
  fire(x: number, y: number) {
    const cx = (x / this.size.width) * 2 - 1;
    const cy = 1 - (y / this.size.height) * 2;
    let best = -1;
    let bestDepth = -Infinity;
    let nearest = -1;
    let nearestDistance = Infinity;
    for (let i = 0; i < this.cortex.count; i += 2) {
      const v = this.toView(i);
      const dx = (v[0] * this.projection.x - cx) * this.projection.aspect;
      const dy = v[1] * this.projection.y - cy;
      const d = dx * dx + dy * dy;
      if (d < 0.0016 && v[2] > bestDepth) {
        bestDepth = v[2];
        best = i;
      }
      if (d < nearestDistance) {
        nearestDistance = d;
        nearest = i;
      }
    }
    const index = best >= 0 ? best : nearestDistance < 0.02 ? nearest : -1;
    if (index < 0) return false;
    this.pulseAt(index);
    this.pulseAt(index, this.time + 0.35);
    return true;
  }

  private get brainOnly() {
    return this.scenery.from === SHAPE.brain && (this.scenery.to === SHAPE.brain || this.scenery.mix <= 0);
  }

  private schedule() {
    const t = this.time;
    if (this.intro < INTRO.done) {
      if (this.intro >= INTRO.wake && !this.woke) {
        this.woke = true;
        this.pulseAt(this.frontVertex(80), t);
        this.nextAmbient = t + 2.4;
        this.nextStream = t + 3.6;
      }
      return;
    }
    if (t > this.nextAmbient) {
      this.pulseAt(this.frontVertex());
      this.nextAmbient = t + 2.6 + this.random() * 2.6;
    }
    if (t > this.nextStream && this.brainOnly && this.scenery.scale < 1.15) {
      const active = this.streams.filter((s) => s.target >= 0 && !s.landed);
      if (active.length < STREAM_SLOTS) {
        this.streams.push({ target: this.frontVertex(60), start: t, landed: false });
      }
      this.nextStream = t + 5.5 + this.random() * 3.5;
    }
    for (const stream of this.streams) {
      if (stream.target >= 0 && !stream.landed && t - stream.start > 1.15 + 0.3) {
        stream.landed = true;
        this.pulseAt(stream.target);
      }
    }
    this.streams = this.streams.filter((s) => t - s.start < 2.2);
  }

  start() {
    if (this.running || this.reduced) {
      this.render();
      return;
    }
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.pace(dt);
      this.time += dt;
      this.intro += dt;
      this.step(dt);
      this.waited += dt;
      if (!this.idle(dt)) {
        this.delta = this.waited;
        this.waited = 0;
        this.shown = this.scenery.level;
        this.render();
      }
      this.onFrame?.(this.time);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  // Behind the panels the film is almost dark: every other frame is plenty
  // there, and none at all once it is out. The page gets the time instead.
  private idle(dt: number) {
    const { level } = this.scenery;
    if (level < 0.002) return this.shown < 0.002;
    return level < 0.2 && this.shown < 0.2 && this.waited < dt * 1.5;
  }

  // Slower graphics chips get fewer pixels, in two steps, instead of a stutter.
  // If that does not help (a phone saving power runs at 30 frames a second
  // whatever we draw), the pixels come back.
  private pace(dt: number) {
    this.average += (dt - this.average) * 0.05;
    if (this.settled) return;
    this.slow = dt > 0.026 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.trial > 0) {
      this.trial -= dt;
      if (this.trial <= 0 && this.average > this.averageBefore * 0.88) {
        this.quality /= 0.7;
        this.settled = true;
        this.resize();
      }
      return;
    }
    if (this.slow < 45 || this.quality < 0.5) return;
    this.slow = 0;
    this.averageBefore = this.average;
    this.trial = 1.5;
    this.quality *= 0.7;
    this.resize();
  }

  // Jump to a moment (used by visual tests).
  seek(time: number, intro = time) {
    this.stop();
    this.time = time;
    this.intro = intro;
    this.step(0);
    this.render();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private step(dt: number) {
    // Critically damped spring toward the pointer tilt.
    const stiffness = 26;
    const damping = 2 * Math.sqrt(stiffness) * 0.9;
    for (const axis of ["x", "y"] as const) {
      const goal = axis === "x" ? this.pointer.tiltX : this.pointer.tiltY;
      const velocity = axis === "x" ? "vx" : "vy";
      const accel = stiffness * (goal - this.tilt[axis]) - damping * this.tilt[velocity];
      this.tilt[velocity] += accel * dt;
      this.tilt[axis] += this.tilt[velocity] * dt;
    }
    // A spun brain coasts, then settles back to its best side.
    this.held -= dt;
    if (this.held < 0) {
      this.twist += this.twistSpeed * dt;
      this.twistSpeed *= Math.exp(-dt * 1.6);
      const home = Math.round(this.twist / (Math.PI * 2)) * Math.PI * 2;
      this.twist += (home - this.twist) * (1 - Math.exp(-dt * 0.9)) * Math.max(0, 1 - Math.abs(this.twistSpeed));
    }
    const goal = this.pointer.inside ? 1 : 0;
    this.pointer.strength += (goal - this.pointer.strength) * Math.min(1, dt * 5);
    this.schedule();
  }

  private beamLevel() {
    const intro = this.intro;
    let beam = 0;
    let glow = 0;
    if (intro < INTRO.done + 1) {
      const on = Math.min(1, Math.max(0, (intro - INTRO.beam) / 0.3));
      const off = 1 - Math.min(1, Math.max(0, (intro - (INTRO.flightStart + INTRO.spread + 0.3)) / 0.6));
      beam = on * off;
      glow = Math.max(0, Math.min(1, (intro - INTRO.flightStart) / 0.3)) *
        (1 - Math.min(1, Math.max(0, (intro - (INTRO.flightStart + INTRO.spread + 0.6)) / 0.9)));
    }
    for (const stream of this.streams) {
      if (stream.target < 0) continue;
      const age = this.time - stream.start;
      beam = Math.max(beam, Math.max(0, Math.min(1, age / 0.2)) * Math.max(0, 1 - Math.max(0, age - 0.75) / 0.4));
      glow = Math.max(glow, Math.exp(-Math.pow((age - 0.55) / 0.35, 2)));
    }
    return { beam, glow: Math.max(glow, 0) };
  }

  render() {
    const gl = this.gl;
    if (!this.scene || !this.cells || !this.glyphs || !this.bloomA || !this.bloomB || !this.trailA || !this.trailB) return;
    const matrix = this.view(this.time);
    const level = this.beamLevel();
    const scene = this.scenery;
    const showing = (shape: number) =>
      (scene.from === shape ? 1 - scene.mix : 0) + (scene.to === shape ? scene.mix : 0);
    const brain = showing(SHAPE.brain);
    const rush = this.reduced ? 0 : scene.rush ?? 0;
    const beam = level.beam * brain;
    const glow = Math.max(level.glow * brain, scene.prismGlow);
    const { cortex, fx, cells, ascii, blur, trail, output } = this.programs;

    // 1. Scene.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.framebuffer);
    gl.viewport(0, 0, this.scene.width, this.scene.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const pointSize = Math.min(8, Math.round((18 / this.size.cell) * Math.max(1, scene.scale * 0.95)));
    const shared = (program: Program) => {
      gl.useProgram(program.program);
      gl.uniformMatrix3fv(program.uniform("uView"), false, matrix);
      gl.uniform2f(program.uniform("uProj"), this.projection.x, this.projection.y);
      gl.uniform3fv(program.uniform("uCenter"), this.layout.center);
      gl.uniform1f(program.uniform("uTime"), this.time);
      gl.uniform1f(program.uniform("uAspect"), this.projection.aspect);
      gl.uniform3fv(program.uniform("uPrism"), this.layout.prism);
      gl.uniform1f(program.uniform("uBeamStart"), this.layout.beamStart);
      gl.uniform3f(
        program.uniform("uMouse"),
        this.pointer.x,
        this.pointer.y,
        this.reduced ? 0 : this.pointer.strength,
      );
      gl.uniform1f(program.uniform("uIntro"), this.intro);
      gl.uniform1f(program.uniform("uPointSize"), pointSize);
    };
    shared(cortex);
    gl.uniform1f(cortex.uniform("uFoldScale"), this.cortex.foldLimit);
    gl.uniform4fv(cortex.uniform("uPulse"), this.pulses);
    const moving = scene.mix > 0 ? scene : { ...scene, to: scene.from };
    gl.uniform3f(cortex.uniform("uShape"), moving.from, moving.to, scene.mix);
    gl.uniform1f(cortex.uniform("uFly"), scene.fly);
    gl.uniform1f(cortex.uniform("uSpin"), scene.spin);
    gl.uniform4fv(cortex.uniform("uRing"), this.layout.orbit);
    gl.uniform2fv(cortex.uniform("uHalf"), this.layout.half);
    const pictured = moving.from === SHAPE.face || moving.to === SHAPE.face;
    const points = this.cortex.count * (pictured ? COPIES : 1);
    gl.uniform2f(cortex.uniform("uCount"), this.cortex.count, points);
    gl.uniform1f(cortex.uniform("uSamples"), this.scene.width);
    gl.uniform2f(cortex.uniform("uTilt"), this.tilt.x, this.tilt.y);
    gl.uniform2fv(cortex.uniform("uSpokes"), scene.spokes ?? [0, 0]);
    gl.uniform1f(cortex.uniform("uRush"), rush);
    gl.uniform1f(cortex.uniform("uVoice"), scene.voice ?? 0);
    gl.uniform3fv(cortex.uniform("uShock"), this.shocks);
    const { half } = this.layout;
    for (const [unit, name, picture] of [[2, "A", scene.fromFace], [3, "B", scene.toFace ?? scene.fromFace]] as const) {
      const box = picture?.box ?? [0, 0, 1, 1];
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, (picture && this.pictures.get(picture.key)) ?? this.blank);
      gl.uniform1i(cortex.uniform("uFace" + name), unit);
      gl.uniform4f(cortex.uniform("uBox" + name), box[0] * half[0], box[1] * half[1], box[2] * half[0], box[3] * half[1]);
    }
    gl.bindVertexArray(this.cortexVao);
    gl.drawArrays(gl.POINTS, 0, points);

    shared(fx);
    gl.uniform1f(fx.uniform("uPointSize"), 1);
    gl.uniform1f(fx.uniform("uBeam"), beam);
    gl.uniform1f(fx.uniform("uPrismGlow"), glow);
    gl.uniform1f(fx.uniform("uBrain"), brain * Math.max(0, 1 - Math.max(0, scene.scale - 1) * 1.6));
    gl.uniform1f(fx.uniform("uScale"), scene.scale);
    gl.uniform1f(fx.uniform("uPrismScale"), scene.prismScale);
    const streamData = new Float32Array(STREAM_SLOTS * 4).fill(-1);
    let slot = 0;
    for (const stream of this.streams) {
      if (stream.target < 0 || slot >= STREAM_SLOTS) continue;
      const v = this.toView(stream.target);
      streamData.set([v[0], v[1], v[2], stream.start], slot * 4);
      slot++;
    }
    gl.uniform4fv(fx.uniform("uStream"), streamData);
    gl.uniform4fv(
      fx.uniform("uOrbit"),
      [1.22, 0.3, -0.23, 1.0, 1.14, 0.46, 0.42, -1.3, 1.04, 0.62, -0.6, 0.8],
    );
    gl.bindVertexArray(this.fxVao);
    gl.drawArrays(gl.POINTS, 0, this.fxCount);
    gl.disable(gl.DEPTH_TEST);

    // 2. Cells: one glyph decision per character.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.cells.framebuffer);
    gl.viewport(0, 0, this.cells.width, this.cells.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(cells.program);
    gl.bindVertexArray(this.emptyVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.texture);
    gl.uniform1i(cells.uniform("uScene"), 0);
    gl.uniform2f(cells.uniform("uGrid"), this.grid.cols, this.grid.rows);
    gl.uniform1f(cells.uniform("uTime"), this.time);
    const introFlicker = this.intro < INTRO.done ? 0.5 * (1 - this.intro / INTRO.done) : 0;
    gl.uniform1f(cells.uniform("uFlicker"), this.reduced ? 0 : 0.014 + introFlicker);
    gl.uniform3f(cells.uniform("uRamp"), RAMPS[0].length, RAMPS[1].length, RAMPS[2].length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3. Glyphs at full resolution.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.glyphs.framebuffer);
    gl.viewport(0, 0, this.glyphs.width, this.glyphs.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(ascii.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.cells.texture);
    gl.uniform1i(ascii.uniform("uCells"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(ascii.uniform("uAtlas"), 1);
    gl.uniform2f(ascii.uniform("uGrid"), this.grid.cols, this.grid.rows);
    gl.uniform2f(ascii.uniform("uCanvas"), this.glyphs.width, this.glyphs.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 4. Bloom: downsample, then blur horizontally and vertically.
    gl.useProgram(blur.program);
    gl.uniform1i(blur.uniform("uSource"), 0);
    gl.activeTexture(gl.TEXTURE0);
    const pass = (source: Target, destination: Target, x: number, y: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, destination.framebuffer);
      gl.viewport(0, 0, destination.width, destination.height);
      gl.bindTexture(gl.TEXTURE_2D, source.texture);
      gl.uniform2f(blur.uniform("uStep"), x / source.width, y / source.height);
      gl.uniform2f(blur.uniform("uSize"), destination.width, destination.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(this.glyphs, this.bloomA, 1.5, 1.5);
    pass(this.bloomA, this.bloomB, 1.2, 0);
    pass(this.bloomB, this.bloomA, 0, 1.2);

    const before = this.trailA;
    this.trailA = this.trailB;
    this.trailB = before;
    gl.useProgram(trail.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailA.framebuffer);
    gl.viewport(0, 0, this.trailA.width, this.trailA.height);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.texture);
    gl.uniform1i(trail.uniform("uNow"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, before.texture);
    gl.uniform1i(trail.uniform("uBefore"), 1);
    gl.uniform1f(trail.uniform("uKeep"), this.running ? Math.pow(0.004, this.delta) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 5. Output.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(output.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphs.texture);
    gl.uniform1i(output.uniform("uGlyphs"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.trailA.texture);
    gl.uniform1i(output.uniform("uBloom"), 1);
    gl.uniform2f(output.uniform("uCanvas"), this.canvas.width, this.canvas.height);
    const introFringe = this.intro < INTRO.done ? 2.2 * (1 - this.intro / INTRO.done) : 0;
    gl.uniform1f(output.uniform("uFringe"), (6 + introFringe * 3 + glow * 5 + rush * 26) * this.size.dpr);
    gl.uniform1f(output.uniform("uSplit"), (introFringe * 0.6 + glow * 0.4 + rush * 5) * this.size.dpr);
    gl.uniform1f(output.uniform("uBloomStrength"), 0.95 + glow * 0.6);
    gl.uniform1f(output.uniform("uLevel"), scene.level);
    gl.uniform4f(output.uniform("uFade"), 0.02, 0.02, 0.02, 0.02);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  destroy() {
    this.stop();
    this.release(this.scene);
    this.release(this.cells);
    this.release(this.glyphs);
    this.release(this.bloomA);
    this.release(this.bloomB);
    this.release(this.trailA);
    this.release(this.trailB);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
