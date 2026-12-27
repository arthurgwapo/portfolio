// Loads a machine model and, where it can fold, folds it. The same file serves SolaDry and FLAZMA.
// const m = await loadMachine(THREE, 'machine.json');  m.group stands on z = 0, z up, in metres.
// m.fold(t): 0 open, 1 folded. m.box(t): the space it fills at that fold. m.dispose()
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

export async function loadMachine(T, url) {
  const answer = await fetch(url); if (!answer.ok) throw new Error('The 3D model did not load');
  const M = await answer.json(), group = new T.Group(), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  function geometry(s) { // flat faces stay flat, gentle bends are smoothed
    const X = new Int16Array(bytes(s.p)), I = s.w === 4 ? new Uint32Array(bytes(s.i)) : new Uint16Array(bytes(s.i)), q = s.q / 1000, n = I.length / 3;
    const N = new Float32Array(I.length), L = new Float32Array(n), use = new Map();
    for (let t = 0; t < n; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N.set([x, y, z], t * 3); L[t] = Math.hypot(x, y, z) || 1;
      for (let k = 0; k < 3; k++) { const i = I[t * 3 + k], u = use.get(i); u ? u.push(t) : use.set(i, [t]) }
    }
    const pos = new Float32Array(n * 9), nor = new Float32Array(n * 9);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
      const i = I[t * 3 + k], o = (t * 3 + k) * 3; let x = 0, y = 0, z = 0;
      for (const f of use.get(i)) if ((N[f * 3] * N[t * 3] + N[f * 3 + 1] * N[t * 3 + 1] + N[f * 3 + 2] * N[t * 3 + 2]) / L[f] / L[t] > .8) { x += N[f * 3]; y += N[f * 3 + 1]; z += N[f * 3 + 2] }
      const l = Math.hypot(x, y, z) || 1; nor.set([x / l, y / l, z / l], o); for (let r = 0; r < 3; r++) pos[o + r] = X[i * 3 + r] * q;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
  // The turn about a fixed line that takes pose A to pose B, so parts swing instead of sliding through each other
  function hinge(A, B) {
    const D = B.clone().multiply(A.clone().invert()), q = new T.Quaternion().setFromRotationMatrix(D), d = V().setFromMatrixPosition(D); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const a = 2 * Math.acos(clamp(q.w, -1, 1)); if (a < 1e-3) return d.length() < 1e-5 ? null : (s, R) => R.makeTranslation(d.x * s, d.y * s, d.z * s);
    const u = V(q.x, q.y, q.z).normalize(), along = d.dot(u), p = d.clone().addScaledVector(u, -along), c = p.clone().addScaledVector(V().crossVectors(u, p), 1 / Math.tan(a / 2)).multiplyScalar(.5);
    return (s, R) => { R.makeRotationAxis(u, a * s); const t = c.clone().sub(c.clone().applyMatrix4(R)).addScaledVector(u, along * s); return R.setPosition(t) };
  }

  const looks = M.looks.map(([color, roughness, metalness, more = {}]) => new T.MeshStandardMaterial({ color, roughness, metalness, ...more, ...(more.side ? { side: T.DoubleSide } : {}) }));
  const shapes = []; for (const s of M.shapes) { shapes.push(geometry(s)); if (shapes.length % 8 === 0) await new Promise(r => setTimeout(r)) } // small sips, so the page never freezes
  const bodies = M.bodies.map(b => {
    const mesh = new T.Mesh(shapes[b.s], looks[b.l]), keys = b.m.map(a => { const m = new T.Matrix4().fromArray(a); for (const i of [12, 13, 14]) m.elements[i] /= 1000; return m });
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(keys[0]); mesh.castShadow = !looks[b.l].transparent; mesh.receiveShadow = true; if (looks[b.l].transparent) mesh.renderOrder = 3; group.add(mesh);
    return { mesh, base: keys[0], turns: keys.slice(1).map((k, i) => hinge(keys[i], k)), g: b.g };
  });
  const R = new T.Matrix4(), two = (x, a) => [clamp(x / a), clamp((x - a) / (1 - a))];
  function fold(t) { // four overlapping movements that never collide
    t = clamp(t); const [f0, f1] = two(smooth(0, .32, t), .5), [w1, w2] = two(smooth(.1, .66, t), 1 / 3), d = smooth(.58, .9, t), [q3, q4] = two(smooth(.68, 1, t), .5);
    const steps = [[0, w1, w2, d, 0], [f0, f1, 0, 0, 0], [0, 0, 0, q3, q4]];
    for (const b of bodies) if (b.turns.length) { const m = b.mesh.matrix.copy(b.base); b.turns.forEach((h, k) => { const s = steps[b.g][k]; if (h && s > 0) m.premultiply(h(s, R)) }); b.mesh.matrixWorldNeedsUpdate = true }
  }
  const box = (t = 0) => { fold(t); const all = new T.Box3(), one = new T.Box3(); for (const b of bodies) all.union(one.copy(b.mesh.geometry.boundingBox).applyMatrix4(b.mesh.matrix)); return all };
  fold(0);
  return { group, fold, box, folds: bodies.some(b => b.turns.length), dispose() { shapes.forEach(g => g.dispose()); looks.forEach(m => m.dispose()) } };
}
