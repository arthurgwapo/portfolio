// One grain of palay (unhusked rice), its husk, and the water on it.
// Unit of length: one grain = 1.
import * as THREE from 'three';

const TAU = Math.PI * 2;

// Husk nerves run the length of the grain. Angles are in turns around it.
const NERVES = [0, 0.1, 0.9, 0.195, 0.805, 0.5, 0.41, 0.59];
const SEAMS = [0.29, 0.71];

const wrap = (d) => d - Math.round(d);
const bell = (d, w) => Math.exp(-(d * d) / (w * w));

function nerveHeight(a) {
  let h = 0;
  for (const n of NERVES) h += bell(wrap(a - n), 0.019);
  for (const s of SEAMS) h -= 0.9 * bell(wrap(a - s), 0.013);
  return h;
}

// A point on the husk: t runs from base (0) to point (1), a is the turn.
export function huskPoint(t, a, relief, out = new THREE.Vector3()) {
  const s = Math.sin(Math.PI * Math.pow(t, 0.94));
  const body = Math.pow(Math.max(s, 0), 0.58 + 0.34 * t);
  const c = Math.cos(a * TAU), n = Math.sin(a * TAU);
  const rib = relief * nerveHeight(a) * s;
  const wide = 0.168 * body + rib;
  const deep = 0.118 * body + rib;
  // the grain is a little fuller along one edge, and slightly curved
  const z = c * wide * (c > 0 ? 1.08 : 0.94) + 0.03 * Math.sin(Math.PI * t);
  return out.set(t - 0.5, n * deep, z);
}

export function huskGeometry(along, around, relief = 0) {
  const pos = [], nor = [], uv = [], idx = [];
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  const e = 1e-3;
  for (let i = 0; i <= along; i++) {
    // rows sit closer together near both ends
    const k = i / along;
    const t = 0.5 - 0.5 * Math.cos(Math.PI * (0.02 + 0.96 * k));
    for (let j = 0; j <= around; j++) {
      const a = j / around;
      huskPoint(t, a, relief, p);
      huskPoint(Math.min(t + e, 0.9999), a, relief, q);
      huskPoint(Math.max(t - e, 0.0001), a, relief, r);
      u.subVectors(q, r);
      huskPoint(t, a + e, relief, q);
      huskPoint(t, a - e, relief, r);
      v.subVectors(q, r);
      u.cross(v).normalize();
      pos.push(p.x, p.y, p.z);
      nor.push(u.x, u.y, u.z);
      uv.push(t, a);
      if (i < along && j < around) {
        const w = around + 1, o = i * w + j;
        idx.push(o, o + w, o + 1, o + 1, o + w, o + w + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ---------- shared shader code ----------

export const NOISE = /* glsl */`
float hash1(float n){ return fract(sin(n) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x),
             mix(hash2(i + vec2(0,1)), hash2(i + vec2(1,1)), f.x), f.y);
}
`;

// Grains dry one by one, the far ones (nearest the sun) first.
export const DRYING = /* glsl */`
float dryness(vec3 w, float seed, float world){
  float order = 0.55 * seed + 0.45 * clamp((w.z + 112.0) / 54.0, 0.0, 1.0);
  return smoothstep(order * 0.68, order * 0.68 + 0.32, world);
}
vec3 huskColour(float seed, float t, float relief, float dry){
  float pick = fract(seed * 17.31);
  vec3 c = mix(vec3(0.72, 0.43, 0.115), vec3(0.60, 0.335, 0.08), pick);
  c = mix(c, vec3(0.80, 0.53, 0.19), step(0.72, fract(seed * 7.7)) * 0.7);
  c = mix(c, vec3(0.42, 0.40, 0.10), step(0.93, fract(seed * 31.3)) * 0.65);
  c *= 0.86 + 0.22 * relief;
  c = mix(c, c * vec3(0.72, 0.60, 0.48), smoothstep(0.13, 0.0, t) + 0.7 * smoothstep(0.93, 1.0, t));
  // water fills the husk: darker and richer
  vec3 soaked = c * vec3(0.50, 0.36, 0.26);
  // dry husk in the sun: bright ripe gold
  vec3 ripe = c * vec3(1.35, 1.42, 0.95);
  return mix(soaked, ripe, dry);
}
`;

// The sky that wet things mirror. Used for the light and for the beads.
export const MIRROR = /* glsl */`
float soft(float a, float b, float x){ return smoothstep(a, b, x); }
vec3 mirrorSky(vec3 d){
  float up = d.y;
  vec3 c = mix(vec3(0.10, 0.125, 0.14), vec3(0.20, 0.24, 0.26), soft(-0.02, 0.25, up));
  c = mix(c, vec3(0.055, 0.070, 0.080), soft(0.25, 0.8, up));
  c = mix(c, vec3(0.018, 0.022, 0.024), soft(0.0, -0.12, up));
  // the bright break in the cloud, and a second faint one behind the viewer
  float az = atan(d.x, -d.z);
  float gap = soft(0.62, 0.10, abs(az - 0.42)) * soft(0.03, 0.12, up) * soft(0.33, 0.15, up);
  c += vec3(2.5, 2.8, 2.85) * gap;
  float back = soft(0.55, 0.35, abs(az + 2.2)) * soft(0.40, 0.50, up) * soft(0.80, 0.70, up);
  c += vec3(3.4, 3.7, 3.8) * back;
  return c;
}
`;

export function skyLight(renderer) {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: MIRROR + 'varying vec3 vD; void main(){ gl_FragColor = vec4(mirrorSky(normalize(vD)), 1.0); }',
    }),
  );
  scene.add(dome);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0, 0.1, 50);
  pm.dispose();
  dome.geometry.dispose();
  dome.material.dispose();
  return rt.texture;
}

// ---------- husk surface ----------

// close: true for a single grain seen from very near (ribs are in the mesh,
// skin texture is added here). false for the thousands (ribs are added here).
// drift: true for the layer on the road, where some grains wash away.
export function huskSurface(shared, { close = false, fine = false, drift = false, dry = null } = {}) {
  const Base = close ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Base({ color: 0xffffff, roughness: 1, metalness: 0 });
  if (close) { m.clearcoat = 1; m.clearcoatRoughness = 0.045; }
  m.defines = { ...m.defines };
  if (close) m.defines.CLOSE = '';
  if (close || fine) m.defines.SKIN = '';
  if (drift) m.defines.DRIFT = '';
  m.customProgramCacheKey = () => `husk${close}${fine}${drift}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uDry = close && dry ? dry : shared.uDry;
    s.uniforms.uWash = shared.uWash;
    s.uniforms.uGlow = shared.uGlow;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        ${DRYING}
        uniform float uDry, uWash;
        varying vec2 vHusk; varying vec3 vLong; varying float vSeed, vDryNow, vOpen;
        #ifndef CLOSE
          attribute vec3 aGrain; // seed, how open to the sky, wash order (0 = stays)
        #endif`)
      .replace('#include <project_vertex>', `
        vHusk = uv;
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
          vLong = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0));
        #else
          vLong = normalize(mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0));
        #endif
        #ifdef CLOSE
          vSeed = 0.31; vOpen = 1.0; vDryNow = uDry;
          vec3 nw = mat3(modelMatrix) * objectNormal;
          vOpen = 0.42 + 0.58 * smoothstep(-0.9, 0.5, nw.y);
        #else
          vec4 base = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vSeed = aGrain.x;
          vDryNow = dryness(base.xyz, aGrain.x, uDry);
          vec3 nw = normalize(mat3(instanceMatrix) * objectNormal);
          vOpen = aGrain.y * (0.34 + 0.66 * smoothstep(-0.7, 0.7, nw.y));
          #ifdef DRIFT
            if (aGrain.z > 0.0) {
              // runoff carries the grain to the road edge, then away
              float g = clamp(uWash * 1.75 - aGrain.z * 0.75, 0.0, 1.0);
              g = g * g * (3.0 - 2.0 * g);
              float spin = g * (aGrain.x - 0.5) * 5.0;
              vec3 r = placed.xyz - base.xyz;
              r.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * r.xz;
              float reach = base.x + 1.2 + 3.4 * aGrain.x;
              vec3 go = vec3(-reach * smoothstep(0.0, 0.55, g),
                             -base.y * 0.8 * smoothstep(0.0, 0.3, g),
                             46.0 * g * g * (0.55 + 0.45 * aGrain.x));
              placed.xyz = base.xyz + r * (1.0 - smoothstep(0.86, 1.0, g)) + go;
              vOpen = mix(vOpen, 1.0, g);
            }
          #endif
        #endif
        vec4 mvPosition = modelViewMatrix * placed;
        gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${DRYING}
        uniform float uGlow;
        varying vec2 vHusk; varying vec3 vLong; varying float vSeed, vDryNow, vOpen;
        float around1(float d){ return d - floor(d + 0.5); }
        // height (x) and slope (y) of the husk nerves
        vec2 nerves(float a){
          vec2 r = vec2(0.0); float d, b;
          #define RIB(at, amt, w) d = around1(a - at); b = amt * exp(-d * d / (w * w)); r += vec2(b, -2.0 * d / (w * w) * b);
          RIB(0.0, 1.0, 0.024) RIB(0.1, 1.0, 0.024) RIB(0.9, 1.0, 0.024)
          RIB(0.195, 1.0, 0.024) RIB(0.805, 1.0, 0.024)
          RIB(0.5, 1.0, 0.024) RIB(0.41, 1.0, 0.024) RIB(0.59, 1.0, 0.024)
          RIB(0.29, -0.9, 0.016) RIB(0.71, -0.9, 0.016)
          return r;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 rib = nerves(vHusk.y);
        float ribSeen = 1.0 - smoothstep(0.012, 0.05, fwidth(vHusk.y));
        float tone = 0.45 + 0.5 * rib.x * ribSeen;
        #ifdef SKIN
          // rows of tiny bumps, as on a real rice husk
          float row = vHusk.y * 74.0;
          float bead = vHusk.x * 92.0 + 0.5 * floor(row) + 0.35 * sin(floor(row) * 2.3);
          float skinSeen = 1.0 - smoothstep(0.25, 0.7, max(fwidth(row), fwidth(bead)));
          tone += 0.22 * skinSeen * (cos(6.28318 * bead) * -cos(6.28318 * row)) * 0.5;
          tone += 0.10 * sin(vHusk.x * 23.0 + vHusk.y * 9.0) * sin(vHusk.x * 7.0);
        #endif
        diffuseColor.rgb = huskColour(vSeed, vHusk.x, tone, vDryNow);`)
      .replace('#include <roughnessmap_fragment>', `
        #ifdef CLOSE
          float roughnessFactor = mix(0.42, 0.74, vDryNow);
        #else
          float roughnessFactor = mix(0.17 + 0.14 * vSeed, 0.72, vDryNow);
        #endif`)
      .replace('#include <normal_fragment_maps>', `
        vec3 long1 = normalize(vLong - normal * dot(vLong, normal));
        vec3 turn1 = cross(normal, long1);
        float ends = smoothstep(0.0, 0.14, vHusk.x) * smoothstep(1.0, 0.86, vHusk.x);
        #ifndef CLOSE
          normal = normalize(normal + turn1 * rib.y * 0.0115 * ribSeen * ends);
        #endif
        #ifdef SKIN
          vec2 sl = 0.30 * skinSeen * ends * vec2(sin(6.28318 * bead) * (0.5 - 0.5 * cos(6.28318 * row)),
                                                 sin(6.28318 * row) * (0.5 + 0.5 * cos(6.28318 * bead)));
          sl *= mix(0.55, 1.0, vDryNow);
          normal = normalize(normal + long1 * sl.x + turn1 * sl.y);
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef CLOSE
          material.clearcoat *= 1.0 - vDryNow;
        #endif`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= vOpen;
        reflectedLight.indirectSpecular *= vOpen;
        reflectedLight.directDiffuse *= 0.35 + 0.65 * vOpen;
        reflectedLight.directSpecular *= vOpen;
        // sunlight passing through dry husk
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.80, 0.42) * uGlow * vDryNow * vOpen;`);
  };
  return m;
}

// ---------- water beads ----------

export function beadSurface(shared, own = null) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uDry: own || shared.uDry,
      uWarm: shared.uGlow,
      uTo: { value: new THREE.Vector3(0.45, 0.42, -0.79).normalize() },
    },
    vertexShader: /* glsl */`
      attribute vec2 aBead; // seed, when it dries
      uniform float uDry; varying vec3 vN, vP; varying float vS;
      void main(){
        float left = 1.0 - smoothstep(aBead.y * 0.55, aBead.y * 0.55 + 0.22, uDry);
        vec4 w = modelMatrix * instanceMatrix * vec4(position * left, 1.0);
        mat3 m = mat3(modelMatrix) * mat3(instanceMatrix);
        vN = normalize(m * (normal / vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2]))));
        vP = w.xyz; vS = aBead.x;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      ${MIRROR}
      uniform vec3 uTo; uniform float uWarm; varying vec3 vN, vP; varying float vS;
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
        float facing = max(dot(n, v), 0.0);
        float edge = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        // husk seen through water: light gathers on the side away from the sky break
        vec3 from = normalize(vec3(uTo.x, 0.25, uTo.z));
        float gather = smoothstep(0.62, 1.0, dot(n, normalize(vec3(-uTo.x * 0.6, -0.45, -uTo.z))));
        float shade = smoothstep(0.25, 0.95, dot(n, from));
        vec3 through = mix(vec3(0.006, 0.004, 0.002), vec3(0.52, 0.31, 0.11), gather);
        vec3 c = mix(through, mirrorSky(reflect(-v, n)), edge);
        float glint = smoothstep(0.975, 0.99, dot(reflect(-v, n), uTo));
        c += vec3(1.0, 1.0, 0.96) * 2.6 * glint;
        // clear in the middle, so the husk shows through
        float solid = clamp(0.10 + 0.55 * shade + 0.9 * pow(1.0 - facing, 2.2) + 0.55 * gather + glint, 0.0, 1.0);
        gl_FragColor = vec4(c, solid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const beadShape = (detail) => new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));

// Lay beads on the upper side of one or more grains.
// grains: list of world matrices. Returns an instanced mesh.
export function beadsOn(grains, perGrain, sizes, surface, rand, detail = 20) {
  const list = [];
  const e = 2e-3;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3();
  const n = new THREE.Vector3(), w = new THREE.Vector3(), wn = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), mat = new THREE.Matrix4();
  for (const grain of grains) {
    const placed = [];
    for (let i = 0, tries = 0; i < perGrain && tries < perGrain * 30; tries++) {
      const t = 0.06 + 0.88 * rand(), a = rand();
      const size = sizes[0] + (sizes[1] - sizes[0]) * Math.pow(rand(), 4.5);
      huskPoint(t, a, 0.004, p);
      huskPoint(t + e, a, 0.004, q); huskPoint(t - e, a, 0.004, r);
      n.subVectors(q, r);
      huskPoint(t, a + e, 0.004, q); huskPoint(t, a - e, 0.004, r);
      n.cross(q.sub(r)).normalize();
      wn.copy(n).transformDirection(grain);
      if (wn.y < -0.05) continue;
      w.copy(p).applyMatrix4(grain);
      if (placed.some((o) => o.p.distanceTo(w) < (o.s + size) * 0.93)) continue;
      placed.push({ p: w.clone(), s: size });
      turn.setFromUnitVectors(up, wn);
      mat.compose(w, turn, new THREE.Vector3(size, size * 0.66, size));
      list.push(mat.clone());
      i++;
    }
  }
  const g = beadShape(detail);
  const info = new Float32Array(list.length * 2);
  for (let i = 0; i < info.length; i++) info[i] = rand();
  g.setAttribute('aBead', new THREE.InstancedBufferAttribute(info, 2));
  const mesh = new THREE.InstancedMesh(g, surface, list.length);
  list.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.computeBoundingSphere();
  return mesh;
}

// The full close-up grain: husk, base scales, stalk stub and fine hairs.
// Both close-up grains share one shape, so it is only worked out once.
let bodyShape, scaleShape;
export function closeGrain(shared, dry, rand) {
  const group = new THREE.Group();
  const surface = huskSurface(shared, { close: true, dry });
  const body = new THREE.Mesh(bodyShape ??= huskGeometry(150, 260, 0.0115), surface);
  group.add(body);

  // two small scales that hug the base, and the broken stalk
  const scale = scaleShape ??= huskGeometry(24, 30, 0.004);
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(scale, surface);
    m.scale.set(0.27, 0.27, 0.2);
    m.position.set(-0.415, side * 0.022, 0.006 + side * 0.052);
    m.rotation.set(side * 0.5, side * -0.42, side * 0.1);
    group.add(m);
  }
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.012, 0.075, 14), surface);
  stub.rotation.z = Math.PI / 2 - 0.12;
  stub.position.set(-0.525, 0, 0.004);
  group.add(stub);

  // hairs along the nerves, thicker toward the point
  const count = 620;
  const hair = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.0011, 1, 4).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: 0xffe39a, roughness: 0.5 }), count);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3(), n = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), mat = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const t = 1 - 0.8 * Math.pow(rand(), 1.6) - 0.02;
    const a = NERVES[Math.floor(rand() * NERVES.length)] + (rand() - 0.5) * 0.035;
    huskPoint(t, a, 0.0075, p);
    huskPoint(t, a + 0.004, 0, q); huskPoint(t, a - 0.004, 0, r);
    const across = q.clone().sub(r);
    huskPoint(Math.min(t + 0.004, 0.999), a, 0, q); huskPoint(t - 0.004, a, 0, r);
    n.copy(q.sub(r)).cross(across).normalize();
    n.x += 0.9 + 0.5 * rand(); n.y += (rand() - 0.5) * 0.4; n.z += (rand() - 0.5) * 0.4;
    turn.setFromUnitVectors(up, n.normalize());
    mat.compose(p, turn, new THREE.Vector3(1, 0.014 + 0.026 * rand(), 1));
    hair.setMatrixAt(i, mat);
  }
  group.add(hair);
  return group;
}

export function seeded(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}