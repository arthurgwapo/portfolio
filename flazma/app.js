// FLAZMA page: a storm over a flooded field, and the cabinet we designed standing in it.
// One number, "s", says where the visitor is in the story (0 storm, 1 air, 2 rain, 3 price, 4 dawn, 4.5 the machine).
// Scroll sets s, s sets the camera, and only a strike brings light. guide.js does the scrolling.
import { guide } from './guide.js';

/* ---------- small helpers ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
function seeded(n) { // repeatable random numbers
  let a = n >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- page parts ---------- */
const root = document.documentElement;
const canvas = document.getElementById('scene');
const motionBtn = document.getElementById('motion');
const strikeBtn = document.getElementById('strike');
const bar = document.querySelector('.bar');
const contact = document.getElementById('contact');
const turnEl = document.getElementById('turn'); // lies over the machine: drag it, or use the left and right keys
const small = Math.min(innerWidth, innerHeight) < 600;
const wantsStill = matchMedia('(prefers-reduced-motion: reduce)');
const roomy = matchMedia('(min-height: 521px)'); // shorter windows scroll like any page (same number in style.css)

/* ---------- the story and its resting places ---------- */
const parts = [...document.querySelectorAll('.stop')].map((el) => ({ el, words: el.querySelector('.words'), s: +el.dataset.s }));
const REST = [...parts.map((p) => p.s), 5.05]; // the picture at each resting place
const AIR = 2, IDEA = 5, MACHINE = 6, LAST = parts.length; // parts that wait for a strike, and the contact part
let at = 0, place = 0, still = false, ready = false; // at: 1.5 is halfway between part 1 and part 2; place: the same as s
const guided = () => root.classList.contains('gl') && roomy.matches;
const g = root.classList.contains('gl') ? guide({
  rests: () => [...parts.map(({ el }, i) => {
    const top = el.getBoundingClientRect().top + scrollY;
    return i && guided() ? top + el.firstElementChild.offsetHeight * .6 : top; // a part rests in the middle of its stretch
  }), contact.getBoundingClientRect().top + scrollY],
  legs: [2.4, 3, 3.5, 2.2, 2.6, 3.2, 2.4, 1.5],
  names: ['The storm', 'The air', 'Lightning', 'Rain', 'The price', 'The idea', 'The machine', 'Where we are', 'Contact'],
  enabled: guided, quick: () => still, frame: moved,
}) : null;

// Called by the guide each time the page moves: words, header and picture change in the same frame.
function moved(y, u) {
  at = u; const i = Math.min(LAST - 1, Math.floor(u)); place = mix(REST[i], REST[i + 1], u - i);
  parts.forEach(({ words }, k) => { // the old words are gone before the new ones begin
    // the words of the next part stay painted though invisible (.002), so a fade never has to stop and draw the letters
    const d = u - k, o = !guided() ? '' : Math.max(Math.abs(d) < 1.3 ? .002 : 0, d > 0 ? 1 - smooth(.05, .28, d) : smooth(-.36, -.07, d)).toFixed(3);
    if (words.dataset.o !== o) { words.dataset.o = o; words.style.opacity = o; }
    words.classList.toggle('off', o !== '' && o < .5);
  });
  turnEl.classList.toggle('on', !guided() || Math.abs(u - MACHINE) < .15);
  const ground = contact.getBoundingClientRect().top;
  bar.classList.toggle('solid', ground <= 1); root.classList.toggle('ground', guided() && ground < innerHeight - 8);
  if (ready) { wake(); paint(); }
}
document.addEventListener('click', (e) => { // links inside the page travel the same way
  const link = e.target.closest?.('a[href^="#"]'); if (!link || !g || !guided()) return;
  const id = link.hash.slice(1), k = id === 'contact' ? LAST : id === 'story' ? 1 : 0;
  e.preventDefault(); if (k === LAST && at >= LAST) contact.scrollIntoView({ behavior: 'smooth' }); else g.to(k);
  const goal = document.getElementById(id); if (link.className !== 'hire') { goal.tabIndex = -1; goal.focus({ preventScroll: true }); }
});
strikeBtn.addEventListener('focus', () => { if (guided() && at > .5) g.to(0); });

/* ---------- three.js, or a still picture without it ---------- */
function noScene() {
  ready = false; root.classList.remove('gl', 'ready'); parts.forEach(({ words }) => { words.style.opacity = ''; words.classList.remove('off'); });
  document.querySelector('.sky').classList.add('still'); canvas.hidden = true; g?.measure();
}
const THREE = await import('three').catch(() => null);
let renderer = null;
try {
  if (THREE && g) renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch { /* no graphics: the page reads as text over a picture */ }
if (!renderer) { noScene(); throw new Error('FLAZMA: the scene cannot be drawn here, so the page shows a picture instead.'); }

/* ---------- shared light, sky and fog ---------- */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const CLOUD_BASE = 17, CLOUD_TOP = 31, ROW = 1.0;
const U = {
  uTime: { value: 0 },
  uFlash: { value: 0 },   // the strike itself, 0 to 1, one soft rise and fall
  uLit: { value: 0 },     // what the strike leaves behind
  uBolt: { value: V(9, 0, -46) },
  uDawn: { value: 0 },
  uGreen: { value: 0 },   // how much nitrogen the leaves have had
  uNitrate: { value: 0 }, // green glow travelling in the roots
  uRain: { value: 0 },
  uPV: { value: new THREE.Matrix4() },
  uInvPV: { value: new THREE.Matrix4() },
  uClouds: { value: null },
  uClear: { value: 0 },   // 1 while a clearing in the field is open for the machine
  uTurn: { value: 0 },    // which way the machine faces, for the shade under it
};
const SPOT = V(1.7, 0, -3.4); // where the machine stands
const CUT = 4.32;             // in the dark after "The idea", the view moves to the machine

const COMMON = /* glsl */`
precision highp float;
uniform float uTime, uFlash, uLit, uDawn, uGreen, uNitrate, uRain, uClear, uTurn;
uniform vec3 uBolt;
const vec2 SPOT = vec2(${SPOT.x.toFixed(2)}, ${SPOT.z.toFixed(2)});
// how far a place is from the open ground: round the machine, and the way past it
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float fromPath(vec2 p) { return min(line(p, vec2(.7, 2.), SPOT), line(p, vec2(.9, 0.), vec2(.4, -4.4)) + .45); }
const vec3 VIOLET = vec3(.80, .70, 1.0);
const vec3 SUN = normalize(vec3(.36, .085, -1.));
const vec3 SUNLIGHT = vec3(1.0, .93, .80);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * noise(p); p = p * 2.03 + 7.1; w *= .5; } return a; }
// clear sky behind the clouds
vec3 skyColor(vec3 d) {
  float up = clamp(d.y, 0., 1.);
  vec3 dark = mix(vec3(.030, .016, .040), vec3(.012, .006, .018), smoothstep(0., .5, up));
  vec3 lit = mix(vec3(.082, .045, .098), vec3(.018, .009, .027), smoothstep(0., .40, up));
  vec3 c = mix(dark, lit, uLit);
  vec2 b = normalize(uBolt.xz - cameraPosition.xz);
  float toward = max(dot(normalize(d.xz + 1e-5), b), 0.);
  c += VIOLET * uFlash * .30 * pow(toward, 6.) * exp(-up * 3.5);
  float sd = max(dot(d, SUN), 0.);
  vec3 day = mix(vec3(.200, .130, .185), vec3(.040, .024, .064), smoothstep(0., .34, up));
  day += SUNLIGHT * (pow(sd, 18.) * .20) + vec3(1., .88, .66) * pow(sd, 2600.) * 3.;
  return mix(c, day, uDawn);
}
vec3 haze(vec3 c, vec3 p) {
  vec3 to = p - cameraPosition; float d = length(to);
  vec3 dir = to / d; dir.y = abs(dir.y) * .2 + .01;
  return mix(c, skyColor(normalize(dir)), 1. - exp(-pow(d * .0135, 1.5)));
}
// light from the bolt, treated as a tall line
vec3 boltLight(vec3 p, vec3 n, float through) {
  vec3 L = vec3(uBolt.x - p.x, 7., uBolt.z - p.z);
  float d = length(L.xz); L = normalize(L);
  float k = dot(n, L); k = mix(max(k, 0.), abs(k), through);
  return VIOLET * uFlash * (.12 + k) * 5.5 / (1. + d * d / 500.);
}
`;

/* ---------- clouds: a real volume, marched at low resolution ---------- */
function cloudTexture(n) { // tiling 3D noise: soft billows
  const rnd = seeded(11), data = new Uint8Array(n * n * n), grids = [];
  for (const c of [4, 8, 16]) {
    const g = new Float32Array(c * c * c * 3);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    grids.push([c, g]);
  }
  const cell = ([c, g], x, y, z) => { // distance to nearest scattered point
    const X = x * c, Y = y * c, Z = z * c, i = X | 0, j = Y | 0, k = Z | 0; let best = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) {
      const ii = i + a, jj = j + b, kk = k + e;
      const o = (((ii + c) % c) + ((jj + c) % c) * c + ((kk + c) % c) * c * c) * 3;
      const dx = ii + g[o] - X, dy = jj + g[o + 1] - Y, dz = kk + g[o + 2] - Z;
      best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    return 1 - Math.min(1, Math.sqrt(best));
  };
  let q = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = x / n, b = y / n, c = z / n;
    data[q++] = 255 * clamp(cell(grids[0], a, b, c) * .6 + cell(grids[1], a, b, c) * .28 + cell(grids[2], a, b, c) * .12);
  }
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const QUAD_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const flat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  uniforms, fragmentShader, vertexShader: QUAD_VERT, depthTest: false, depthWrite: false,
});

const cloudMat = flat({ ...U, uNoise: { value: null }, uSteps: { value: small ? 18 : 26 } }, COMMON + /* glsl */`
precision highp sampler3D;
varying vec2 vUv; uniform mat4 uInvPV; uniform sampler3D uNoise; uniform int uSteps;
const float LO = ${CLOUD_BASE.toFixed(1)}, HI = ${CLOUD_TOP.toFixed(1)};
float density(vec3 p) {
  vec3 q = p + vec3(uTime * .35, 0., uTime * .12);
  float h = (p.y - LO) / (HI - LO);
  float big = texture(uNoise, q * vec3(.0125, .017, .0125)).r;
  float fine = texture(uNoise, q * .047 + .3).r;
  float shape = smoothstep(-.02, .22, h) * smoothstep(1.05, .35, h);
  float cover = mix(.36, .40, uDawn);
  return clamp((big * .74 + fine * .34) * (.55 + .45 * shape) - cover, 0., 1.) * shape * 3.4;
}
void main() {
  vec4 far = uInvPV * vec4(vUv * 2. - 1., 1., 1.);
  vec3 ro = cameraPosition, rd = normalize(far.xyz / far.w - ro);
  vec3 sky = skyColor(rd), col = sky;
  if (rd.y > .004) {
    float t0 = (LO - ro.y) / rd.y, t1 = min((HI - ro.y) / rd.y, t0 + 75.);
    if (t0 < 420.) {
      float dt = (t1 - t0) / float(uSteps);
      // nine start offsets in a 3 by 3 tile; the 3 by 3 blur later averages them away exactly
      ivec2 g = ivec2(gl_FragCoord.xy) % 3; float t = t0 + dt * (float((g.x * 3 + g.y * 7 + g.x * g.y * 2) % 9) + .5) / 9.;
      float left = 1.; vec3 sum = vec3(0.);
      vec3 a = vec3(uBolt.x, LO + 3.5, uBolt.z), b = a + vec3(-17., 4., 8.), c = a + vec3(15., 6., -6.);
      float sd = max(dot(rd, SUN), 0.);
      for (int i = 0; i < uSteps; i++) {
        vec3 p = ro + rd * t; float d = density(p);
        if (d > .004) {
          vec3 la = a - p; float r = length(la);
          float block = exp(-density(p + la / r * min(r, 2.6)) * 2.6);
          float glow = 1.5 / (1. + r * r / 42.) + .5 / (1. + dot(b - p, b - p) / 50.) + .42 / (1. + dot(c - p, c - p) / 60.);
          float h = clamp((p.y - LO) / (HI - LO), 0., 1.);
          vec3 e = mix(vec3(.010, .005, .015), vec3(.030, .017, .042), h);
          e += VIOLET * glow * block * (uFlash * 4.6 + uLit * .42);
          e += vec3(.034, .019, .044) * uLit * (1. - uDawn) * (.3 + h) * block;
          vec3 m = mix(vec3(.044, .024, .064), vec3(.115, .074, .135), h) * (.5 + .5 * block) + SUNLIGHT * (pow(sd, 7.) * .42 + .012) * (1. - .6 * h) * block;
          e = mix(e, m, uDawn);
          float k = 1. - exp(-d * dt * .8);
          sum += left * k * e; left *= 1. - k;
          if (left < .03) break;
        }
        t += dt;
      }
      col = mix(sky, sky * left + sum, exp(-t0 * .0075));
    }
  }
  gl_FragColor = vec4(col, 1.);
}`);

/* ---------- crops ---------- */
const crops = { uniforms: null };
function clumpGeometry(rnd, blades, segs, spread = 1) {
  const pos = [], nor = [], tip = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const yaw = rnd() * 6.283, tall = (.62 + rnd() * .5), lean = (.12 + rnd() * .55) * spread, width = .011 + rnd() * .008;
    const ox = Math.cos(yaw) * .05 * rnd(), oz = Math.sin(yaw) * .05 * rnd(), sx = -Math.sin(yaw), sz = Math.cos(yaw), tone = rnd();
    const first = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, out = lean * Math.pow(t, 2.1), y = tall * (t - .55 * lean * Math.pow(t, 3));
      const w = width * (t < .3 ? .55 + t * 1.5 : 1) * Math.pow(1 - t, .55);
      const nx = Math.cos(yaw) * .8, nz = Math.sin(yaw) * .8, ny = .35 + t * .5;
      for (const e of [-1, 1]) {
        pos.push(ox + Math.cos(yaw) * out + sx * w * e, y, oz + Math.sin(yaw) * out + sz * w * e);
        nor.push(nx + sx * e * .5, ny, nz + sz * e * .5);
        tip.push(t, tone);
      }
      if (i < segs) { const k = first + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 2));
  g.setIndex(idx);
  return g;
}
const leafMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: COMMON + /* glsl */`
attribute vec2 tip; varying vec3 vC;
vec3 leaf(vec3 vP, vec3 n, vec2 vT, float vOwn);
void main() {
  float grow = 1. - uClear * step(fromPath(instanceMatrix[3].xz), 1.35); // no plants in the clearing
  vec4 w = modelMatrix * instanceMatrix * vec4(position * grow, 1.);
  float gust = sin(uTime * 1.3 + w.x * .5 + w.z * .35) + .5 * sin(uTime * 2.1 + w.x * 1.7);
  w.xz += vec2(.035, .015) * gust * tip.x * tip.x;
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  vC = leaf(w.xyz, n, tip, fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 4375.5));
  gl_Position = projectionMatrix * viewMatrix * w;
}
vec3 leaf(vec3 vP, vec3 n, vec2 vT, float vOwn) {
  vec3 v = normalize(cameraPosition - vP);
  // greening spreads out from the first plants
  float g = clamp(uGreen * 1.7 - length(vP.xz - vec2(0., .5)) * .012 - vOwn * .25 - (1. - vT.x) * .2, 0., 1.);
  vec3 pale = mix(vec3(.50, .47, .23), vec3(.62, .60, .30), vT.y);
  vec3 deep = mix(vec3(.028, .20, .045), vec3(.13, .37, .07), vT.y * .7 + vT.x * .3);
  vec3 base = mix(pale, deep, smoothstep(0., 1., g)) * mix(.35, 1., smoothstep(0., .6, vT.x));
  vec3 light = mix(vec3(.022, .014, .030), vec3(.29, .235, .32), uLit) * (.55 + .45 * n.y);
  light += boltLight(vP, n, .7);
  float sun = pow(max(dot(-v, SUN), 0.), 4.);
  light = mix(light, vec3(.15, .125, .16) + SUNLIGHT * (abs(dot(n, SUN)) * .22 + sun * .85), uDawn);
  vec3 c = base * light;
  vec3 L = normalize(vec3(uBolt.x - vP.x, 7., uBolt.z - vP.z));
  c += VIOLET * pow(max(dot(n, normalize(L + v)), 0.), 22.) * uFlash * .5 * vT.x;
  return haze(c, vP);
}`,
  fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }',
});

/* ---------- water and mud between the rows ---------- */
const groundMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: COMMON + /* glsl */`
uniform mat4 uPV; uniform sampler2D uClouds; varying vec3 vP;
void main() {
  vec3 v = normalize(vP - cameraPosition); float dist = length(vP - cameraPosition);
  float row = cos(vP.x * 6.28318 / ${ROW.toFixed(1)}) * .5 + .5; // 1 on the planted row
  float lump = fbm(vP.xz * vec2(3.2, 1.6));
  float fade = exp(-dist * .06);
  float mud = smoothstep(.52, .80, mix(.55, row, .3 + .7 * fade) * .75 + lump * .5);
  // ripples: wind on the water, rings when it rains
  vec2 q = vP.xz * vec2(2.2, 6.) + vec2(0., uTime * .22);
  float amp = (.010 + .05 * uRain) * (.35 + fade);
  vec3 n = normalize(vec3((noise(q) - .5) * amp, 1., (noise(q + 31.) - .5) * amp * 2.));
  vec3 r = reflect(v, n); r.y = abs(r.y);
  vec4 clip = uPV * vec4(vP + r * 300., 1.); vec2 uv = clip.xy / clip.w * .5 + .5;
  vec3 mirror = skyColor(r);
  float seen = smoothstep(0., .06, uv.x) * smoothstep(1., .94, uv.x) * smoothstep(1., .90, uv.y) * step(0., clip.w) * step(0., uv.y);
  mirror = mix(mirror, texture2D(uClouds, uv).rgb, seen);
  // the bolt, drawn out along the wet lanes
  vec2 to = uBolt.xz - vP.xz, dir = normalize(r.xz); float along = dot(to, dir);
  float off = abs(to.x * dir.y - to.y * dir.x), high = along * r.y / max(length(r.xz), .01);
  mirror += VIOLET * step(0., along) * smoothstep(${CLOUD_BASE.toFixed(1)}, 8., high) * uFlash
    * (exp(-off * off * 2.2) * 5. + exp(-off * .55) * .45);
  float fres = mix(.30, 1., pow(1. - abs(v.y), 3.));
  vec3 water = mirror * fres + vec3(.010, .006, .008);
  vec3 soil = mix(vec3(.060, .033, .030), vec3(.135, .080, .062), lump);
  vec3 light = mix(vec3(.05, .03, .06), vec3(.42, .33, .48), uLit) + boltLight(vP, n, 0.) * 1.3;
  light = mix(light, vec3(.40, .33, .36) + SUNLIGHT * .2, uDawn);
  vec3 c = mix(water, soil * light + mirror * .10, mud);
  if (uClear > .5) { // firm ground in the clearing, and the soft shade under the machine
    float firm = 1. - smoothstep(.75, 1.55, fromPath(vP.xz) + (lump - .5) * .9);
    c = mix(c, soil * (.75 + .5 * noise(vP.xz * 21.)) * light * 1.75, firm);
    vec2 o = vP.xz - SPOT; float co = cos(uTurn), si = sin(uTurn);
    float d = length(max(abs(vec2(o.x * co - o.y * si, o.x * si + o.y * co)) - vec2(.33, .30), 0.));
    c *= 1. - .46 * exp(-d * d * 70.) - .20 * exp(-d * 3.2);
  }
  gl_FragColor = vec4(haze(c, vP), 1.);
}`,
});

/* ---------- the cut face of the soil ---------- */
const soilMat = new THREE.ShaderMaterial({
  uniforms: U, vertexShader: groundMat.vertexShader,
  fragmentShader: COMMON + /* glsl */`
varying vec3 vP;
void main() {
  vec2 p = vP.xy; float depth = -p.y;
  float big = fbm(p * vec2(1.6, 3.)), grain = fbm(p * 17.);
  vec2 cellp = p * 4.2, id = floor(cellp); float stone = 0.; // a few pebbles
  for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
    vec2 k = id + vec2(i, j); float h = hash(k);
    if (h > .72) { vec2 o = cellp - k - vec2(hash(k + 3.), hash(k + 7.)); stone = max(stone, smoothstep(.10 + h * .16, .06, length(o * vec2(1., 1.5)))); }
  }
  vec3 top = vec3(.090, .050, .038), low = vec3(.120, .070, .047);
  vec3 c = mix(top, low, smoothstep(.1, 1.3, depth + big * .5)) * (.35 + grain * 1.2) * (.7 + big * .6);
  c = mix(c, vec3(.20, .16, .17) * (.6 + grain), stone * smoothstep(.12, .3, depth));
  float lane = cos(p.x * 6.28318 / ${ROW.toFixed(1)}) * .5 + .5;
  c *= mix(.45, 1., smoothstep(0., .22, depth + .05 * lane)); // wet at the surface
  c += vec3(.35, .28, .42) * uLit * smoothstep(.02, .004, depth) * smoothstep(.0, .004, depth) * (1. - lane) * .16; // shine of standing water
  float lit = mix(.10, 1.25, uLit) * exp(-depth * .38);
  vec3 col = c * (vec3(.92, .80, 1.) * lit + VIOLET * uFlash * 1.4 * exp(-depth * 1.2) + uDawn);
  // nitrate glow round each root system
  float g = 0.;
  for (int k = -3; k < 4; k++) { vec2 o = (p - vec2(float(k) * ${ROW.toFixed(1)}, -.38)) / vec2(.36, .42); g += exp(-dot(o, o)); }
  col += vec3(.10, .30, .07) * g * uNitrate * (.05 + grain * .22);
  gl_FragColor = vec4(col, 1.);
}`,
});

/* ---------- roots ---------- */
function rootGeometry(rnd) {
  const pos = [], nor = [], along = [], idx = [], SIDES = 5;
  const strand = (start, dir, length, thick, from, branch) => {
    const N = Math.max(9, Math.round(length * 34)), p = start.clone(), d = dir.clone().normalize();
    const wave = 3 + rnd() * 5, off = rnd() * 6, sag = .012 + rnd() * .03;
    const base = pos.length / 3, u = V(), w = V();
    for (let i = 0; i <= N; i++) {
      const t = i / N, r = thick * (1 - .72 * t);
      u.crossVectors(d, V(0, 0, 1)).normalize(); w.crossVectors(d, u).normalize();
      for (let k = 0; k < SIDES; k++) {
        const a = k / SIDES * 6.283, nx = u.x * Math.cos(a) + w.x * Math.sin(a), ny = u.y * Math.cos(a) + w.y * Math.sin(a), nz = u.z * Math.cos(a) + w.z * Math.sin(a);
        pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); nor.push(nx, ny, nz); along.push(from + t * length);
        if (i < N) { const c = base + i * SIDES + k, e = base + i * SIDES + (k + 1) % SIDES; idx.push(c, e, c + SIDES, e, e + SIDES, c + SIDES); }
      }
      if (branch && i > 2 && i < N - 1 && rnd() < .20) {
        const side = rnd() < .5 ? -1 : 1;
        strand(p, V(d.x + side * (.7 + rnd()), d.y * .7 - .35, (rnd() - .5) * .4), length * (.10 + rnd() * .22), r * .5, from + t * length, false);
      }
      d.x += (rnd() - .5) * .22 + Math.sin(t * wave * 2.4 + off) * .17 - d.x * .035; d.y -= sag; d.z += (rnd() - .5) * .2; d.normalize();
      p.addScaledVector(d, length / N); p.z = clamp(p.z, .012, .13);
    }
  };
  for (let i = 0; i < 15; i++) {
    const a = (i / 14 - .5) * 2.5 + (rnd() - .5) * .35;
    strand(V((rnd() - .5) * .06, .015, .04 + rnd() * .04), V(Math.sin(a), -Math.cos(a) * .9 - .1, (rnd() - .5) * .3), .42 + rnd() * .55, .0055 + rnd() * .0045, 0, true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(idx);
  return g;
}
const rootMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: /* glsl */`
attribute float along; varying float vA, vOwn; varying vec3 vN, vP;
void main() { vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; vA = along; vOwn = instanceMatrix[3].x; vN = mat3(instanceMatrix) * normal; w.xyz += normalize(vN) * .0008; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: COMMON + /* glsl */`
varying float vA, vOwn; varying vec3 vN, vP;
void main() {
  vec3 n = normalize(vN);
  vec3 c = vec3(.66, .55, .50) * (.55 + .55 * max(dot(n, normalize(vec3(-.4, .7, .6))), 0.)) * mix(.12, .95, uLit) * exp(vP.y * .5);
  // nitrate moves up the root toward the plant
  float pulse = pow(.5 + .5 * sin(vA * 17. + uTime * 2.4 + vOwn * 3.), 5.);
  c = mix(c, vec3(.30, .74, .26) * .75, uNitrate * .4) + vec3(.35, .95, .30) * pulse * uNitrate * .5 * smoothstep(0., .12, vA);
  gl_FragColor = vec4(c, 1.);
}`,
});

/* ---------- molecules ---------- */
const atomMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: /* glsl */`
attribute vec3 tint; attribute float glow; varying vec3 vN, vP, vC; varying float vG;
void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vP = w.xyz; vC = tint; vG = glow; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: COMMON + /* glsl */`
varying vec3 vN, vP, vC; varying float vG;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
  vec3 key = normalize(vec3(-.5, .75, .55)), back = normalize(vec3(uBolt.x - vP.x, 3., uBolt.z - vP.z));
  float wrap = pow(max(dot(n, key) * .6 + .4, 0.), 1.6), rim = pow(1. - max(dot(n, v), 0.), 3.);
  float room = mix(.10, .62, uLit), away = length(vP - cameraPosition);
  vec3 c = vC * (wrap * .95 + .05) * room;
  c += VIOLET * (pow(max(dot(n, normalize(key + v)), 0.), 60.) * .55 + rim * .28) * room;
  c += (vC * .7 + VIOLET * .3) * uFlash * (max(dot(n, back), 0.) * 2.6 + rim * 1.8);
  c = mix(c, vec3(.10, .36, .09) * (.35 + wrap) + rim * vec3(.35, .9, .30) * .8 + pow(max(dot(n, normalize(key + v)), 0.), 60.) * .4, vG);
  c = mix(c, skyColor(-v) * .9, smoothstep(6.5, 14., away) * .85 * step(1., cameraPosition.y));
  gl_FragColor = vec4(c, 1.);
}`,
});
const PALE = new THREE.Color(.70, .60, .84), DARK = new THREE.Color(.30, .035, .13), GREENED = new THREE.Color(.25, .75, .22);
const R_N = .22, R_O = .205, BOND = .155;

class Atoms { // instanced spheres we place by hand
  constructor(max, detail) {
    this.geo = new THREE.IcosahedronGeometry(1, detail);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.geo.setAttribute('tint', this.tint); this.geo.setAttribute('glow', this.glow);
    this.mesh = new THREE.InstancedMesh(this.geo, atomMat, max);
    this.mesh.frustumCulled = false; this.m = new THREE.Matrix4(); this.n = 0;
  }
  start() { this.n = 0; }
  put(p, r, color, glow = 0) {
    this.m.makeScale(r, r, r).setPosition(p); this.mesh.setMatrixAt(this.n, this.m);
    color.toArray(this.tint.array, this.n * 3); this.glow.array[this.n++] = glow;
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = this.tint.needsUpdate = this.glow.needsUpdate = true; }
}

function makeAir(tallScreen) { // 100 molecules in true proportion: 78 nitrogen, 21 oxygen, 1 other
  const rnd = seeded(5), box = tallScreen ? V(2.9, 2.2) : V(6.4, 2.35), list = [], centre = V(0, 11, -30);
  const pairs = tallScreen ? [[-.5, 1.5, .8], [.6, .35, 1.2], [-.55, -.75, 1.0]] : [[-1.5, .9, 1.5], [1.35, 1.15, 1.2], [.1, -.35, 2.0], [-2.2, -1.0, .9], [2.3, -.8, 1.0]];
  const taken = pairs.map((p) => V(...p));
  while (taken.length < 100 - pairs.length) { // spread them out: keep the loneliest of many tries
    let best = null, far = -1;
    for (let i = 0; i < 14; i++) {
      const p = V((rnd() * 2 - 1) * box.x, 0, rnd() * -6.6 + 2.0); p.y = (rnd() * 2 - 1) * (box.y - p.z * .34);
      if (tallScreen ? p.y < -1.5 - p.z * .12 : p.x < -.9 && p.y < .55) continue; // keep clear of the words
      let d = 9; taken.forEach((q, k) => { d = Math.min(d, p.distanceTo(q) - (k < pairs.length ? .55 : 0)); });
      if (d > far) { far = d; best = p; }
    }
    if (best) taken.push(best);
  }
  const spin = () => ({ axis: V(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), start: V(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), rate: .12 + rnd() * .25, phase: rnd() * 6 });
  const oxygenLeft = 21 - pairs.length;
  taken.slice(pairs.length).forEach((p, i) => list.push({ p, kind: i < oxygenLeft ? 'O' : i === oxygenLeft ? 'other' : 'N', ...spin() }));
  return { list, pairs: taken.slice(0, pairs.length), centre };
}

/* ---------- lightning ---------- */
const boltMat = new THREE.ShaderMaterial({
  uniforms: { uBright: { value: 0 }, uGrow: { value: 0 }, uPixel: { value: .001 } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: /* glsl */`
attribute vec3 other; attribute vec4 info; // info: side, which end, width, distance along the path
uniform float uPixel; varying float vS, vT, vW, vY;
void main() {
  vec4 a = viewMatrix * vec4(position, 1.), b = viewMatrix * vec4(other, 1.);
  vec3 d = normalize((b.xyz - a.xyz) * (info.y < .5 ? 1. : -1.));
  vec3 n = normalize(cross(d, normalize(a.xyz)));
  float w = max(info.z, uPixel * -a.z * 1.1);
  a.xyz += n * info.x * w * 16. + d * (info.y < .5 ? -1. : 1.) * w * .5;
  vS = info.x; vT = info.w; vW = info.z / w; vY = position.y;
  gl_Position = projectionMatrix * a;
}`,
  fragmentShader: /* glsl */`
uniform float uBright, uGrow; varying float vS, vT, vW, vY;
void main() {
  if (vT > uGrow) discard;
  float x = abs(vS) * 16.;
  float core = smoothstep(1.35, .35, x), halo = exp(-x * .85) * .5 + exp(-x * .26) * .10;
  float edge = smoothstep(1., .8, abs(vS));
  vec3 c = (vec3(1., .97, 1.) * core * 7. + vec3(.62, .46, 1.) * halo * 2.4) * uBright * mix(.35, 1., vW) * edge;
  gl_FragColor = vec4(c * smoothstep(${(CLOUD_BASE + 4).toFixed(1)}, ${(CLOUD_BASE - 1).toFixed(1)}, vY), 1.);
}`,
});
function boltGeometry(rnd, from, to, thick, limbs) {
  const segs = [];
  const path = (a, b, rough, depth) => { // split the line again and again, nudging each middle
    let pts = [a, b], amp = a.distanceTo(b) * rough;
    for (let i = 0; i < depth; i++) {
      const next = [pts[0]];
      for (let k = 1; k < pts.length; k++) {
        const m = pts[k - 1].clone().lerp(pts[k], .4 + rnd() * .2);
        m.x += (rnd() - .5) * amp; m.y += (rnd() - .5) * amp * .35; m.z += (rnd() - .5) * amp;
        next.push(m, pts[k]);
      }
      pts = next; amp *= .53;
    }
    return pts;
  };
  const add = (pts, w, t0, t1, taper) => pts.forEach((p, i) => {
    if (i) { const f = i / pts.length; segs.push([pts[i - 1], p, w * (taper ? 1 - .75 * f : 1), mix(t0, t1, f)]); }
  });
  const main = path(from, to, .17, 7), full = from.distanceTo(to);
  add(main, thick, 0, 1, false);
  for (let i = 0; i < limbs; i++) {
    const at = Math.floor((.12 + .66 * (i + rnd()) / limbs) * main.length), p = main[at], t = at / main.length;
    const side = (i % 2 ? 1 : -1) * (.5 + rnd()), len = full * (1 - t) * (.22 + rnd() * .36);
    const end = p.clone().add(V(side * len * .75, -len, (rnd() - .5) * len * .6)), limb = path(p, end, .2, 5);
    add(limb, thick * (.32 + rnd() * .22), t, Math.min(1, t + .4), true);
    for (let k = 0; k < 2; k++) {
      const q = limb[Math.floor((.25 + rnd() * .5) * limb.length)], l2 = len * (.18 + rnd() * .22);
      add(path(q, q.clone().add(V((rnd() - .5) * 2 * l2, -l2, (rnd() - .5) * l2)), .22, 4), thick * .17, t + .2, Math.min(1, t + .5), true);
    }
  }
  const pos = [], other = [], info = [], idx = [];
  segs.forEach(([a, b, w, t], i) => {
    for (const [p, o, e] of [[a, b, 0], [b, a, 1]]) for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); other.push(o.x, o.y, o.z); info.push(s, e, w, t); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('other', new THREE.Float32BufferAttribute(other, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 4));
  g.setIndex(idx);
  return g;
}

/* ---------- rain and the one drop we follow ---------- */
const rainMat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: COMMON + /* glsl */`
attribute vec3 seed; varying vec2 vQ; varying float vFade;
const vec3 BOX = vec3(15., 12., 15.);
void main() {
  vec3 fall = vec3(uTime * .5, -uTime * (8.5 + seed.x * 2.5), 0.);
  vec3 p = mod(seed * BOX + fall - cameraPosition, BOX) - BOX * .5 + cameraPosition;
  vec4 m = viewMatrix * vec4(p, 1.);
  vQ = position.xy; float near = -m.z;
  m.xy += vec2(position.x * .0045, position.y * (.16 + seed.z * .12)) + vec2(position.y * .008, 0.);
  vFade = smoothstep(.7, 2., near) * smoothstep(8., 4., near) * step(.03, p.y);
  gl_Position = projectionMatrix * m;
}`,
  fragmentShader: COMMON + /* glsl */`
varying vec2 vQ; varying float vFade;
void main() { float a = (1. - abs(vQ.x)) * smoothstep(-1., .9, vQ.y) * vFade * uRain; gl_FragColor = vec4(vec3(.60, .55, .70) * a * (.30 + uFlash), 1.); }`,
});
const dropMat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 vN, vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: COMMON + /* glsl */`
uniform mat4 uPV; uniform sampler2D uClouds; varying vec3 vN, vP;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float f = 1. - max(dot(n, v), 0.);
  vec4 c = uPV * vec4(vP + refract(-v, n, .75) * 30., 1.); vec2 uv = c.xy / c.w * .5 + .5; uv.y = 1. - uv.y;
  vec3 bent = texture2D(uClouds, clamp(uv, .02, .98)).rgb;
  float shine = pow(max(dot(reflect(-v, n), normalize(vec3(-.45, .75, .5))), 0.), 90.) + .35 * pow(max(dot(reflect(-v, n), normalize(vec3(.6, -.5, .6))), 0.), 24.);
  vec3 col = bent * .8 + vec3(.55, .46, .66) * pow(f, 2.6) + vec3(1., .97, 1.) * shine * 1.6 + vec3(.05, .14, .05);
  gl_FragColor = vec4(col, .30 + .65 * pow(f, 1.6) + shine);
}`,
});

/* ---------- build the world ---------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, .05, 400);
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
const quadScene = new THREE.Scene(); quadScene.add(quad);
let field, bolt, air, atoms, drop, dropAtoms, airGroup;
const DROP_LAND = V(.17, .02, .10);

function buildWorld() {
  cloudMat.uniforms.uNoise.value = cloudTexture(small ? 32 : 48);
  const backdrop = new THREE.Mesh(quad.geometry, flat(U, 'varying vec2 vUv; uniform sampler2D uClouds; void main() { vec2 e = 1. / vec2(textureSize(uClouds, 0)); vec3 c = vec3(0.); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) c += texture2D(uClouds, vUv + e * vec2(i, j)).rgb; gl_FragColor = vec4(c / 9., 1.); }'));
  backdrop.material.depthTest = true; backdrop.material.vertexShader = QUAD_VERT.replace('0., 1.)', '1., 1.)');
  backdrop.frustumCulled = false; backdrop.renderOrder = 2; scene.add(backdrop);

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), groundMat);
  plane.rotation.x = -Math.PI / 2; plane.position.z = -100; plane.renderOrder = 1; scene.add(plane); field = plane;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), soilMat); face.position.y = -3; scene.add(face);

  // plants: detailed near the lens, simple far away
  const rnd = seeded(3), o = new THREE.Object3D();
  const plants = (geo, spots, wide) => {
    const m = new THREE.InstancedMesh(geo, leafMat, spots.length);
    spots.forEach(([x, z], i) => {
      o.position.set(x + (rnd() - .5) * .10, 0, z + (rnd() - .5) * .12); o.rotation.set(0, rnd() * 6.283, 0);
      const k = .82 + rnd() * .34; o.scale.set(k * wide, k, k * wide); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    });
    m.frustumCulled = false; m.renderOrder = -9 + order++; scene.add(m);
  };
  let order = 0;
  const front = [], near = [], mid = [], far = [];
  for (let k = -8; k <= 8; k++) front.push([k * ROW, -.12]);
  for (let k = -13; k <= 13; k++) for (let z = -.55; z > -13; z -= small ? .52 : .38) near.push([k * ROW, z]);
  for (let k = -25; k <= 25; k++) for (let z = -13; z > -36; z -= small ? 1.0 : .62) mid.push([k * ROW, z]);
  for (let k = -46; k <= 46; k++) for (let z = -36; z > -88; z -= small ? 2.4 : 1.5) far.push([k * ROW, z]);
  plants(clumpGeometry(rnd, 26, 9, 1.15), front, 1);
  plants(clumpGeometry(rnd, small ? 9 : 13, 5), near, 1.1);
  plants(clumpGeometry(rnd, 7, 3), mid, 1.5);
  plants(clumpGeometry(rnd, 5, 2), far, 2.6);

  const roots = new THREE.InstancedMesh(rootGeometry(seeded(21)), rootMat, 9);
  for (let k = 0; k < 9; k++) {
    o.position.set((k - 4) * ROW, 0, 0); o.rotation.set(0, 0, 0);
    o.scale.set((k % 2 ? -1 : 1) * (.9 + (k * 37 % 10) * .03), .82 + (k * 53 % 10) * .03, 1); o.updateMatrix(); roots.setMatrixAt(k, o.matrix);
  }
  rootMat.side = THREE.DoubleSide; roots.frustumCulled = false; scene.add(roots);

  air = makeAir(innerWidth / innerHeight < .8);
  atoms = new Atoms(200, small ? 3 : 5); airGroup = new THREE.Group(); airGroup.add(atoms.mesh); scene.add(airGroup);

  drop = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 6), dropMat); shell.scale.set(.96, 1.06, .96); shell.renderOrder = 5;
  dropAtoms = new Atoms(4, 5); dropAtoms.start();
  dropAtoms.put(V(0, 0, 0), .25, GREENED, 1);
  for (let i = 0; i < 3; i++) dropAtoms.put(V(Math.cos(i * 2.094 + .5) * .42, Math.sin(i * 2.094 + .5) * .42, 0), .215, DARK);
  dropAtoms.end(); drop.add(dropAtoms.mesh, shell); scene.add(drop);

  bolt = new THREE.Mesh(new THREE.BufferGeometry(), boltMat); bolt.frustumCulled = false; bolt.renderOrder = 3; scene.add(bolt);

  const n = small ? 800 : 1500, g = new THREE.InstancedBufferGeometry(), sd = new Float32Array(n * 3);
  for (let i = 0; i < sd.length; i++) sd[i] = rnd();
  g.setAttribute('position', quad.geometry.attributes.position); g.setIndex(quad.geometry.index);
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(sd, 3)); g.instanceCount = n;
  const rain = new THREE.Mesh(g, rainMat); rain.frustumCulled = false; rain.renderOrder = 4; rain.name = 'rain'; scene.add(rain);
}

/* ---------- the machine: the outside of our design, doors closed ---------- */
const stand = new THREE.Group(); stand.position.copy(SPOT); stand.visible = false; scene.add(stand);
const TALL = 1.54, WIDE = 1.12; // metres to leave room for, whichever way it faces
const REST_TURN = .34, SIDE_TURN = 1.5; // three-quarter front view at rest, its side as it appears
const lamp = new THREE.DirectionalLight(0xffeefb, 0), rim = new THREE.DirectionalLight(0xd9c4ff, 0);
lamp.position.set(SPOT.x + 1.3, 3.6, SPOT.z + 3.4); lamp.target.position.set(SPOT.x, .8, SPOT.z);
rim.position.set(SPOT.x - 4, 3.2, SPOT.z + .8); rim.target.position.copy(lamp.target.position);
lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .01; lamp.shadow.radius = 3;
Object.assign(lamp.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: .5, far: 8 });
scene.add(lamp, lamp.target, rim, rim.target);
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
let machine = null, risen = 0, drag = 0, push = 0, held = null; // risen: how far the strike has lit it; drag: the visitor's own turn

function dusk() { // a small dusk sky for the machine's paint and metal to reflect
  const s = new THREE.Scene(), box = (r, g, b, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.background = new THREE.Color(.16, .11, .19);
  box(2.6, 2.4, 2.8, 5, 6, -7, 3, 5); box(2.2, 2.1, 2.3, 4, 7, 7, 4, 6); box(1.2, 1.1, 1.3, 12, 12, 0, 10, 0); box(.05, .06, .03, 30, 30, 0, -6, 0);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .03).texture; p.dispose(); return t;
}
async function addMachine() { // fetched and drawn once unseen, in small steps and only while the page is at rest
  const calm = async () => { do await new Promise((r) => setTimeout(r, 50)); while (g.on || busy); };
  const { loadMachine } = await import('./machine.js'), m = await loadMachine(THREE, 'machine.json');
  const quiet = { '8fd0ff': ['#efe6fb', '#d3c2ee', .75], '2c66ff': ['#4a4152', null] }; // no blue on this page
  m.group.traverse(({ material }) => {
    const q = material && quiet[material.color.getHexString()]; if (!q) return;
    material.color.set(q[0]); if (q[1]) { material.emissive.set(q[1]); material.emissiveIntensity = q[2]; }
  });
  await calm(); m.group.rotation.x = -Math.PI / 2; stand.add(m.group); stand.updateMatrixWorld(true);
  renderer.setRenderTarget(targets.scene); const compiled = renderer.compileAsync(stand, camera, scene); renderer.setRenderTarget(null); await compiled;
  await calm(); machine = m; frameMachine(); compose(4.5); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(targets.scene); renderer.render(scene, camera); renderer.setRenderTarget(null);
  turnEl.hidden = false; compose(place); wake();
}
function placeMachine(s) {
  const here = s > CUT; U.uClear.value = +(here && !!machine); stand.visible = here && !!machine; field.position.z = here ? -96 : -100;
  if (!stand.visible) return;
  const t = clamp((s - CUT) / (4.5 - CUT)), out = clamp((s - 4.5) / .35), away = Math.abs(at - MACHINE);
  if (!held) { drag += push; push = still || Math.abs(push) < .001 ? 0 : push * .88; if (away > .6) drag = push = 0; }
  const turn = REST_TURN + (SIDE_TURN - REST_TURN) * Math.pow(1 - t, 1.5) - .3 * out * out + drag * (1 - smooth(.06, .5, away));
  if (Math.abs(turn - stand.rotation.y) > 1e-4) { stand.rotation.y = U.uTurn.value = turn; renderer.shadowMap.needsUpdate = true; }
  const degrees = String(Math.round(Math.atan2(Math.sin(drag), Math.cos(drag)) * 180 / Math.PI)); if (turnEl.getAttribute('aria-valuenow') !== degrees) turnEl.setAttribute('aria-valuenow', degrees);
  const f = U.uFlash.value, on = mix(.07, 1, risen) * smooth(CUT, CUT + .03, s);
  lamp.intensity = 1.5 * on + f * 1.6; rim.intensity = .9 * on + f * 2.6; scene.environmentIntensity = .62 * on + f * .4;
}
const setTurn = (x) => { drag = Math.atan2(Math.sin(x), Math.cos(x)); wake(); };
turnEl.addEventListener('pointerdown', (e) => { if (e.button) return; held = { id: e.pointerId, x: e.clientX }; push = 0; turnEl.setPointerCapture(e.pointerId); turnEl.classList.add('held'); });
turnEl.addEventListener('pointermove', (e) => {
  if (!held || e.pointerId !== held.id) return;
  const d = (e.clientX - held.x) * 3.6 / Math.max(260, turnEl.clientWidth); held.x = e.clientX; held.t = now(); push = clamp(d, -.05, .05); setTurn(drag + d); if (d) turnEl.classList.add('used');
});
for (const n of ['pointerup', 'pointercancel']) turnEl.addEventListener(n, () => { if (!held || now() - held.t > .06) push = 0; held = null; turnEl.classList.remove('held'); wake(); });
turnEl.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); push = 0; setTurn(drag + k * .2); } });

/* ---------- drawing: clouds, scene, soft glow, print ---------- */
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const brightMat = flat({ uTex: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */`
varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
void main() { vec3 c = vec3(0.); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) c += min(texture2D(uTex, vUv + uStep * vec2(i, j)).rgb, 9.); c /= 9.; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.55, 1.6, l), 1.); }`);
const blurMat = flat({ uTex: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */`
varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
void main() { vec3 c = texture2D(uTex, vUv).rgb * .227; c += (texture2D(uTex, vUv + uStep * 1.385).rgb + texture2D(uTex, vUv - uStep * 1.385).rgb) * .316; c += (texture2D(uTex, vUv + uStep * 3.231).rgb + texture2D(uTex, vUv - uStep * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }`);
const printMat = flat({ uTex: { value: null }, uA: { value: null }, uB: { value: null }, uC: { value: null }, uDim: { value: 0 }, uShade: { value: 0 }, uSide: { value: 0 }, uFoot: { value: .62 }, uTall: { value: 0 }, uTop: { value: new THREE.Vector2(.32, .72) } }, /* glsl */`
varying vec2 vUv; uniform sampler2D uTex, uA, uB, uC; uniform float uDim, uShade, uSide, uFoot, uTall; uniform vec2 uTop;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb + texture2D(uA, vUv).rgb * .22 + texture2D(uB, vUv).rgb * .20 + texture2D(uC, vUv).rgb * .22;
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .55; c *= 1. - uDim;
  // a quiet corner for the words
  float corner = (1. - smoothstep(uTop.x, uTop.y, vUv.y)) * mix(1. - smoothstep(.22, .62, vUv.x), 1., uTall);
  c *= 1. - uShade * corner;
  c *= 1. - uSide * smoothstep(.48, .74, vUv.x) * smoothstep(.24, .42, vUv.y) * (1. - smoothstep(.66, .86, vUv.y));
  c *= 1. - uFoot * (1. - smoothstep(.02, .17, vUv.y)); // and a quiet floor for the progress bar
  c = 1. - exp(-c * 1.75); c = mix(c, c * c * (3. - 2. * c), .45);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor = vec4(c + grain * .014, 1.);
}`);

function makeTargets(w, h, samples, cloudRows = small ? 260 : 220) {
  const ch = Math.min(h / 2, cloudRows);
  return {
    w, h, clouds: RT(ch * w / h, ch), scene: RT(w, h, { samples, depthBuffer: true }),
    glow: [4, 10, 26].map((d) => [RT(w / d, h / d), RT(w / d, h / d)]),
  };
}
const dropTargets = (t) => { t.clouds.dispose(); t.scene.dispose(); t.glow.flat().forEach((r) => r.dispose()); };
function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }

function draw(t) {
  camera.updateMatrixWorld();
  U.uPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  U.uInvPV.value.copy(U.uPV.value).invert();
  // full-screen passes use another camera, so hand them the real eye point
  quadCam.position.copy(camera.position); quadCam.updateMatrixWorld();
  U.uClouds.value = null; pass(cloudMat, t.clouds); U.uClouds.value = t.clouds.texture;
  renderer.setRenderTarget(t.scene); renderer.render(scene, camera);
  let src = t.scene;
  t.glow.forEach(([a, b], i) => {
    const m = i ? blurMat : brightMat;
    m.uniforms.uTex.value = src.texture; m.uniforms.uStep.value.set(1 / src.width, 1 / src.height); pass(m, a);
    for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]]) {
      blurMat.uniforms.uTex.value = from.texture; blurMat.uniforms.uStep.value.set(x / a.width, y / a.height); pass(blurMat, to);
    }
    src = a;
  });
  const p = printMat.uniforms; p.uTex.value = t.scene.texture;
  p.uA.value = t.glow[0][0].texture; p.uB.value = t.glow[1][0].texture; p.uC.value = t.glow[2][0].texture;
  pass(printMat, null);
}

/* ---------- the story: s to camera and weather ---------- */
// s, eye, looking at, subject shift (wide screens: sideways, tall screens: upward)
const PATH = [
  [0, [.5, 1.3, -1.6], [.5, 5.6, -40], -.17, 0],
  [1, [0, 11, -20.2], [0, 11, -30], -.17, .13],
  [1.92, [0, 10.9, -22.4], [0, 10.9, -30], -.17, .13],
  [2.55, [0, .78, 2.75], [0, .50, 0], .10, -.06],
  [2.9, [0, .70, 2.45], [0, .48, 0], .10, -.06],
  [3.37, [-3, 6.4, 3], [-1, 5.6, -40], 0, 0],
  [4.15, [.4, 2.3, -3], [5, 5.2, -40], 0, 0],
  [4.85, [.4, 1.25, -4.5], [6, 3.2, -40], 0, 0],
  [5.05, [.4, 1.18, -4.7], [6, 3.0, -40], 0, 0],
];
// One smooth curve through all the views: it never overshoots a view, and never stops between two of them.
const curve = (PATH) => { const TRACK = PATH.map(([, e, l, x, y]) => [...e, ...l, x, y]), SLOPE = TRACK.map((v, i) => v.map((_, c) => {
  const a = i ? (v[c] - TRACK[i - 1][c]) / (PATH[i][0] - PATH[i - 1][0]) : null, b = TRACK[i + 1] ? (TRACK[i + 1][c] - v[c]) / (PATH[i + 1][0] - PATH[i][0]) : null;
  if (a === null || b === null) return a ?? b;
  return a * b <= 0 ? 0 : 2 * a * b / (a + b);
})); return { PATH, TRACK, SLOPE }; };
const STORY = curve(PATH); let past = STORY; // past: up to the machine, then on past it
// Stand the machine whole and large in the room the words leave free: beside them, or above them on a phone.
const free = { low: 0 };
function frameMachine() {
  const { el, words } = parts[MACHINE], pin = el.firstElementChild.getBoundingClientRect(), r = words.getBoundingClientRect(), w = view.w, h = view.h, gut = clamp(w * .034, 14, 60);
  const right = r.right - pin.left, top = r.top - pin.top, side = w - right > 270 && w > h, foot = guided() ? (w > 860 ? 116 : 70) : 20, hint = 30;
  const x0 = side ? right + 20 : 14, x1 = side ? w - gut : w - 14, y0 = w > 860 ? 86 : 64, y1 = Math.max(y0 + 120, (side ? h - foot : top - 8) - hint);
  Object.assign(turnEl.style, { left: x0 + 'px', width: x1 - x0 + 'px', top: y0 + 'px', height: y1 + hint - y0 + 'px' });
  const scale = Math.min((y1 - y0) / (TALL * 1.12), (x1 - x0) / (WIDE * 1.15)), D = Math.max(2.3, h / (2 * Math.tan(Math.PI * 25 / 180) * scale)), A = .24;
  const from = (k, up) => { const e = [SPOT.x - Math.sin(A) * D * k, 1.3 + up, SPOT.z + Math.cos(A) * D * k], c = [SPOT.x, TALL / 2, SPOT.z], n = 40 / D; return [e, c.map((v, i) => e[i] + (v - e[i]) * n)]; };
  const shift = [.5 - (x0 + x1) / 2 / w, .5 - (y0 + y1) / 2 / h], on = PATH.slice(-2).map(([s, e, [x, y, z]]) => [s, e, [x + (w > h ? 0 : 7), y, z], 0, 0]);
  past = curve([[CUT, ...from(1.22, .12), ...shift], [4.5, ...from(1, 0), ...shift], ...on]);
  free.low = side ? 0 : 1 - y1 / h; // the shade behind the words starts under the machine
}
const shot = STORY.TRACK[0].slice(), eye = V(), aim = V();
function placeCamera(s) {
  const late = s > CUT && !!machine, { PATH, TRACK, SLOPE } = late ? past : STORY;
  let i = 0; while (i < PATH.length - 2 && s > PATH[i + 1][0]) i++;
  const h = PATH[i + 1][0] - PATH[i][0], t = clamp((s - PATH[i][0]) / h), t2 = t * t, t3 = t2 * t;
  for (let c = 0; c < shot.length; c++) shot[c] = (2 * t3 - 3 * t2 + 1) * TRACK[i][c] + (t3 - 2 * t2 + t) * h * SLOPE[i][c] + (3 * t2 - 2 * t3) * TRACK[i + 1][c] + (t3 - t2) * h * SLOPE[i + 1][c];
  const w = view.w, high = view.h, wide = w / high > 1;
  camera.position.copy(eye.set(shot[0], shot[1], shot[2])); aim.set(shot[3], shot[4], shot[5]);
  // narrow frames: wet lane to the right of the words, and later keep the sun in view
  if (!wide && !late) aim.x += 7 * smooth(3.4, 4.1, s) - 5 * (1 - smooth(.2, .9, s));
  camera.lookAt(aim);
  camera.aspect = w / high;
  if (late) camera.setViewOffset(w, high, shot[6] * w, shot[7] * high, w, high);
  else if (wide) camera.setViewOffset(w, high, shot[6] * w, 0, w, high);
  else camera.setViewOffset(w, high, 0, shot[7] * high, w, high);
}

const tmp = V(), q1 = V(), q2 = V(), col = new THREE.Color();
function placeAir(s) {
  airGroup.visible = s > .3 && s < 2.2; if (!airGroup.visible) return;
  airGroup.position.copy(air.centre); const leave = 1 - smooth(1.98, 2.2, s);
  const big = view.w > view.h ? 1 : .78; // slightly smaller molecules on tall screens
  const time = U.uTime.value; atoms.start();
  for (const m of air.list) { // each one swells up where it hangs, none of them travel
    const k = smooth(.3 + m.phase * .04, .7 + m.phase * .04, s) * leave;
    q1.copy(m.start).applyAxisAngle(m.axis, m.phase + time * m.rate).multiplyScalar(BOND * big * k);
    tmp.copy(m.p); tmp.y += Math.sin(time * .5 + m.phase) * .05;
    if (m.kind === 'other') { atoms.put(tmp, .2 * k, col.setRGB(.35, .3, .4)); continue; }
    const c = m.kind === 'N' ? PALE : DARK, r = (m.kind === 'N' ? R_N : R_O) * big * k;
    atoms.put(q2.copy(tmp).add(q1), r, c); atoms.put(q2.copy(tmp).sub(q1), r, c);
  }
  // one nitrogen pair and one oxygen pair part, then rejoin as two new pairs
  air.pairs.forEach((c, i) => {
    const k = smooth(.4 + i * .04, .8 + i * .04, s) * leave;
    const r = smooth(1.56 + i * .02, 1.86 + i * .02, s), away = Math.sin(Math.min(1, r * 1.15) * Math.PI) * .24, join = smooth(.35, 1, r);
    for (const up of [-1, 1]) {
      const y = mix(BOND, .72, join) * up + away * up, axis = i % 2 ? .5 : -.4, turn = axis + join * up * (.35 + i * .2);
      const x = (mix(.40, BOND, join) + away * .3) * k, cx = -Math.sin(axis) * y * k, cy = Math.cos(axis) * y * k, dx = Math.cos(turn) * x, dy = Math.sin(turn) * x;
      atoms.put(tmp.set(c.x + cx - dx, c.y + cy - dy, c.z), R_N * big * k, PALE, join);
      atoms.put(tmp.set(c.x + cx + dx, c.y + cy + dy, c.z + .02), R_O * big * k, DARK);
    }
  });
  atoms.end();
}
function placeDrop(s) { // it falls with the visitor, then lands beside the plant
  const size = .15 * smooth(1.98, 2.12, s) * (1 - smooth(2.57, 2.65, s)), k = smooth(2.42, 2.59, s);
  drop.visible = size > .0005; if (!drop.visible) return;
  camera.updateMatrixWorld();
  q1.copy(DROP_LAND).applyMatrix4(camera.matrixWorldInverse); q1.z = Math.min(q1.z, -.8); // where it lands, seen from the lens
  tmp.set(view.w > view.h ? -.05 : 0, 0, -1.5).lerp(q1, k);
  tmp.y = Math.max(tmp.y, tmp.z * .27); // keep it in the picture all the way down
  drop.position.copy(tmp.applyMatrix4(camera.matrixWorld));
  drop.scale.setScalar(size * mix(1, .45, k));
  drop.rotation.set(0, Math.sin(U.uTime.value * .7) * .35, U.uTime.value * .12);
}
function setWeather(s) {
  U.uGreen.value = smooth(2.63, 2.90, s) * (1 - .85 * smooth(3.05, 3.35, s)) + .95 * smooth(3.7, 4.15, s);
  U.uNitrate.value = smooth(2.57, 2.70, s) * (1 - smooth(3.0, 3.25, s));
  U.uRain.value = smooth(1.98, 2.2, s) * (1 - smooth(2.98, 3.25, s));
  const near = s > CUT && machine ? 1 - smooth(4.52, 4.74, s) : 0; // dusk while we stand at the machine
  U.uDawn.value = smooth(3.72, 4.1, s) * (1 - .45 * near);
  scene.getObjectByName('rain').visible = U.uRain.value > .01;
  printMat.uniforms.uTall.value = view.w > view.h ? 0 : 1;
  printMat.uniforms.uShade.value = (view.w > view.h ? .5 : .55) * (1 - smooth(.3, .8, s)) + .68 * smooth(3.5, 4, s);
  printMat.uniforms.uSide.value = view.w > view.h ? .6 * smooth(2.6, 2.86, s) * (1 - smooth(2.92, 3.1, s)) : 0;
  printMat.uniforms.uDim.value = .42 * smooth(3.0, 3.3, s) * (1 - smooth(3.45, 3.75, s));
  if (machine) printMat.uniforms.uDim.value += s > CUT ? Math.max(1 - smooth(CUT, CUT + .05, s), .5 * near * (1 - risen)) : smooth(4.19, CUT - .005, s); // dark for a breath, then the strike
  const low = near * +(free.low > 0); printMat.uniforms.uTop.value.set(mix(.32, free.low - .12, low), mix(.72, free.low + .02, low));
}

/* ---------- strikes ---------- */
const GAP = 1.6; // seconds between strikes, so never more than one flash a second
const SPOTS = {
  field: { from: [5, 0, -4], at: [.5, 0, -46], thick: .085, limbs: 9 },
  air: { from: [2, 0, 0], at: [3.2, 0, -36], thick: .05, limbs: 7 },
  dawn: { from: [4, 0, 0], at: [5, 0, -60], thick: .10, limbs: 8 },
  machine: { from: [-3, 0, 0], at: [innerWidth > innerHeight ? 0 : 5, 0, -44], thick: .085, limbs: 8 },
};
let struck = -99, lastSeed = 7, last = 'field', lit = 0;
const now = () => performance.now() / 1000;
function makeBolt(kind, seed) {
  const k = SPOTS[kind], rnd = seeded(seed), [x, , z] = k.at; // the field bolt always lands at the end of the wet lane
  const lean = kind === 'field' ? (rnd() - .35) * 1.6 : rnd() + .2;
  return { seed, geometry: boltGeometry(rnd, V(x + k.from[0] * lean, CLOUD_BASE + 5, z + k.from[2]), V(x, 0, z), k.thick, k.limbs) };
}
const spare = {}; // the next bolt of each kind is made ahead, so a strike costs nothing
const later = window.requestIdleCallback ?? ((f) => setTimeout(f, 200));
const prepare = (kind) => { spare[kind] ??= makeBolt(kind, (Date.now() ^ (Math.random() * 1e9)) >>> 0); };
function aimBolt(kind, made) {
  bolt.geometry.dispose(); bolt.geometry = made.geometry; U.uBolt.value.set(SPOTS[kind].at[0], 0, SPOTS[kind].at[2]);
}
function strike(kind) {
  if (now() - struck < GAP) return false;
  prepare(kind); const made = spare[kind]; spare[kind] = null; later(() => prepare(kind));
  aimBolt(kind, made); lastSeed = made.seed; last = kind; struck = now(); wake();
  document.getElementById('keep').hidden = false;
  strikeBtn.setAttribute('aria-disabled', 'true');
  setTimeout(() => strikeBtn.removeAttribute('aria-disabled'), GAP * 1000);
  return true;
}
function lightNow(t) { // one soft rise, one slow fall
  const soft = still || wantsStill.matches; // with reduced motion set, a strike is a slow glow and never a flash
  const age = t - struck; let f = 0, shown = 0;
  if (soft) { // a glow that stays while its part is on screen
    const near = last === 'field' ? 1 - smooth(.1, .5, at) : last === 'air' ? smooth(1.4, 1.7, at) * (1 - smooth(2.05, 2.3, at)) : 0;
    f = .24 * smooth(0, 1.4, age) * near; shown = f * 2.6;
  } else {
    f = smooth(0, .16, age) * Math.exp(-Math.max(0, age - .16) / .55);
    shown = f * 1.3;
  }
  U.uFlash.value = f; boltMat.uniforms.uBright.value = shown; boltMat.uniforms.uGrow.value = soft ? 2 : clamp(age / .13) * 1.02;
  bolt.visible = shown > .002;
  if (struck > 0) lit = Math.max(lit, smooth(0, soft ? 1.4 : .5, age));
  U.uLit.value = lit;
  if (at < 5.35) risen = 0; else if (done.has('machine')) risen = last === 'machine' ? Math.max(risen, smooth(0, soft ? 1.6 : .5, age)) : 1;
}
// which bolt, where on the way it falls, the part whose heading it wakes
const TRIGGERS = [['field', .04, 0], ['air', 1.54, AIR], ['dawn', 4.32, IDEA], ['machine', 5.62, MACHINE]];
const done = new Set(); let opened = Infinity;
function checkTriggers(t) {
  for (const [kind, from, part] of TRIGGERS) {
    if (part && at < from - .25) done.delete(kind); // it can fall again on the next visit
    if (!done.has(kind) && (at >= from || (!part && t > opened))) {
      if (at > part + .6) { done.add(kind); lit = Math.max(lit, .9); } // already far past it
      else if (strike(kind)) done.add(kind);
    }
    const { el } = parts[part]; // the heading lights up with its strike, and is never left dark behind the visitor
    if (el.classList.contains('waits') && done.has(kind) && at > part - .2) el.classList.remove('waits');
  }
}

/* ---------- size: chosen once for the window, never while scrolling ---------- */
const view = { w: 1, h: 1 }, PIXELS = small ? 1.0e6 : 1.05e6; // the same amount of work on every screen
const STEPS = small ? [16, 12, 9] : [14, 11, 8]; // slower machines get softer clouds, not a slower story
let targets = null, level = 0, sizeKey = '';
function resize() {
  const box = canvas.getBoundingClientRect(), key = Math.round(box.width) + 'x' + Math.round(box.height) + '@' + devicePixelRatio;
  if (key === sizeKey || !box.width) return; sizeKey = key;
  view.w = box.width; view.h = box.height;
  const dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.5, Math.sqrt(PIXELS / (view.w * view.h)));
  renderer.setSize(Math.round(view.w * dpr), Math.round(view.h * dpr), false);
  if (targets) dropTargets(targets);
  targets = makeTargets(view.w * dpr, view.h * dpr, 2); cloudMat.uniforms.uSteps.value = STEPS[level];
  boltMat.uniforms.uPixel.value = 2 * Math.tan(Math.PI * 25 / 180) / (view.h * dpr);
  if (machine) frameMachine();
}

/* ---------- frame ---------- */
let looping = false, busy = false, before = 0, dirty = 0, slow = .016, frames = -30, painted = -1;
const covered = () => contact.getBoundingClientRect().top <= 0;
function wake() { dirty = 3; if (!looping && ready && !document.hidden) { looping = true; requestAnimationFrame(loop); } }
function compose(s) { placeCamera(s); setWeather(s); placeAir(s); placeDrop(s); placeMachine(s); }
function paint() { // at most once per screen refresh
  const refresh = document.timeline.currentTime; if (refresh === painted || busy || covered()) return; painted = refresh;
  const t = now(), real = t - before; before = t;
  if (!still) U.uTime.value += Math.min(.05, real);
  checkTriggers(t); lightNow(t); compose(place); draw(targets);
  if (real < .3 && ++frames > 0) {
    slow = mix(slow, Math.min(real, .1), .04);
    if (frames > 40 && slow > .024 && level < STEPS.length - 1) { cloudMat.uniforms.uSteps.value = STEPS[++level]; frames = -30; slow = .016; }
  }
}
function loop() {
  if (document.hidden || covered() || !ready) { looping = false; return; }
  if (!g.on || now() - before > .1) paint(); // while the page is travelling, the guide asks for each picture itself
  if (still && now() - struck > 2 && --dirty <= 0) { looping = false; return; }
  requestAnimationFrame(loop);
}

/* ---------- a picture of one bolt, used by "Save my bolt" ---------- */
export async function picture(w, h, seed = lastSeed, o = {}) {
  busy = true;
  const keep = { w: view.w, h: view.h, lit: U.uLit.value, flash: U.uFlash.value, time: U.uTime.value };
  const old = targets; view.w = w; view.h = h; renderer.setSize(w, h, false); targets = makeTargets(w, h, 4, 640);
  cloudMat.uniforms.uSteps.value = 64;
  aimBolt('field', makeBolt('field', seed)); last = 'field';
  boltMat.uniforms.uPixel.value = 2 * Math.tan(Math.PI * 25 / 180) / h * (o.line ?? 1.3);
  compose(0); U.uTime.value = o.time ?? 20; U.uLit.value = 1; U.uFlash.value = o.flash ?? .32; U.uGreen.value = o.green ?? 1;
  boltMat.uniforms.uBright.value = 1.2; boltMat.uniforms.uGrow.value = 2; bolt.visible = true;
  printMat.uniforms.uShade.value = o.shade ?? 0; printMat.uniforms.uSide.value = printMat.uniforms.uFoot.value = 0;
  camera.clearViewOffset(); camera.aspect = w / h; camera.fov = o.fov ?? 50; camera.updateProjectionMatrix();
  if (o.eye) camera.position.set(...o.eye); camera.lookAt(...(o.look ?? [-1, 6.8, -40]));
  draw(targets);
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', .93));
  dropTargets(targets); targets = old; printMat.uniforms.uFoot.value = .62;
  camera.fov = 50; view.w = keep.w; view.h = keep.h; U.uLit.value = keep.lit; U.uFlash.value = keep.flash; U.uTime.value = keep.time;
  sizeKey = ''; resize(); busy = false; wake(); return blob;
}

/* ---------- start: prepare and draw everything once, unseen, so nothing stutters later ---------- */
const breathe = () => new Promise((r) => setTimeout(r));
async function warmUp() {
  const inside = new THREE.Scene(), outside = new THREE.Scene();
  for (const m of [cloudMat, brightMat, blurMat]) inside.add(new THREE.Mesh(quad.geometry, m));
  outside.add(new THREE.Mesh(quad.geometry, printMat));
  renderer.setRenderTarget(targets.scene); const jobs = [renderer.compileAsync(scene, camera), renderer.compileAsync(inside, quadCam)];
  renderer.setRenderTarget(null); jobs.push(renderer.compileAsync(outside, quadCam));
  await Promise.all(jobs); scene.environment = dusk(); await breathe();
  for (const s of [1.7, 2.1, 2.7, 0]) {
    compose(s); bolt.visible = airGroup.visible = drop.visible = scene.getObjectByName('rain').visible = s > 0;
    draw(targets); await breathe();
  }
  renderer.getContext().finish();
}
function setStill(on) {
  still = on; motionBtn.innerHTML = (on ? 'Play' : 'Pause') + '<span> motion</span>'; motionBtn.setAttribute('aria-pressed', String(on)); wake();
}
let resizing = 0;
try {
  buildWorld(); await breathe(); aimBolt('field', makeBolt('field', 7)); resize(); await warmUp();
  for (const kind in SPOTS) prepare(kind);
  setStill(still);
  motionBtn.addEventListener('click', () => setStill(!still));
  strikeBtn.addEventListener('click', () => { if (strike('field')) done.add('field'); });
  addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { resize(); wake(); }, 160); });
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); noScene(); });
  document.getElementById('save').addEventListener('click', async () => {
    const note = document.getElementById('saved'); note.textContent = 'Drawing your bolt.';
    const blob = await picture(1200, 1500), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'my-lightning.jpg'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); note.textContent = 'Saved to your downloads.';
  });
  before = now(); opened = before + 1.1; ready = true; // the first bolt falls by itself soon after the field appears
  root.classList.add('ready'); wake();
  document.fonts?.ready.then(() => { if (machine) { frameMachine(); wake(); } });
  setTimeout(() => later(() => addMachine().catch((e) => console.warn('The 3D model did not load, so the words stand alone.', e))), 2600);
} catch (e) { console.error(e); noScene(); }
