// Guided scrolling, the same rules on every page of this portfolio.
// Every part of the story is a resting place. A light nudge leans the page and lets it settle back. A push that is meant
// carries it to the next part, and pushing on during the move carries it further. After the last part the page scrolls freely.
//
// const g = guide({
//   rests: () => [0, 900, 2100],   // page positions to rest at, measured again on every resize; the last one starts the free part
//   legs: [1.4, 2.2],              // seconds from each resting place to the next
//   names: ['Opening', 'The road', 'Contact'], // one name per resting place, for the bar and the "Next" cue
//   enabled: () => true,           // return false to leave scrolling to the browser
//   quick: () => false,            // return true to shorten the trips (motion paused)
//   frame: (y, u) => {},           // called right after the page moves; u is 0 at the first rest, 1 at the second, 1.5 halfway on
// });
// g.to(i)  g.jump(y)  g.measure()  g.on  g.hold = true while a visitor drags something that scrolls the page

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

export function guide({ rests: find, legs = [], names = [], enabled = () => true, quick = () => false, frame = () => { } }) {
  const root = document.documentElement;
  let rests = [0, 0], end = 0, raf = 0, then = 0, idle = 0;
  const G = { on: false, k: 0, u: 0, v: 0, a: 0, push: 0, need: 160, lean: 0, last: 0, avg: 0, free: 0, touch: null, at: null, path: null, far: false };
  const api = { hold: false, to: guideTo, jump, measure, get on() { return G.on }, get k() { return G.k }, get u() { return uOf(scrollY) } };

  const yOf = u => { const i = clamp(Math.floor(u), 0, rests.length - 2); return mix(rests[i], rests[i + 1], u - i) };
  function uOf(y) { let i = 0; while (i < rests.length - 2 && y >= rests[i + 1]) i++; return i + clamp((y - rests[i]) / ((rests[i + 1] - rests[i]) || 1)) }
  const guided = d => enabled() && (scrollY < end - 2 || (scrollY <= end + 2 && d < 0));
  const moving = () => G.on && Math.abs(G.u - G.k) > .3;
  const run = () => { if (!raf) { raf = requestAnimationFrame(tick) } };
  const wake = () => { if (!raf) then = performance.now(); run() };
  const stop = () => { G.on = false; G.path = G.at = null; G.push = G.lean = G.v = G.a = 0 };

  function measure() {
    const last = rests.length - 1, resting = !G.on && scrollY <= end + 2 && Math.abs(scrollY - rests[G.k]) < 3;
    const max = root.scrollHeight - innerHeight; rests = find().map(y => clamp(Math.round(y), 0, max)); end = rests[rests.length - 1];
    if (G.on) scrollTo({ top: yOf(G.u), behavior: 'instant' }); else if (resting && G.k <= last && enabled()) scrollTo({ top: rests[G.k], behavior: 'instant' }); // stay on the same part when the window changes
    run();
  }
  function jump(y) { stop(); scrollTo({ top: y, behavior: 'instant' }); G.k = Math.round(uOf(y)); wake() }
  function grab() { if (G.on) return; G.on = true; G.v = G.a = 0; G.at = G.path = null; G.u = uOf(scrollY); G.k = Math.round(G.u) }
  async function guideTo(k) { // near parts glide, far ones cut through a short fade
    k = clamp(k, 0, rests.length - 1); if (!enabled()) return scrollTo({ top: rests[k], behavior: 'smooth' });
    if (Math.abs(uOf(scrollY) - k) < 1.6) { grab(); G.k = k; G.push = G.lean = 0; return wake() }
    root.classList.add('swap'); await new Promise(r => setTimeout(r, 340)); jump(rests[k]); setTimeout(() => root.classList.remove('swap'), 90);
  }

  // How long a trip takes. A trip over several parts is shorter than its parts, and a trip already under way keeps its speed.
  function trip(u, k) {
    let s = 0, n = 0; const a = Math.min(u, k), b = Math.max(u, k);
    for (let i = Math.floor(a); i < b; i++) { const w = Math.min(b, i + 1) - Math.max(a, i); s += w * (legs[i] || 1.4); n += w }
    let t = Math.max(.7, s * (n > 1 ? .55 + .45 / n : 1)); const v = G.v * Math.sign(k - u); if (v > 0) t = Math.max(.45, Math.min(t, 3 * n / v));
    return quick() ? t * .5 : t;
  }
  function nudge(d, now) {
    if (now - G.last > 220) G.avg = 0;
    const size = Math.min(240, Math.abs(d)), meant = size >= G.avg * .85; G.avg = mix(G.avg, size, .4); G.last = now; // a trackpad's fading after-roll doesn't count as pushing
    grab(); const far = moving(), s = Math.sign(d); if (d * G.push < 0 || far !== G.far) G.push = 0; G.far = far; if (meant) G.push += s * size;
    G.need = far ? 620 : 160; if ((s < 0 && G.k === 0) || (s > 0 && G.k === rests.length - 1)) G.push = 0;
    if (Math.abs(G.push) >= G.need) { G.k = clamp(G.k + s, 0, rests.length - 1); G.push = G.lean = 0 }
    else G.lean = far ? 0 : .12 * Math.sign(G.push) * (1 - Math.exp(-1.7 * Math.abs(G.push) / G.need));
    run();
  }
  function step(dt, now) {
    if (!G.on) {
      if (!enabled() || api.hold || scrollY >= end - 2) return;
      G.u = uOf(scrollY); G.k = Math.round(G.u); if (Math.abs(scrollY - rests[G.k]) < 1.5 || G.touch || now - G.free < 260) return; grab();
    }
    if (!G.touch && G.push && now - G.last > 650) G.push = G.lean = 0;
    if (G.at !== G.k) { // a new destination: one curve from the present position, speed and acceleration to a soft stop
      G.at = G.k; const d = Math.abs(G.u - G.k);
      if (d > .25 || (!G.lean && d > .001)) {
        const T = trip(G.u, G.k), p = G.u, q = G.v * T, r = G.a * T * T / 2, h = G.k - p - q - r, g = -(q + 2 * r), j = -2 * r;
        G.path = { t: 0, T, c: [p, q, r, 10 * h - 4 * g + j / 2, -15 * h + 7 * g - j, 6 * h - 3 * g + j / 2] };
      } else G.path = null;
    }
    if (G.path) {
      const { T, c } = G.path, s = Math.min(1, (G.path.t += dt) / T);
      G.u = clamp(c[0] + s * (c[1] + s * (c[2] + s * (c[3] + s * (c[4] + s * c[5])))), 0, rests.length - 1);
      G.v = (c[1] + s * (2 * c[2] + s * (3 * c[3] + s * (4 * c[4] + s * 5 * c[5])))) / T; G.a = (2 * c[2] + s * (6 * c[3] + s * (12 * c[4] + s * 20 * c[5]))) / T / T;
      if (s >= 1) { G.u = G.k; G.v = G.a = 0; G.path = null }
    } else { // a light nudge leans, then settles back
      const to = G.k + G.lean, w = G.lean ? 11 : 8, x = G.u - to, c = G.v + w * x, e = Math.exp(-w * dt);
      G.u = clamp(to + (x + c * dt) * e, 0, rests.length - 1); G.v = (G.v - w * c * dt) * e; G.a = 0;
    }
    const rested = !G.path && !G.lean && Math.abs(G.u - G.k) < .0012 && Math.abs(G.v) < .02;
    if (rested) { G.u = G.k; G.on = false; G.v = G.a = 0 }
    scrollTo({ top: yOf(G.u), behavior: 'instant' });
  }
  function tick(now) {
    raf = 0; const dt = clamp((now - then) / 1000 || .016, .001, .05); then = now;
    step(dt, now); show(); frame(scrollY, G.on ? G.u : uOf(scrollY)); if (G.on && !document.hidden) run();
  }

  /* ---------- the bar and the "Next" cue ---------- */
  const rail = document.createElement('nav'), cue = document.createElement('button'), marks = names.slice(1);
  rail.id = 'rail'; rail.setAttribute('aria-label', 'Parts of this story'); cue.id = 'next'; cue.type = 'button'; cue.innerHTML = '<span>Next: <b></b></span>';
  marks.forEach((n, i) => { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b.title = s.textContent = n; b.append(document.createElement('i'), s); b.onclick = () => guideTo(i + 1); rail.append(b) });
  document.body.append(rail, cue); cue.onclick = () => guideTo(G.k + 1);
  function show() {
    const u = G.on ? G.u : uOf(scrollY), here = Math.round(u), live = enabled(), past = scrollY > end - innerHeight * .4;
    [...rail.children].forEach((b, i) => { const c = String(i + 1 === here), n = clamp(u - i).toFixed(3); if (b.getAttribute('aria-current') !== c) b.setAttribute('aria-current', c); if (b.dataset.n !== n) { b.dataset.n = n; b.style.setProperty('--n', n) } });
    if (Math.abs(u - here) < .22 && names[here + 1]) { const t = cue.querySelector('b'); if (t.textContent !== names[here + 1]) t.textContent = names[here + 1] }
    cue.classList.toggle('on', live && !past && Math.abs(u - here) < .22 && here < rests.length - 1); rail.classList.toggle('off', !live || past);
    cue.style.setProperty('--f', G.push > 0 && !moving() ? clamp(G.push / G.need).toFixed(3) : 0);
  }

  /* ---------- wheel, touch, keys ---------- */
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1); if (!guided(d)) {
      if (d < 0 && enabled() && scrollY + d < end) { e.preventDefault(); stop(); scrollTo({ top: end, behavior: 'smooth' }) } else stop(); // coming back up from the free part stops at the last resting place
      return;
    }
    e.preventDefault(); if (api.hold) return; if (!raf) then = performance.now(); nudge(d, performance.now());
  }, { passive: false, capture: true });
  // One swipe, one part. A short drag leans and comes back. Anything inside [data-free] keeps its own touch.
  addEventListener('touchstart', e => { const p = e.touches[0]; G.touch = e.touches.length === 1 && !e.target.closest?.('[data-free]') ? { x: p.clientX, y: p.clientY, t: performance.now(), d: 0, v: 0, way: 0 } : null }, { passive: true });
  addEventListener('touchmove', e => {
    const t = G.touch; if (!t || e.touches.length > 1) return; const p = e.touches[0], d = t.y - p.clientY, now = performance.now();
    if (!t.way) t.way = Math.abs(d) >= Math.abs(t.x - p.clientX) && guided(d) ? 1 : -1; if (t.way < 0 || !e.cancelable) return;
    e.preventDefault(); t.v = mix(t.v, (d - t.d) / Math.max(1, now - t.t), .5); t.t = now; t.d = d; if (!raf) then = now; const s = Math.sign(d); if (!G.on && !d) return;
    grab(); G.push = d; G.need = innerHeight * .09;
    G.lean = moving() || (s < 0 && G.k === 0) || (s > 0 && G.k === rests.length - 1) ? 0 : .2 * s * (1 - Math.exp(-Math.abs(d) / (innerHeight * .22))); run();
  }, { passive: false });
  const letGo = e => {
    const t = G.touch; G.touch = null; if (!t || t.way < 1) { G.free = performance.now(); return later() }
    const s = Math.sign(t.d), meant = e.type === 'touchend' && (Math.abs(t.d) > innerHeight * .09 || (Math.abs(t.d) > 22 && t.v * s > .3 && performance.now() - t.t < 90));
    G.push = G.lean = 0; if (meant) G.k = clamp(G.k + s, 0, rests.length - 1); wake();
  };
  addEventListener('touchend', letGo); addEventListener('touchcancel', letGo);
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[role=slider]') || (e.key === ' ' && e.target.closest?.('button,a'))) return;
    const s = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (!s || !guided(s)) return;
    e.preventDefault(); if (e.repeat && moving()) return; guideTo((G.on ? G.k : Math.round(uOf(scrollY))) + s);
  });
  // The scrollbar, links and find-in-page still work. The page settles on the nearest part shortly after they stop.
  const later = () => { clearTimeout(idle); idle = setTimeout(wake, 300) };
  addEventListener('scroll', () => { if (!G.on) { G.free = performance.now(); later() } run() }, { passive: true });
  addEventListener('resize', measure); document.addEventListener('visibilitychange', wake); document.fonts?.ready.then(measure); addEventListener('load', measure);
  measure(); wake();
  return api;
}
