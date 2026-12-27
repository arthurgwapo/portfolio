// The page dries as you scroll.
// One number, "where we are in the story" (u), drives the view, the colour, the light and the grain.
import * as THREE from 'three';
import { guide } from './guide.js';
import {
  NOISE, DRYING, huskGeometry, huskSurface, closeGrain, beadsOn, beadSurface, skyLight, seeded,
} from './grain.js';

const root = document.documentElement;
const canvas = document.getElementById('world');
const motionButton = document.getElementById('motion');
const sunHandle = document.getElementById('sun');
const reading = document.getElementById('reading');
const foldButton = document.getElementById('fold');
const stops = [...document.querySelectorAll('.stop')];
const themeColour = document.querySelector('meta[name=theme-color]');

const GOLD = '#ffcd45'; // the same yellow as the page
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// the resting places, in order
const RAIN = 0, WET = 2, DRY = 3, MACHINE = 4, NOW = 5, ASK = 6;

const small = Math.min(window.innerWidth, window.innerHeight) < 600;

let renderer;
try {
  // edge smoothing halves the frame rate on laptops with built-in graphics
  renderer = new THREE.WebGLRenderer({ canvas, antialias: small, powerPreference: 'high-performance' });
} catch {
  renderer = null; // the page still reads in full, with a still picture
  root.classList.add('still');
}
if (renderer) {
  try { start(); } catch (e) {
    // without the picture, the plain page takes over
    console.warn('The 3D picture could not start.', e);
    plain();
  }
}
function plain() {
  root.classList.remove('live', 'guided', 'ready', 'lit');
  root.classList.add('still');
  motionButton.hidden = sunHandle.hidden = foldButton.parentElement.hidden = true;
  for (const el of document.querySelectorAll('.hold, .words, .reading')) el.style.opacity = '';
}

function start() {
  root.classList.add('live');
  motionButton.hidden = false;
  sunHandle.hidden = false;

  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 260);
  scene.fog = new THREE.FogExp2(0x000000, 0.05);
  scene.environment = skyLight(renderer);

  const shared = {
    uDry: { value: 0 }, uWash: { value: 0 }, uTime: { value: 0 }, uRain: { value: 1 },
    uGlow: { value: 0 }, uSun: { value: new THREE.Vector3(0, 0.1, -1) },
    uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() },
  };
  const rand = seeded(816);

  // ---------- light ----------
  const sunLight = new THREE.DirectionalLight(0xffe2a6, 0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.setScalar(small ? 1024 : 1536);
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.radius = 2;
  const breakLight = new THREE.DirectionalLight(0xdcebf0, 2.2); // the break in the rain cloud
  breakLight.position.set(3, 2.3, -9);
  const around = new THREE.HemisphereLight(0xffffff, 0x000000, 0.5);
  scene.add(sunLight, sunLight.target, breakLight, around);

  // ---------- shape of the ground ----------
  // flat road first, then low hills made of grain
  const ground = (x, z) => {
    const k = smooth(-34, -56, z);
    if (k === 0) return 0;
    return k * (1.5
      + 1.25 * Math.sin(x * 0.085 + z * 0.06 + 2.2)
      + 1.05 * Math.sin(z * 0.17 - x * 0.05 + 0.4)
      + 0.35 * Math.sin(x * 0.24 + 1.0) * Math.sin(z * 0.21));
  };

  // the last grain rests on the top of a rise, so the sky is behind it
  const restAt = new THREE.Vector3(1.6, 0, -84);
  for (let z = -72; z > -96; z -= 0.5) if (ground(1.6, z) > ground(1.6, restAt.z)) restAt.z = z;

  // ---------- road ----------
  scene.add(makeRoad(shared));

  // ---------- the many grains ----------
  const fields = makeFields({ scene, shared, rand, ground, small, restAt });
  const hills = makeHills({ scene, shared, rand, ground, renderer });

  // ---------- two grains seen from very near ----------
  const wetGrain = closeGrain(shared, shared.uDry, rand);
  wetGrain.position.set(0, 0.155, 0);
  wetGrain.rotation.set(0.12, 0.42, 0.045);
  scene.add(wetGrain);
  wetGrain.updateMatrixWorld(true);
  const beadSkin = beadSurface(shared);
  const beads = beadsOn([wetGrain.matrixWorld], small ? 190 : 260, [0.005, 0.040], beadSkin, rand, small ? 14 : 18);
  scene.add(beads);

  const dryGrain = closeGrain(shared, { value: 1 }, rand);
  restAt.y = ground(restAt.x, restAt.z) + 0.68;
  dryGrain.position.copy(restAt);
  dryGrain.rotation.set(0.5, 0.25, 0.92);
  dryGrain.traverse((o) => { o.castShadow = !!o.isMesh && !o.isInstancedMesh; });
  scene.add(dryGrain);

  const contact = makeContactShade();
  contact.position.set(0, 0.022, 0);
  contact.rotation.z = 0.42;
  scene.add(contact);

  // ---------- sky and rain ----------
  scene.add(makeSky(shared));
  const rain = makeRain(shared, small ? 380 : 800);
  scene.add(rain);

  // ---------- camera path ----------
  // one pose for each resting place in the grain, and a smooth line between them
  const gy = ground;
  const P = (pos, look, fov, fog) => [...pos, ...look, fov, Math.log(fog)];
  const wide = [
    P([-0.42, 0.62, 1.62], [-0.16, 0.0, 0], 30, 0.13),
    P([-4.6, 25.6, 8.4], [-4.6, 0, -9.1], 36, 0.004),
    P([-1, gy(-1, -57) + 2.9, -57], [-1, gy(-1, -57) + 5.7, -75], 36, 0.016),
    P([-1, gy(-1, -57) + 2.9, -58], [-1, gy(-1, -57) + 5.7, -76], 36, 0.013),
    P([0, gy(0, -60) + 4.5, -65.4], [0, gy(0, -60) + 7.4, -84.4], 38, 0.012),
    P([restAt.x - 0.75, restAt.y - 0.12, restAt.z + 2.2], [restAt.x - 0.42, restAt.y + 0.2, restAt.z], 30, 0.03),
  ];
  const upright = [
    P([-0.3, 1.5, 2.35], [0, -0.22, 0], 32, 0.10),
    P([13, 21.3, -10.6], [-4.7, 0, -10.6], 42, 0.004),
    P([-1, gy(-1, -57) + 3.0, -57], [-1, gy(-1, -57) + 5.3, -75], 46, 0.016),
    P([-1, gy(-1, -57) + 3.0, -58], [-1, gy(-1, -57) + 5.3, -76], 46, 0.013),
    P([0, gy(0, -60) + 4.6, -65], [0, gy(0, -60) + 9.6, -84], 46, 0.012),
    P([restAt.x - 0.4, restAt.y - 0.1, restAt.z + 3.1], [restAt.x + 0.02, restAt.y + 0.42, restAt.z], 32, 0.03),
  ];
  let path, lift = 0, viewH = 1, viewW = 1, isUpright = false;

  // The sun climbs along a line on the glass, which is fixed to the world
  // as seen from the wet grain, so it stays put when the view moves on.
  const sunFrom = new THREE.Vector3(), sunTo = new THREE.Vector3();
  const eye = new THREE.PerspectiveCamera();
  function placeSun() {
    const k = path(WET);
    eye.position.set(k[0], k[1], k[2]);
    eye.fov = k[6]; eye.aspect = viewW / viewH;
    eye.lookAt(k[3], k[4], k[5]);
    eye.updateProjectionMatrix(); eye.updateMatrixWorld();
    const a = isUpright ? [0.34, -0.165 - 0.13 * lift] : [0.36, -0.34];
    const b = isUpright ? [0.64, 0.02 - 0.05 * lift] : [0.62, 0.42];
    sunFrom.set(a[0], a[1], 0.5).unproject(eye).sub(eye.position).normalize();
    sunTo.set(b[0], b[1], 0.5).unproject(eye).sub(eye.position).normalize();
  }

  // ---------- size ----------
  // Short windows let the page flow. All others move from one resting place to the next.
  const short = window.matchMedia('(max-height: 540px)');
  const isGuided = () => !short.matches && root.classList.contains('live');
  const layout = () => root.classList.toggle('guided', isGuided());

  // Computers draw a fixed number of pixels, chosen once. Changing the size while
  // scrolling made built-in graphics much slower, so only phones step down.
  let quality = small ? Math.min(window.devicePixelRatio || 1, 2)
    : Math.min(1, Math.sqrt(840000 / (root.clientWidth * canvas.clientHeight)));
  function resize(force) {
    layout();
    const w = root.clientWidth, h = canvas.clientHeight;
    if (!force && w === viewW && h === viewH) return;
    viewW = w; viewH = h;
    isUpright = w / h < 1 || (w <= 860 && h > 540);
    renderer.setPixelRatio(quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // on a short phone the view looks a little higher, so the words stay clear of the sun
    lift = clamp((860 - h) / 120, 0, 1.3) * 0.75;
    path = steadyCurve([RAIN, 1, WET, DRY, NOW, ASK], isUpright ? upright.map((k, i) => (i === WET || i === DRY ? k.map((v, c) => (c === 4 ? v + lift : v)) : k)) : wide);
    placeSun(); frameMachine(); edges.reset();
    sunHandle.style.setProperty('--d', `${Math.round(Math.max(92, 0.036 / Math.tan(eye.fov * Math.PI / 360) * h + 16))}px`);
    drawn = -1; wake();
  }

  // ---------- motion ----------
  // Motion starts on for everyone, and one button stops it. If the device asks
  // for less motion, the rain is lighter.
  let moving = true;
  const calmer = window.matchMedia('(prefers-reduced-motion: reduce)');
  const label = () => { motionButton.innerHTML = `${moving ? 'Pause' : 'Play'}<span> motion</span>`; motionButton.setAttribute('aria-label', moving ? 'Pause motion' : 'Play motion'); };
  motionButton.addEventListener('click', () => { moving = !moving; label(); drawn = -1; wake(); });
  label();

  // ---------- colour of the world ----------
  // slate, then leaf green, then ripe gold: the way a field ripens
  const hue = (list) => list.map(([c, k]) => new THREE.Color(c).multiplyScalar(k));
  const LOW = hue([['#4b5a5f', 1], ['#76904a', 1], ['#ffd552', 1.25]]);
  const HIGH = hue([['#1c252a', 1], ['#527a35', 1], ['#ffc730', 1.25]]);
  const pick = (list, d, out) => (d < 0.5 ? out.lerpColors(list[0], list[1], d * 2) : out.lerpColors(list[1], list[2], d * 2 - 1));
  const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  // ---------- one moment of the story ----------
  const sunDir = new THREE.Vector3(), lastSun = new THREE.Vector3(), lastFocus = new THREE.Vector3(1e6, 0, 0);
  const look = new THREE.Vector3(), focus = new THREE.Vector3(), tmp = new THREE.Vector3();
  const lastPlace = new THREE.Vector3(restAt.x, restAt.y, restAt.z), midPlace = new THREE.Vector3(-0.5, 1.5, -80);

  function update(u) {
    const v = path(u);
    camera.position.set(v[0], v[1], v[2]);
    look.set(v[3], v[4], v[5]);
    camera.fov = v[6];
    camera.lookAt(look);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    scene.fog.density = Math.exp(v[7]);

    const dry = clamp(u - WET);
    shared.uDry.value = dry;
    shared.uWash.value = 0.5 * smooth(0.35, 1, u) + 0.5 * smooth(1, 1.7, u);
    shared.uRain.value = (calmer.matches ? 0.6 : 1) * (1 - smooth(1.2, 1.9, u));
    const w = smooth(0.02, 0.95, dry);

    pick(LOW, w, shared.uLow.value); pick(HIGH, w, shared.uHigh.value);
    // an even sky while the letters change from white to dark
    shared.uLow.value.lerp(shared.uHigh.value, 0.9 * smooth(0.3, 0.52, w) * smooth(0.82, 0.62, w));
    scene.fog.color.copy(shared.uLow.value);

    sunDir.copy(sunFrom).lerp(sunTo, dry).normalize();
    shared.uSun.value.copy(sunDir);
    // on the ground the sun is drawn a little higher, so grains cast clear shadows
    const reach = smooth(0.0, 0.35, dry);
    sunLight.intensity = 7 * reach;
    sunLight.color.setRGB(1, mix(0.62, 0.9, dry), mix(0.30, 0.66, dry));
    shared.uGlow.value = 0.26 * w;
    breakLight.intensity = 2.3 * (1 - w);
    scene.environmentIntensity = mix(0.95, 0.42, w);
    around.intensity = mix(0.15, 1.7, w);
    around.color.setRGB(mix(0.7, 1, w), mix(0.8, 0.88, w), mix(0.85, 0.56, w));
    around.groundColor.setRGB(0.62 * w, 0.40 * w, 0.10 * w);

    // shadows are only redrawn when the sun or the place has changed
    const nearLast = u > 5.5;
    focus.copy(nearLast ? lastPlace : midPlace);
    const reachBox = nearLast ? 9 : 30;
    if (shown === scene && reach > 0 && (lastSun.angleTo(sunDir) > (moving && dry < 1 ? 0.018 : 0.001) || lastFocus.distanceTo(focus) > 0.5)) {
      lastSun.copy(sunDir); lastFocus.copy(focus);
      const dir = tmp.set(sunDir.x * 1.6 + 0.35, 0.2 + sunDir.y * 1.2, sunDir.z * 0.42).normalize();
      sunLight.target.position.copy(focus);
      sunLight.position.copy(focus).addScaledVector(dir, 60);
      const c = sunLight.shadow.camera;
      c.left = -reachBox; c.right = reachBox; c.top = reachBox; c.bottom = -reachBox; c.near = 10; c.far = 110;
      c.updateProjectionMatrix();
      sunLight.target.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
    }

    wetGrain.visible = beads.visible = contact.visible = camera.position.length() < 34;
    dryGrain.visible = camera.position.distanceTo(restAt) < 30;
    fields.road.visible = u < WET;
    // skip grain that is hidden by rain haze or outside the view
    const sees = 2.3 / scene.fog.density;
    for (const t of fields.road.children) {
      const b = t.boundingSphere;
      t.visible = camera.position.distanceTo(b.center) - b.radius < sees;
      t.frustumCulled = shared.uWash.value === 0;
    }
    fields.hills.visible = hills.visible = u > 1.03;
    rain.visible = moving && shared.uRain.value > 0.01;
    rain.position.copy(camera.position);
    rain.material.uniforms.uBox.value = clamp(camera.position.y * 1.5, 5, 34);
  }

  // ---------- the machine ----------
  // It has its own small scene, drawn in place of the grain. Between the two, the picture is plain gold.
  const FADE = [0.2, 0.4, 0.5, 0.45, 0.57, 0.7]; // on the way in: from, all gold, clear. On the way out: the same
  const veil = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  veil.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = vec4(position, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0);');
  };
  const veils = [];
  function addVeil(to) {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), veil);
    v.frustumCulled = false; v.renderOrder = 99; to.add(v); veils.push(v);
  }
  addVeil(scene);
  let stage = null, shown = scene, eyes = camera, since = 1; // since: runs from 0 to 1 if the machine is ready late and has to fade in
  function choose(u, dt) {
    let gold = 0; shown = scene; eyes = camera;
    if (stage && u > DRY && u < NOW) {
      const [a, b, c, d, e, f] = FADE, k = u - DRY, n = u - MACHINE, inside = k >= b && n < e;
      gold = k < 1 ? smooth(a, b, k) * (1 - smooth(b, c, k)) : smooth(d, e, n) * (1 - smooth(e, f, n));
      if (inside && since < 1) { since = Math.min(1, since + dt / 0.8); gold = Math.max(gold, 1 - Math.abs(2 * since - 1)); }
      if (inside && since >= 0.5) { shown = stage.scene; eyes = stage.camera; }
    } else since = 1;
    if (stage && shown === scene) stage.leave();
    veil.opacity = gold;
    for (const v of veils) v.visible = gold > 0;
  }
  // the machine takes the room its words leave free
  const place = stops[MACHINE];
  function frameMachine() {
    if (!stage) return;
    const s = place.querySelector('.say').getBoundingClientRect();
    stage.fit(viewW, viewH, !root.classList.contains('guided') ? { left: viewW > viewH ? viewW * 0.46 : 0, right: viewW - 16, top: 70, bottom: viewW > viewH ? viewH - 16 : viewH * 0.54 }
      : isUpright ? { left: -10, right: viewW - 22, top: 66, bottom: s.top - 8 }
        : { left: s.right + 20, right: viewW - 28, top: 78, bottom: window.innerHeight - 118 });
  }
  async function bringMachine() {
    const { makeStage } = await import('./stage.js');
    const made = await makeStage({ renderer, environment: scene.environment, small, at: MACHINE });
    addVeil(made.scene);
    made.fit(viewW, viewH, { left: 0, right: viewW, top: 0, bottom: viewH });
    try { await renderer.compileAsync(made.scene, made.camera); } catch { /* drawing will prepare it instead */ }
    // draw it a few parts at a time, each time covered by the picture the visitor is looking at
    for (let n = 6, all = false; !all; n += 6) {
      do await wait(); while (g.on || drag);
      all = made.reveal(n);
      for (const v of veils) v.visible = true;
      if (all) renderer.render(scene, camera);
      renderer.render(made.scene, made.camera);
      drawn = stamp = -1; draw(g.u);
    }
    stage = made; since = g.u > DRY && g.u < NOW ? 0 : 1;
    stage.onAim((folded) => { foldButton.textContent = folded ? 'Open it' : 'Fold it'; });
    foldButton.addEventListener('click', () => { stage.toggle(); drawn = -1; wake(); });
    foldButton.parentElement.hidden = false; place.classList.add('turns');
    frameMachine(); drawn = stamp = -1; wake();
  }
  document.fonts?.ready.then(() => { frameMachine(); drawn = -1; });

  // a sideways drag turns it, and an upright swipe still moves the page
  let hand = null;
  place.addEventListener('pointerdown', (e) => {
    if (e.button || shown === scene || e.target.closest('.say')) return;
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, turns: e.pointerType === 'mouse' };
    if (hand.turns) e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== hand?.id) return;
    const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
    if (!hand.turns) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { hand = null; return; }
      hand.turns = true;
    }
    stage.turn(dx * Math.PI / Math.max(360, viewW * 0.6)); hand.x = e.clientX;
    drawn = -1; wake();
  });
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { hand = null; });

  // ---------- words ----------
  // A part's words are whole at its resting place. The old ones are gone before the new ones come in.
  const seen = (d) => 1 - smooth(0.17, 0.42, d);
  const words = stops.map((el, i) => ({ el: el.querySelector(i === WET ? '.words' : '.hold'), hold: el.querySelector('.hold'), i }));
  let shownPercent = -1, litNow = null;
  const fade = (el, o) => { const s = o.toFixed(3); if (el.dataset.o !== s) { el.dataset.o = s; el.style.opacity = s; } };
  function write(u) {
    const on = root.classList.contains('guided');
    for (const { el, hold, i } of words) {
      const o = on ? seen(Math.abs(u - i)) : 1;
      fade(el, o);
      hold.classList.toggle('here', !on || o > 0.5);
    }
    // the big number stays while the grain dries
    const n = on ? seen(Math.max(WET - u, u - DRY, 0)) : 1;
    fade(reading, n);
    const dry = clamp(u - WET), shown = Math.round(24 - 10 * dry);
    if (shown !== shownPercent) {
      shownPercent = shown;
      sunHandle.classList.toggle('done', shown <= 15);
      reading.textContent = `${shown}%`;
      sunHandle.setAttribute('aria-valuenow', Math.round(dry * 100));
      sunHandle.setAttribute('aria-valuetext', `Moisture ${shown} percent`);
    }
    // white or dark letters, whichever reads better on the sky right now
    const lit = lum(shared.uHigh.value) > 0.178;
    if (lit !== litNow) {
      litNow = lit; root.classList.toggle('lit', lit);
      themeColour.content = lit ? '#ffcd45' : '#1b2327';
    }
    // the sun you can hold
    const o = seen(Math.max(WET - u, u - DRY, 0));
    sunHandle.style.visibility = o > 0.02 ? 'visible' : 'hidden';
    sunHandle.style.opacity = o.toFixed(2);
    const p = glassPoint(sunDir);
    sunHandle.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
  }

  // ---------- the visitor moves the sun ----------
  // The sun and the scroll are one thing: dragging the sun scrolls the page.
  const glassPoint = (dir) => {
    tmp.copy(camera.position).addScaledVector(dir, 100).project(camera);
    return [(tmp.x * 0.5 + 0.5) * viewW, (0.5 - tmp.y * 0.5) * viewH];
  };
  let drag = null, held = false; // held: the sun waits where the keys put it, until the visitor does something else
  const sunNow = () => clamp(g.u - WET);
  function setSun(t) {
    const r = rests();
    window.scrollTo({ top: mix(r[WET], r[DRY], clamp(t)), behavior: 'instant' });
  }
  // let go: the grain goes on to the nearer end, 24% or 14%
  function letGo() {
    if (!drag && !held) return;
    drag = null; held = false; g.hold = false;
    if (isGuided()) g.to(WET + Math.round(sunNow()));
  }
  const take = () => { if (g.on) g.jump(window.scrollY); g.hold = true; };
  sunHandle.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    sunHandle.setPointerCapture(e.pointerId);
    take(); drag = { x: e.clientX, y: e.clientY, t: sunNow() };
    e.preventDefault(); sunHandle.focus({ preventScroll: true });
  });
  sunHandle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const a = glassPoint(sunFrom), b = glassPoint(sunTo);
    const dx = b[0] - a[0], dy = b[1] - a[1];
    setSun(drag.t + ((e.clientX - drag.x) * dx + (e.clientY - drag.y) * dy) / (dx * dx + dy * dy));
  });
  for (const t of ['pointerup', 'pointercancel', 'blur']) sunHandle.addEventListener(t, letGo);
  sunHandle.addEventListener('keydown', (e) => {
    const t = sunNow();
    const to = { ArrowUp: t + 0.1, ArrowRight: t + 0.1, ArrowDown: t - 0.1, ArrowLeft: t - 0.1, PageUp: t + 0.3, PageDown: t - 0.3, Home: 0, End: 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); take(); held = true; setSun(to);
  });
  window.addEventListener('wheel', () => { if (held && !drag) { held = false; g.hold = false; } }, { passive: true, capture: true });
  window.addEventListener('touchstart', (e) => { if (held && e.target !== sunHandle) letGo(); }, { passive: true, capture: true });

  // ---------- smooth edges, for free ----------
  // Computers draw without edge smoothing while anything moves. Once the picture is still,
  // a few more drawings, each shifted by less than a pixel, are averaged into one clean picture.
  // Phones already draw smooth edges, and only need this once they had to step down.
  const edges = makeEdges(renderer, () => [shown, eyes], () => !small || quality < 1.4);

  // ---------- draw ----------
  let raf = 0, last = 0, drawn = -1, stamp = -1, ready = false, slow = 0, count = 0, heavy = 0;
  const raining = () => moving && shared.uRain.value > 0.01;
  const folding = () => since < 1 || (shown !== scene && stage.busy());
  const settle = (u) => (Math.abs(u - Math.round(u)) < 0.002 ? Math.round(u) : u);

  function draw(u) {
    u = settle(u);
    const now = document.timeline.currentTime ?? performance.now();
    if (now === stamp && u === drawn) return; // this frame is already drawn
    const same = u === drawn && !raining() && !folding();
    if (!same) {
      const step = Math.min((now - last) / 1000 || 0.016, 0.05);
      choose(u, step);
      if (shown !== scene) stage.pose(u, step, moving, calmer.matches);
      update(u); write(u);
      if (moving) shared.uTime.value += Math.min((now - last) / 1000 || 0.016, 0.1) * (calmer.matches ? 0.55 : 1);
    }
    const dt = (now - last) / 1000; last = now; stamp = now; drawn = u;
    if (!ready) { drawn = -1; return; }
    if (same) return edges.step();
    edges.reset();
    // if a phone is struggling, draw fewer pixels rather than drop frames
    if (moving && small && dt < 0.25) {
      slow += dt; count++;
      if (count === 24) {
        const avg = slow / count;
        heavy = avg > 0.024 ? heavy + 1 : 0; // one slow moment is not enough
        if (heavy >= 2 && quality > 0.7) { heavy = 0; quality = Math.max(0.7, quality * 0.8); resize(true); drawn = u; }
        slow = 0; count = 0;
      }
    }
    renderer.render(shown, eyes);
    return true;
  }
  // The guide draws while the page moves. This loop draws the rest: falling rain, and clean edges once still.
  function loop() {
    raf = 0;
    if (document.hidden || !ready || !root.classList.contains('live')) return;
    const more = g.on ? false : draw(g.u);
    if (raining() || folding() || more) raf = requestAnimationFrame(loop);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(loop); }

  // ---------- resting places ----------
  const now = stops[NOW], rests = () => stops.map((s, i) => (i === ASK && root.classList.contains('guided') ? now.offsetTop + now.offsetHeight : s.offsetTop));
  let bar = null;
  window.addEventListener('resize', () => resize()); // before the guide measures
  let g = { u: 0, on: false };
  resize(true);
  g = guide({
    rests,
    legs: [2, 2.3, 3.2, 3.4, 3.2, 2.2],
    names: ['The rain', 'The road', 'Wet grain', 'Dry grain', 'The machine', 'So far', 'Contact'],
    enabled: isGuided, quick: () => !moving,
    frame: (y, u) => {
      const past = y > rests()[ASK] + 40;
      if (past !== bar) { bar = past; root.classList.toggle('past', past); }
      draw(u); wake();
    },
  });

  // links to a part go through the guide
  const places = { '#top': RAIN, '#contact': ASK };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'), k = a && places[a.getAttribute('href')];
    if (k === undefined || k === null || !isGuided()) return;
    e.preventDefault(); g.to(k); history.replaceState(null, '', a.getAttribute('href'));
  });
  if (isGuided() && places[location.hash]) window.addEventListener('load', () => setTimeout(() => g.jump(rests()[places[location.hash]])));
  // someone moving with the Tab key is taken to the part that holds the link
  document.addEventListener('focusin', (e) => {
    const i = stops.indexOf(e.target.closest('.stop'));
    if (i < 0 || !isGuided() || e.target === sunHandle || e.target.id === 'story') return;
    if (Math.abs(g.u - i) > 0.4 && e.target.matches(':focus-visible')) g.to(i);
  });
  sunHandle.addEventListener('focus', () => { if (isGuided() && !drag && (g.u < WET - 0.4 || g.u > DRY + 0.4)) g.to(WET); });

  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  canvas.addEventListener('webglcontextlost', () => { plain(); g.measure(); });

  // ---------- get everything ready ----------
  // Prepare and draw every place once before the picture is shown, so nothing stutters when it first appears.
  const everything = [];
  scene.traverse((o) => { if (o.isMesh) everything.push([o, o.frustumCulled]); });
  const gl = renderer.getContext(), one = new Uint8Array(4);
  const wait = () => new Promise((r) => { if (document.hidden) setTimeout(r, 30); else requestAnimationFrame(() => r()); });
  (async () => {
    update(0);
    fields.road.visible = fields.hills.visible = hills.visible = dryGrain.visible = rain.visible = true;
    for (const t of fields.road.children) t.visible = true;
    try { await renderer.compileAsync(scene, camera); } catch { /* drawing will prepare them instead */ }
    for (const u of [0, 1, 2, 2.4, 3, 4.7, 5, 5.6, 6]) {
      update(u);
      if (u === 0) { // send every shape to the graphics chip
        for (const [o] of everything) { o.frustumCulled = false; o.visible = true; }
        fields.road.visible = fields.hills.visible = dryGrain.visible = true;
        renderer.shadowMap.needsUpdate = true;
      }
      renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); // wait until it is really drawn
      if (u === 0) for (const [o, c] of everything) o.frustumCulled = c;
      await wait();
    }
    edges.warm();
    lastFocus.set(1e6, 0, 0);
    ready = true; drawn = stamp = -1; draw(g.u);
    root.classList.add('ready'); wake();
    // without the machine, its words still read well over the grain
    bringMachine().catch((e) => console.warn('The 3D machine could not be shown.', e));
  })();
}

// Average a few slightly shifted drawings of a still picture.
function makeEdges(renderer, current, needed) {
  const SHIFTS = [[0.06, -0.19], [-0.19, 0.31], [0.31, 0.44], [-0.44, -0.06], [0.44, 0.06], [-0.31, -0.44], [0.19, -0.31], [-0.06, 0.19]];
  const size = new THREE.Vector2(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(), flat = new THREE.Camera();
  quad.frustumCulled = false; stage.add(quad);
  const paste = (extra) => new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uPicture: { value: null }, uPart: { value: 1 } }, ...extra,
    vertexShader: 'varying vec2 vAt; void main(){ vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D uPicture; uniform float uPart; varying vec2 vAt; void main(){ gl_FragColor = vec4(texture2D(uPicture, vAt).rgb, uPart); }',
  });
  const blend = paste({ transparent: true }), show = paste({});
  let taken = null, sum = null, n = 0;
  function step() {
    if (n >= SHIFTS.length || !needed()) return false;
    renderer.getDrawingBufferSize(size);
    if (!sum || sum.width !== size.x || sum.height !== size.y) {
      sum?.dispose(); taken?.dispose();
      sum = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
      taken = new THREE.FramebufferTexture(size.x, size.y);
    }
    const [scene, camera] = current();
    camera.setViewOffset(size.x, size.y, SHIFTS[n][0], SHIFTS[n][1], size.x, size.y);
    renderer.render(scene, camera);
    camera.clearViewOffset();
    renderer.copyFramebufferToTexture(taken);
    quad.material = blend; blend.uniforms.uPicture.value = taken; blend.uniforms.uPart.value = 1 / (n + 1);
    const auto = renderer.autoClear; renderer.autoClear = false;
    renderer.setRenderTarget(sum); renderer.render(stage, flat); renderer.setRenderTarget(null);
    quad.material = show; show.uniforms.uPicture.value = sum.texture;
    renderer.render(stage, flat);
    renderer.autoClear = auto;
    return ++n < SHIFTS.length;
  }
  return { reset() { n = 0; }, step, warm() { n = 0; step(); n = 0; } };
}

// ---------- helpers ----------

// Smooth curve through poses that never overshoots (monotone cubic).
function steadyCurve(ts, ks) {
  const n = ts.length, m = ks[0].length;
  const slope = ks.map(() => new Array(m).fill(0));
  for (let c = 0; c < m; c++) {
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((ks[i + 1][c] - ks[i][c]) / (ts[i + 1] - ts[i]));
    for (let i = 1; i < n - 1; i++) {
      const a = d[i - 1], b = d[i];
      slope[i][c] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }
    slope[0][c] = d[0]; slope[n - 1][c] = 0;
  }
  const out = new Array(m);
  return (t) => {
    let i = 0;
    while (i < n - 2 && t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], x = clamp((t - ts[i]) / h);
    const x2 = x * x, x3 = x2 * x;
    for (let c = 0; c < m; c++) {
      out[c] = (2 * x3 - 3 * x2 + 1) * ks[i][c] + (x3 - 2 * x2 + x) * h * slope[i][c]
        + (3 * x2 - 2 * x3) * ks[i + 1][c] + (x3 - x2) * h * slope[i + 1][c];
    }
    return out;
  };
}

// Stones in tar: a repeating picture of slope (r, g), height (b) and tone (a).
function stoneTexture() {
  const S = 512, N = 17, px = new Float32Array(S * S), tone = new Float32Array(S * S);
  const r = seeded(5), cells = [];
  for (let i = 0; i < N * N; i++) cells.push([r(), r(), 0.45 + 0.55 * r(), r()]);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i / S) * N, v = (j / S) * N, cu = Math.floor(u), cv = Math.floor(v);
    let a = 9, b = 9, id = 0;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const k = ((cv + y + N) % N) * N + ((cu + x + N) % N), c = cells[k];
      const dx = cu + x + c[0] - u, dy = cv + y + c[1] - v, d = Math.hypot(dx, dy);
      if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d;
    }
    const e = clamp((b - a) * 2.6);
    const grit = Math.sin(i * 0.9 + 3 * Math.sin(j * 0.31)) * Math.sin(j * 1.1 + 2 * Math.sin(i * 0.23));
    const dome = clamp(1.25 - a * 1.7);
    px[j * S + i] = Math.sqrt(Math.min(e, 1) * dome) * cells[id][2];
    tone[j * S + i] = 0.35 + 0.5 * cells[id][3] * e + 0.05 * grit;
  }
  const data = new Uint8Array(S * S * 4);
  const at = (i, j) => px[((j + S) % S) * S + ((i + S) % S)];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const o = (j * S + i) * 4;
    data[o] = clamp(0.5 - (at(i + 1, j) - at(i - 1, j)) * 1.1) * 255;
    data[o + 1] = clamp(0.5 - (at(i, j + 1) - at(i, j - 1)) * 1.1) * 255;
    data[o + 2] = clamp(at(i, j)) * 255;
    data[o + 3] = clamp(tone[j * S + i]) * 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

function makeRoad(shared) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const stones = stoneTexture();
  m.onBeforeCompile = (s) => {
    s.uniforms.uStones = { value: stones };
    s.uniforms.uTime = shared.uTime; s.uniforms.uRain = shared.uRain;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${NOISE}
        uniform sampler2D uStones; uniform float uTime, uRain; varying vec2 vRoad;
        // rings where raindrops land on standing water
        vec2 rings(vec2 p, float size, float seed){
          // one drop per cell; each ring fades before it reaches the edge
          p = mat2(0.83, 0.56, -0.56, 0.83) * p / size;
          vec2 k = floor(p);
          float h = hash2(k + seed);
          float age = uTime * 0.7 + h * 7.0; float turn = floor(age); age -= turn;
          vec2 d = p - k - 0.38 - 0.24 * vec2(h, fract(h * 57.0 + turn * 0.37));
          float l = length(d);
          float x = (l - age * 0.42) * 44.0;
          float fade = (1.0 - age) * (1.0 - age) * smoothstep(0.38, 0.26, l);
          return mat2(0.83, -0.56, 0.56, 0.83) * d / (l + 1e-3) * sin(x) * exp(-x * x * 0.10) * fade;
        }`)
      .replace('#include <color_fragment>', `
        vec4 st = texture2D(uStones, vRoad * 0.19);
        vec4 st2 = texture2D(uStones, vRoad * 0.031 + 0.37);
        float level = noise2(vRoad * 0.16 + 3.0) * 0.62 + noise2(vRoad * 0.51) * 0.28 - 0.02;
        level += 0.42 * exp(-dot(vRoad, vRoad) / 26.0);
        float pool = smoothstep(-0.10, 0.14, level + 0.10 - st.b * 0.66);
        vec3 tar = mix(vec3(0.010, 0.012, 0.013), vec3(0.075, 0.082, 0.084), st.a * st.a) * (0.7 + 0.6 * st2.a);
        // worn white edge line
        float across = vRoad.x + 4.7 + 0.12 * noise2(vRoad * 0.9);
        float paint = smoothstep(1.35, 1.22, abs(across));
        paint *= smoothstep(0.10, 0.34, st.b + 0.45 * noise2(vRoad * 0.7 + 9.0) - 0.05);
        tar = mix(tar, vec3(0.27, 0.285, 0.275), paint * 0.9);
        diffuseColor.rgb = tar * mix(1.0, 0.62, pool);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.42, 0.045, pool);')
      .replace('#include <normal_fragment_maps>', `
        vec2 sl = (st.rg - 0.5) * 2.1 * (1.0 - pool);
        float seen = 1.0 - smoothstep(0.02, 0.09, fwidth(vRoad.x));
        if (seen > 0.0) sl += (rings(vRoad, 1.5, 1.0) + rings(vRoad + 5.3, 2.7, 8.0)) * 0.11 * uRain * pool * seen;
        float seenWide = smoothstep(0.012, 0.05, fwidth(vRoad.x));
        sl += rings(vRoad, 6.0, 3.0) * 0.07 * uRain * pool * seenWide;
        normal = normalize((viewMatrix * vec4(normalize(vec3(sl.x, 1.0, sl.y)), 0.0)).xyz);`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 82), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0, -1); // ends under the first loose grain
  return mesh;
}

function makeContactShade() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; void main(){ vec2 q = vP / vec2(0.60, 0.25); float d = length(q); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.9 * exp(-d * d * 1.6) * smoothstep(1.9, 1.2, d)); }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.order = 'YXZ';
  return mesh;
}

// ---------- thousands of grains ----------
function makeFields({ scene, shared, rand, ground, small, restAt }) {
  const shapes = [huskGeometry(11, 16), huskGeometry(7, 9), huskGeometry(4, 6)];
  const fine = huskSurface(shared, { fine: true });
  const plain = huskSurface(shared), drift = huskSurface(shared, { drift: true });
  const q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();

  const toMeshes = (list, tier, surface, shadows, group) => {
    if (!list.length) return;
    const g = shapes[tier].clone();
    const info = new Float32Array(list.length * 3);
    list.forEach((o, i) => info.set(o.info, i * 3));
    g.setAttribute('aGrain', new THREE.InstancedBufferAttribute(info, 3));
    const mesh = new THREE.InstancedMesh(g, surface, list.length);
    list.forEach((o, i) => mesh.setMatrixAt(i, o.m));
    mesh.computeBoundingSphere();
    mesh.castShadow = shadows && tier < 2;
    mesh.receiveShadow = shadows;
    group.add(mesh);
  };
  const lay = (x, y, z, flat) => {
    e.set((rand() - 0.5) * 1.6 * flat, rand() * Math.PI * 2, (rand() - 0.5) * 0.75 * flat, 'YXZ');
    s.setScalar(0.88 + 0.26 * rand());
    return new THREE.Matrix4().compose(p.set(x, y, z), q.setFromEuler(e), s);
  };

  // The layer on the road. Its edge is loose, like grain spread by hand.
  const road = new THREE.Group();
  const layer = [];
  const inlet = (z) => 0.9 * Math.sin(z * 0.31) + 0.7 * Math.sin(z * 0.83 + 1);
  const amount = small ? 4300 : 5600;
  for (let tries = 0; layer.length < amount && tries < amount * 6; tries++) {
    const x = -3 + 25 * rand(), z = -31 + 46 * rand();
    const depth = x - 1.6 - inlet(z);
    const chance = depth < 0 ? 0.10 * Math.exp(depth * 0.55) : clamp(0.45 + depth * 0.5);
    if (rand() > chance) continue;
    if (Math.hypot(x, z) < 1.25 || (z < 0 && z > -5.5 && x < 4.2)) continue;
    const low = depth > 1 && rand() < 0.5;
    layer.push({ x, z, m: lay(x, low ? 0.12 : depth > 1 ? 0.27 + 0.1 * rand() : 0.135, z, low || depth < 1 ? 0.35 : 1), info: [rand(), low ? 0.42 : 1, 0] });
  }
  // Exactly 16.47% of these grains are lost, in branching runs of water.
  const runs = (x, z) => {
    const a = Math.abs(z + 9 + 3.2 * Math.sin(x * 0.22 + 0.6) + 0.35 * x);
    const b = Math.abs(z + 20.5 + 2.2 * Math.sin(x * 0.3 + 2.0) - 0.28 * x);
    const c = Math.abs(z - 1.5 + 1.8 * Math.sin(x * 0.27 + 4.0) + 0.1 * x);
    return Math.min(a, b * 1.15, c * 1.25) + x * 0.055;
  };
  const lost = Math.round(layer.length * 0.1647);
  layer.map((o) => ({ o, r: runs(o.x, o.z) + 0.5 * rand() }))
    .sort((a, b) => a.r - b.r).slice(0, lost)
    .forEach(({ o }) => { o.info[2] = clamp(0.04 + o.x / 24 * 0.75 + 0.2 * rand(), 0.02, 1); });
  const nearStart = (o) => Math.hypot(o.x, o.z) < 6;
  toMeshes(layer.filter(nearStart), 0, drift, false, road);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
    toMeshes(layer.filter((o) => !nearStart(o) && clamp(Math.floor((o.z + 31) / 7.7), 0, 5) === i && +(o.x > 10) === j), 1, drift, false, road);
  }
  scene.add(road);

  // The hills. Grains are placed near the viewer; beyond that a picture of grain takes over.
  const hills = new THREE.Group();
  const eye = [[-1, -57], [-1.5, -62], [0, -66]];
  const last = [restAt.x, restAt.z];
  const bins = new Map();
  const want = small ? 4600 : 7200;
  const near = [];
  for (let n = 0, tries = 0; n < want && tries < want * 12; tries++) {
    const z = -40 - 62 * Math.pow(rand(), 1.15);
    const far = Math.max(0, -56 - z);
    const half = small ? 6 + far * 0.42 : 10 + far * 0.72;
    const x = -1 + (rand() * 2 - 1) * half;
    const toLast = Math.hypot(x - last[0], z - last[1]);
    if (toLast < 0.5) continue;
    const dist = Math.min(...eye.map((k) => Math.hypot(x - k[0], z - k[1])), toLast * 1.6);
    if (rand() > clamp(1.15 - dist / 46, 0.2, 1)) continue;
    const low = rand() < 0.35;
    const tier = dist < 11 ? 0 : dist < 24 ? 1 : 2;
    const o = { m: lay(x, ground(x, z) + (low ? 0.02 : 0.12 + 0.12 * rand()), z, 1), info: [rand(), low ? 0.5 : 1, 0] };
    if (tier === 0 && !low && Math.hypot(x + 1, z + 57) < 11 && z < -59) near.push(o.m);
    const key = `${tier}:${Math.floor(x / 20)}:${Math.floor(z / 14)}`;
    if (!bins.has(key)) bins.set(key, { tier, list: [] });
    bins.get(key).list.push(o);
    n++;
  }
  // loose grain that joins the layer on the road to the first rise
  const join = [];
  for (let i = 0; i < (small ? 1100 : 1700); i++) {
    const x = -26 + 50 * rand(), z = -46 + 16.5 * rand();
    const start = x > 1.5 ? -30 : -39.5 + 1.6 * Math.sin(x * 0.5) + 1.1 * Math.sin(x * 1.3);
    if (z > start - 1.5 * rand() * rand()) continue;
    join.push({ m: lay(x, ground(x, z) + 0.12 + 0.18 * rand(), z, 0.8), info: [rand(), 0.9, 0] });
  }
  toMeshes(join, 1, plain, false, hills);
  // extra grains packed around the last close-up
  const bed = [];
  for (let i = 0; i < 480; i++) {
    const r = 0.25 + 7 * Math.sqrt(rand()), a = rand() * 6.283;
    const x = last[0] + r * Math.cos(a), z = last[1] + r * Math.sin(a);
    if (z - last[1] > 1.1 && Math.abs(x - last[0] + 0.5) < 1.1) continue; // leave room for the viewer
    bed.push({ m: lay(x, ground(x, z) + 0.05 + 0.2 * rand(), z, 1), info: [rand(), 0.95, 0] });
  }
  toMeshes(bed, 0, fine, true, hills);
  for (const b of bins.values()) toMeshes(b.list, b.tier, b.tier ? plain : fine, true, hills);
  // rain still sitting on the nearest grains when the sun arrives
  const wet = near.slice(0, small ? 26 : 60);
  if (wet.length) hills.add(beadsOn(wet, small ? 12 : 18, [0.012, 0.055], beadSurface(shared), rand, 8));
  scene.add(hills);
  return { road, hills };
}

// Far grain: photograph a patch of real grains from above once, then repeat it.
function makeHills({ scene, shared, rand, ground, renderer }) {
  const W = 14, n = 1500;
  const stage = new THREE.Scene();
  const g = huskGeometry(8, 12);
  const info = [], mats = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const x = rand() * W, z = rand() * W, h = rand();
    e.set((rand() - 0.5) * 1.2, rand() * 6.283, (rand() - 0.5) * 0.5, 'YXZ');
    q.setFromEuler(e);
    const seed = rand();
    for (const ox of [0, x < 1 ? W : x > W - 1 ? -W : null]) for (const oz of [0, z < 1 ? W : z > W - 1 ? -W : null]) {
      if (ox === null || oz === null) continue;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x + ox, h * 0.9, z + oz), q, s));
      info.push(seed, 0.25 + 0.75 * h * h);
    }
  }
  g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(info), 2));
  const shot = (normals) => new THREE.ShaderMaterial({
    vertexShader: `attribute vec2 aInfo; varying vec2 vI; varying vec3 vN; varying vec2 vU;
      void main(){ vI = aInfo; vU = uv; vN = normalize(mat3(instanceMatrix) * normal);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vI; varying vec3 vN; varying vec2 vU;
      void main(){ vec3 n = normalize(vN);
      ${normals ? 'gl_FragColor = vec4(vec3(n.x, -n.z, n.y) * 0.5 + 0.5, 1.0);'
    : 'float rib = 0.5 + 0.5 * cos(vU.y * 6.28318 * 10.0); gl_FragColor = vec4(vI.x, vI.y * (0.45 + 0.55 * n.y), rib, 1.0);'} }`,
  });
  const mesh = new THREE.InstancedMesh(g, null, mats.length);
  mats.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.frustumCulled = false;
  stage.add(mesh);
  const cam = new THREE.OrthographicCamera(0, W, 0, -W, 0, 10);
  cam.position.set(0, 5, 0); cam.rotation.x = -Math.PI / 2;
  const take = (normals) => {
    const rt = new THREE.WebGLRenderTarget(1024, 1024, {
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8,
    });
    mesh.material = shot(normals);
    const was = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(stage, cam); renderer.setRenderTarget(null);
    renderer.toneMapping = was;
    mesh.material.dispose();
    return rt.texture;
  };
  const tone = take(false), slope = take(true);

  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTone = { value: tone }; sh.uniforms.uSlope = { value: slope };
    sh.uniforms.uDry = shared.uDry; sh.uniforms.uGlow = shared.uGlow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${NOISE} ${DRYING}
        uniform sampler2D uTone, uSlope; uniform float uDry, uGlow; varying vec3 vW;`)
      .replace('#include <color_fragment>', `
        vec2 at = vec2(vW.x, -vW.z) / ${W.toFixed(1)};
        vec4 tn = texture2D(uTone, at);
        float dryNow = dryness(vW, tn.r, uDry);
        diffuseColor.rgb = huskColour(tn.r, 0.5, 0.3 + 0.5 * tn.b, dryNow) * (0.25 + 0.95 * tn.g);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.34, 0.78, dryNow);')
      .replace('#include <normal_fragment_maps>', `
        vec3 sl = texture2D(uSlope, at).xyz * 2.0 - 1.0;
        vec3 base = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 wn = normalize(base + vec3(sl.x, 0.0, -sl.y) * 0.8);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= 0.4 + 0.6 * tn.g; reflectedLight.indirectSpecular *= tn.g;
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.80, 0.42) * uGlow * dryNow;`);
  };
  const plane = new THREE.PlaneGeometry(230, 150, 150, 110);
  plane.rotateX(-Math.PI / 2);
  plane.translate(0, 0, -115);
  const a = plane.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const z = a.getZ(i);
    a.setY(i, ground(a.getX(i), z) - 0.06 - 0.5 * (1 - smooth(-41, -44, z)));
  }
  plane.computeVertexNormals();
  const land = new THREE.Mesh(plane, m);
  land.receiveShadow = true;
  scene.add(land);
  return land;
}

function makeSky(shared) {
  const m = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { uLow: shared.uLow, uHigh: shared.uHigh, uDry: shared.uDry, uSun: shared.uSun },
    vertexShader: `varying vec3 vDir;
      void main(){
        vec4 far = vec4(position.xy, 1.0, 1.0);
        vec4 v = inverse(projectionMatrix) * far;
        vDir = transpose(mat3(viewMatrix)) * v.xyz;
        gl_Position = vec4(position.xy, 0.99999, 1.0);
      }`,
    fragmentShader: `${NOISE}
      uniform vec3 uLow, uHigh, uSun; uniform float uDry; varying vec3 vDir;
      float ridge(float a, float seed){ return noise2(vec2(a * 3.1, seed)) * 0.6 + noise2(vec2(a * 8.7, seed + 4.0)) * 0.27 + noise2(vec2(a * 31.0, seed + 9.0)) * 0.05; }
      void main(){
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        vec3 c = mix(uLow, uHigh, smoothstep(0.0, 0.42, up));
        // rain cloud, thinning as the day dries
        vec2 q = d.xz / (up + 0.22);
        float cloud = noise2(q * 1.3) * 0.55 + noise2(q * 2.9 + 4.0) * 0.3 + noise2(q * 6.1) * 0.15;
        c *= 1.0 + (cloud - 0.5) * 0.75 * (1.0 - uDry) * smoothstep(0.0, 0.2, up);
        // sun
        float ang = acos(clamp(dot(d, normalize(uSun)), -1.0, 1.0));
        float strong = smoothstep(0.0, 0.22, uDry);
        c += vec3(1.0, 0.80, 0.42) * strong * (0.26 * exp(-ang * 9.0) + 0.10 * exp(-ang * 2.6));
        vec3 disc = mix(vec3(0.80, 0.86, 0.86) * 0.62, vec3(1.5, 1.42, 1.18), strong);
        c = mix(c, disc, smoothstep(0.0292, 0.0280, ang) * mix(0.85, 1.0, strong));
        // far green hills of Leyte, in haze
        float az = atan(d.x, -d.z);
        vec3 leaf = mix(vec3(0.030, 0.050, 0.045), vec3(0.075, 0.150, 0.035), uDry);
        float r1 = 0.030 + 0.085 * ridge(az, 2.0), r2 = 0.012 + 0.055 * ridge(az + 2.0, 7.0);
        c = mix(c, mix(leaf, uLow, 0.45), smoothstep(0.0012, -0.0012, d.y - r1));
        c = mix(c, mix(leaf, uLow, 0.10 + 0.6 * smoothstep(r2, -0.01, d.y)), smoothstep(0.0012, -0.0012, d.y - r2));
        c = mix(c, uLow, smoothstep(0.004, -0.02, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        // the gold sky keeps its full, clean yellow
        gl_FragColor.rgb = mix(gl_FragColor.rgb, min(c * 0.82, vec3(1.0)), smoothstep(0.55, 1.0, uDry) * smoothstep(0.03, 0.16, up));
        #include <colorspace_fragment>
      }`,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5; // after everything solid, so hidden sky is never drawn
  return mesh;
}

function makeRain(shared, count) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  const r = seeded(77), a = new Float32Array(count * 4);
  for (let i = 0; i < a.length; i++) a[i] = r();
  g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uRain: shared.uRain, uBox: { value: 6 } },
    vertexShader: `attribute vec4 aDrop; uniform float uTime, uBox, uRain; varying float vA;
      void main(){
        vec3 f = vec3(aDrop.x, fract(aDrop.y - uTime * (1.5 + 0.5 * aDrop.w)), aDrop.z) - 0.5;
        vec3 c = f * uBox; c.x += f.y * uBox * 0.09;
        float len = uBox * (0.045 + 0.05 * aDrop.w);
        vec3 fall = normalize(vec3(0.09, 1.0, 0.0));
        vec3 toEye = normalize(-c + 1e-4);
        vec3 side = normalize(cross(fall, toEye));
        vec3 w = position.y * fall * len + side * position.x * uBox * 0.00042 + c;
        float dist = length(c) / uBox;
        vA = (1.0 - position.y) * smoothstep(0.10, 0.25, dist) * step(aDrop.w, uRain) * uRain;
        gl_Position = projectionMatrix * viewMatrix * vec4(w + cameraPosition, 1.0);
      }`,
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.80, 0.88, 0.90, vA * 0.38); }',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = 9;
  return mesh;
}