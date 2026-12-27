// The place where SolaDry version 2 stands: a clean gold room with one sun.
// Scrolling folds the machine, the button folds it, and a sideways drag turns it.
import * as THREE from 'three';
import { loadMachine } from './machine.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const GOLD = '#ffcd45';
const FACING = -0.98; // the side shown at rest, in radians
const TURN = 0.55;    // how far one part of scrolling turns it
const SECONDS = 3;    // one fold with the button

// at: the resting place of the machine. Around it, u runs from at - 1 to at + 1.
export async function makeStage({ renderer, environment, small, at }) {
  const machine = await loadMachine(THREE, 'machine.json');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.5, 60);
  scene.background = new THREE.Color(GOLD);
  scene.environment = environment;
  scene.environmentIntensity = 0.9;

  // the machine turns about its own middle
  const boxes = [0, 0.25, 0.5, 0.75, 1].map((t) => machine.box(t));
  const middle = boxes[0].getCenter(new THREE.Vector3());
  const stand = new THREE.Group();
  machine.group.rotation.x = -Math.PI / 2;
  machine.group.position.set(-middle.x, 0, middle.y);
  stand.add(machine.group);
  scene.add(stand);

  const sun = new THREE.DirectionalLight(0xfff0cc, 3.6);
  sun.position.set(-1.3, 6, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 1536);
  Object.assign(sun.shadow.camera, { left: -2.9, right: 2.9, top: 2.9, bottom: -2.9, near: 1, far: 14 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0xffcf55, 2.1));

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ color: 0x4a2c00, opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // ---------- framing ----------
  // As large as the free part of the window allows, at every fold and every turn.
  const corners = [];
  for (const b of boxes) for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [0, b.max.z]) {
    corners.push([Math.hypot(x - middle.x, y - middle.y), Math.atan2(y - middle.y, x - middle.x), z]);
  }
  const p = new THREE.Vector3(), from = new THREE.Vector3(0, 0.36, 1).normalize();
  function fit(w, h, room) { // room: the free rectangle, in pixels
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const measure = (d) => {
      camera.position.copy(from).multiplyScalar(d);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      let l = 9, r = -9, t = -9, b = 9;
      for (const [far, a, z] of corners) for (let k = 0; k < 12; k++) {
        p.set(far * Math.cos(a + k * Math.PI / 6), z, far * Math.sin(a + k * Math.PI / 6)).project(camera);
        l = Math.min(l, p.x); r = Math.max(r, p.x); b = Math.min(b, p.y); t = Math.max(t, p.y);
      }
      return { l, r, t, b };
    };
    const wide = 2 * (room.right - room.left) / w, high = 2 * (room.bottom - room.top) / h;
    let near = 3, far = 50;
    for (let i = 0; i < 18; i++) {
      const d = (near + far) / 2, m = measure(d);
      if (m.r - m.l > wide || m.t - m.b > high) near = d; else far = d;
    }
    const m = measure(far), half = far * Math.tan(camera.fov * Math.PI / 360);
    const x = (room.left + room.right) / w - 1 - (m.l + m.r) / 2, y = 1 - (room.top + room.bottom) / h - (m.t + m.b) / 2;
    camera.translateX(-x * half * camera.aspect);
    camera.translateY(-y * half);
    camera.updateMatrixWorld();
  }

  // ---------- the fold ----------
  // On the way in it arrives open and folds up with the page. At rest it opens again by itself.
  // On the way out it folds with the page. What the visitor asked for with the button is kept.
  let on = false, below = false, rested = false, now = 0, goal = 0, fold = 0, spin = 0, drawn = '';
  const coming = (u) => 1 - Math.pow(1 - clamp((u - at + 0.54) / 0.54), 0.72); // keeps an even speed while the page slows down
  const going = (u) => Math.pow(clamp((u - at) / 0.5), 0.8);
  let said = () => { };
  const aim = (t) => { goal = t; said(t); };

  // dt: seconds since the last picture. moving: motion is not paused.
  // calm: the device asks for less motion, so nothing folds by itself, only with the page or the button.
  function pose(u, dt, moving, calm) {
    if (!on) {
      on = true; spin = 0; below = u < at; rested = false; now = 0; aim(0);
      if (Math.abs(u - at) < 0.05) { rested = true; now = moving && !calm ? 1 : 0; dt = 0; } // a jump straight here
    } else if (!rested && Math.abs(u - at) < 0.012) {
      rested = true; now = below && moving && !calm ? coming(u) : 0; dt = 0;
    }
    if (now !== goal) now = moving ? clamp(now + Math.sign(goal - now) * dt / SECONDS, Math.min(now, goal), Math.max(now, goal)) : goal;
    fold = rested ? Math.max(now, going(u)) : below && moving && !calm ? coming(u) : going(u);
    const yaw = FACING + TURN * (u - at) + spin, key = `${fold.toFixed(4)} ${yaw.toFixed(4)}`;
    if (key === drawn) return;
    drawn = key;
    machine.fold(fold);
    stand.rotation.y = yaw;
    renderer.shadowMap.needsUpdate = true;
  }

  return {
    scene, camera, fit, pose,
    leave() { on = false; drawn = ''; },
    busy: () => on && rested && now !== goal,
    toggle() { if (!rested) { rested = true; now = fold; } aim(goal ? 0 : 1); },
    turn(a) { spin += a; },
    onAim(f) { said = f; f(goal); },
    // shows the first n parts only, so they can go to the graphics chip a few at a time. True when that is all of them.
    reveal(n) {
      const all = machine.group.children;
      all.forEach((m, i) => { m.visible = i < n; });
      renderer.shadowMap.needsUpdate = true; drawn = '';
      return n >= all.length;
    },
  };
}
