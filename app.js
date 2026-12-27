// The engine: one page scroll takes one machine apart. builds.js holds the words and the stage directions.
import { ORDER, BUILDS, PROJECTS, SERVICES, ABOUT } from './builds.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], root = document.documentElement, body = document.body;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, RAD = Math.PI / 180;
const ease = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10) }, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) };
const phone = () => innerWidth <= 860;

/* ---------- The page ---------- */
let name = '', build = null, motion = true, state = null; // state: everything the 3D view needs for the current build
const story = $('#story'), pick = $('#pick'), info = $('.info'), rail = $('#rail'), card = $('#card'), tip = $('#tip'), svg = $('#dims'), canvas = $('#view'), veil = $('#veil');

$('#services').innerHTML = SERVICES.map(([h, does, see, to]) => `<li><h3>${h}</h3><ul>${does.map(d => `<li>${d}</li>`).join('')}</ul>${BUILDS[to?.split('/')[0]] ? `<a class="see" href="#${to}">${see}</a>` : ''}</li>`).join('');
$('#about').innerHTML = `<p class="intro">${ABOUT.intro}</p><ul class="joined">${ABOUT.joined.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join('')}</ul>` + ABOUT.more.map(p => `<p>${p}</p>`).join('');
$('#tabs').innerHTML = ORDER.map(n => `<button type="button" data-go="${n}">${BUILDS[n].name}</button>`).join('') + PROJECTS.map(p => `<a href="${p.href}">${p.name}</a>`).join('');
$('#copy').onclick = async () => { let ok = false; try { await navigator.clipboard.writeText('24-1-01500@vsu.edu.ph'); ok = true } catch { } $('#said').textContent = ok ? 'Copied' : 'Please select and copy the address above' };

const unitText = (v, u) => u === 'php' ? '₱' + v.toLocaleString('en-US', { minimumFractionDigits: 2 }) : u === '%' ? v + '%' : `${v} ${u}`;
function stopHTML(s) {
  const top = s.bars && Math.max(...s.bars.map(b => b[1]));
  return `<section data-stop="${s.id}" aria-label="${s.name}"><div class="in"><div class="text"><h2 tabindex="-1">${s.lead}</h2><p class="how">${s.how}</p>`
    + (s.more ? `<p class="more">${s.more}</p>` : '')
    + (s.specs ? `<dl class="specs">${s.specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '')
    + (s.keys ? `<ul class="keys">${s.keys.map(([c, h, p]) => `<li style="--c:${c}"><b>${h}</b>${p ? `<span>${p}</span>` : ''}</li>`).join('')}</ul>` : '')
    + (s.choice ? `<ul class="choice">${s.choice.map(([h, p], i) => `<li><svg viewBox="0 0 22 22" role="img" aria-label="${i ? 'Chosen' : 'Rejected'}"><path d="${i ? 'M3 12l5.5 5.5L19 5' : 'M4 4l14 14M18 4L4 18'}"/></svg><div><b>${h}</b><span>${p}</span></div></li>`).join('')}</ul>` : '')
    + (s.bars ? `<dl class="bars">${s.bars.map(([k, v, u]) => `<div><dt>${k}</dt><dd>${unitText(v, u)}</dd><i style="--n:${v / top * 100}"></i></div>`).join('')}</dl>` : '')
    + (s.note ? `<p class="note">${s.note}</p>` : '') + (s.credit ? `<p class="credit">${s.credit}</p>` : '')
    + `<div class="acts">${s.focus && !s.wide ? `<button type="button" class="closer">${s.part || 'Zoom in on this part'}</button>` : ''}<button type="button" class="moreb" aria-expanded="false">More detail</button></div></div></div></section>`;
}
function setBuild(n, keep) {
  name = n; build = BUILDS[n];
  for (const k of ['paper', 'lit', 'ink', 'soft', 'accent', 'on']) root.style.setProperty('--' + k, build[k]);
  $('meta[name=theme-color]')?.setAttribute('content', build.paper); root.style.colorScheme = build.light ? 'light' : 'dark'; body.classList.toggle('light', !!build.light);
  const h = build.hero;
  story.innerHTML = `<section class="hero"><div class="in"><div class="text"><h1>${h.title}</h1><p>${h.text}</p><p class="tag">${build.tag}</p></div></div></section>` + build.stops.map(stopHTML).join('');
  const all = [h, ...build.stops], folds = i => (all[i]?.v?.fold || 0) !== (all[i + 1]?.v?.fold || 0) && !!all[i + 1];
  legs = all.map((_, i) => folds(i) ? 2.9 : 1.45).concat(1.2);
  [...story.children].forEach((s, i) => { s.classList.toggle('r', i > 0 && i % 2 === 0); s.classList.toggle('long', folds(i)) });
  rail.innerHTML = build.stops.map((s, i) => `<button type="button" data-i="${i + 1}"><i></i><span>${s.name}</span></button>`).join('');
  rail.querySelectorAll('button').forEach(b => { b.title = b.textContent; b.onclick = () => goStop(+b.dataset.i) });
  $$('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.go === n));
  canvas.setAttribute('aria-label', build.label + '. Click a part to zoom in.');
  const rest = ORDER.filter(k => k !== n);
  pick.innerHTML = rest.map(k => { const b = BUILDS[k]; return `<button type="button" data-go="${k}" style="--i:${b.ink};--a:${b.accent};--o:${b.on};--p:${b.paper};--l:${b.lit}"><b>${b.name}</b><span>${b.pick} ${b.tag}.</span><em>Take it apart</em></button>` }).join('')
    + PROJECTS.map(p => `<a href="${p.href}" draggable="false" style="--i:${p.ink};--a:${p.accent};--o:${p.on};--p:${p.paper}"><img src="${p.picture}" alt="" width="1000" height="1100" ${location.hash === '#projects' ? 'decoding="sync"' : 'loading="lazy" decoding="async"'} draggable="false"><h2>${p.name}</h2><p>${p.pick}</p><p>${p.status}</p><em>See it in 3D</em></a>`).join('');
  story.querySelectorAll('.closer').forEach(b => b.onclick = () => view?.lookAtStop(b.closest('section').dataset.stop));
  story.querySelectorAll('.moreb').forEach(b => { const t = b.closest('.text'); if (!t.querySelector('.more,.note,.credit')) return b.remove(); b.onclick = () => { const o = t.classList.toggle('open'); b.setAttribute('aria-expanded', o); b.textContent = o ? 'Less detail' : 'More detail' } });
  sections = [...story.children]; texts = sections.map(s => s.querySelector('.in')); measure();
  if (!keep) try { history.replaceState(null, '', '#' + n) } catch { }
}

/* The scroll position is the timeline: 0 is the opening, 1 is the first stop, and so on. */
let sections = [], texts = [], marks = [], legs = [], vh = innerHeight, pickTop = 0, local = 0, was = 0, lenis = null; const header = $('header');
const jump = y => { G.on = false; G.path = G.at = null; G.push = G.lean = G.v = G.a = 0; lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' }) };
function measure() { vh = canvas.clientHeight || innerHeight; const top = sections[0]?.offsetTop + story.offsetTop || 0; marks = sections.map(s => ({ a: s.offsetTop, h: s.offsetHeight })); const o = marks[0]?.a || 0; marks.forEach(m => m.a += -o + story.getBoundingClientRect().top + scrollY); pickTop = pick.getBoundingClientRect().top + scrollY; infoTop = info.getBoundingClientRect().top + scrollY; rests = [...marks.map(m => m.a), ...(pick.children.length ? [pickTop] : []), infoTop]; lenis?.resize(); }
function goal() {
  const y = scrollY + .6; let i = 0; while (i < marks.length - 1 && y >= marks[i + 1].a) i++;
  const m = marks[i]; if (!m) return 0; local = i + clamp((y - m.a) / m.h); return i < marks.length - 1 ? local : i;
}
const fade = async on => { body.classList.toggle('swap', on); await new Promise(r => setTimeout(r, on ? 340 : 0)) }, frames = () => Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))), new Promise(r => setTimeout(r, 250))]);
const goStop = async i => { const m = marks[i]; if (!m) return; if (Math.abs(i - P) < 1.6) return guideTo(i); await fade(true); jump(m.a); P = goal(); run(); setTimeout(() => fade(false), 60) }; // near parts glide, far ones cut through a short fade

/* Guided scrolling. Every part is a resting place. A light nudge leans the page and lets it settle back; a push that is
   meant carries it all the way to the next part, and pushing on during the move carries it further. Past the picker the page scrolls freely. */
const G = { on: false, k: 0, u: 0, v: 0, push: 0, need: 160, lean: 0, last: 0, avg: 0, free: 0, touch: null, seen: -1, a: 0, at: null, path: null, below: -1e9 }; let rests = [0], infoTop = 0; const cue = $('#next');
const yOf = u => { const i = clamp(Math.floor(u), 0, rests.length - 2); return mix(rests[i], rests[i + 1] ?? rests[i], u - i) };
const uOf = y => { let i = 0; while (i < rests.length - 2 && y >= rests[i + 1]) i++; return i + clamp((y - rests[i]) / ((rests[i + 1] - rests[i]) || 1)) };
const guided = d => view && (scrollY < infoTop - 2 || (scrollY <= infoTop + 2 && d < 0));
function hold() { if (G.on) return; if (lenis?.isScrolling === 'smooth') lenis.scrollTo(scrollY, { immediate: true, force: true }); G.on = true; G.v = G.a = 0; G.at = G.path = null; G.u = uOf(scrollY); G.k = Math.round(G.u) }
// How long a trip takes: each leg has its own length
function trip(u, k) { let s = 0, n = 0; const a = Math.min(u, k), b = Math.max(u, k); for (let i = Math.floor(a); i < b; i++) { const w = Math.min(b, i + 1) - Math.max(a, i); s += w * (legs[i] || 1.2); n += w } let t = Math.max(.7, s * (n > 1 ? .55 + .45 / n : 1)); const v = G.v * Math.sign(k - u); if (v > 0) t = Math.max(.45, Math.min(t, 3 * n / v)); return motion ? t : t * .5 }
function guideTo(k) { hold(); G.k = clamp(k, 0, rests.length - 1); G.push = G.lean = 0; run() }
const moving = () => G.on && Math.abs(G.u - G.k) > .3;
function nudge(d, now) { // d: how far the wheel was pushed
  if (now - G.last > 220) G.avg = 0; const size = Math.min(240, Math.abs(d)), meant = size >= G.avg * .85; G.avg = mix(G.avg, size, .4); G.last = now; // a trackpad's fading after-roll doesn't count as pushing
  hold(); const far = moving(); if (d * G.push < 0 || far !== G.far) G.push = 0; G.far = far; if (meant) G.push += Math.sign(d) * size;
  const s = Math.sign(d); G.need = far ? 620 : 160; if ((s < 0 && G.k === 0) || (s > 0 && G.k === rests.length - 1)) G.push = 0;
  if (Math.abs(G.push) >= G.need) { G.k = clamp(G.k + s, 0, rests.length - 1); G.push = G.lean = 0 } else G.lean = far || body.classList.contains('look') ? 0 : .17 * Math.sign(G.push) * (1 - Math.exp(-1.7 * Math.abs(G.push) / G.need));
  run();
}
function guide(dt, now) {
  if (!G.on) { if (!view || scrollY >= infoTop - 2) return; if (lenis?.isScrolling === 'smooth') hold(); else { const u = uOf(scrollY); G.k = Math.round(u); G.u = u; if (Math.abs(scrollY - rests[G.k]) < 1.5 || going || G.touch || now - G.free < 260) return; hold() } }
  if (!G.touch && G.push && now - G.last > 650) G.push = G.lean = 0;
  if (G.at !== G.k) { // a new destination: one curve from the present position, speed and acceleration to a soft stop
    G.at = G.k; const d = Math.abs(G.u - G.k); if (d > .25 || (!G.lean && d > .001)) { const T = trip(G.u, G.k), p = G.u, q = G.v * T, r = G.a * T * T / 2, h = G.k - p - q - r, g = -(q + 2 * r), j = -2 * r; G.path = { t: 0, T, c: [p, q, r, 10 * h - 4 * g + j / 2, -15 * h + 7 * g - j, 6 * h - 3 * g + j / 2] } } else G.path = null;
  }
  if (G.path) {
    const { T, c } = G.path, s = Math.min(1, (G.path.t += dt) / T); G.u = clamp(c[0] + s * (c[1] + s * (c[2] + s * (c[3] + s * (c[4] + s * c[5])))), 0, rests.length - 1); G.v = (c[1] + s * (2 * c[2] + s * (3 * c[3] + s * (4 * c[4] + s * 5 * c[5])))) / T; G.a = (2 * c[2] + s * (6 * c[3] + s * (12 * c[4] + s * 20 * c[5]))) / T / T;
    if (s >= 1) { G.u = G.k; G.v = G.a = 0; G.path = null }
  } else { const to = G.k + G.lean, w = G.lean ? 11 : 8, x = G.u - to, c = G.v + w * x, e = Math.exp(-w * dt); G.u = to + (x + c * dt) * e; G.v = (G.v - w * c * dt) * e; G.a = 0 } // a light nudge leans, then settles back
  const end = !G.path && !G.lean && Math.abs(G.u - G.k) < .0012 && Math.abs(G.v) < .02; if (end) { G.u = G.k; G.on = false; G.v = G.a = 0 } scrollTo({ top: yOf(G.u), behavior: 'instant' });
}
addEventListener('wheel', e => {
  if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return; if (going) { e.preventDefault(); e.stopPropagation(); return }
  const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1); if (!guided(d)) { G.on = false; return } if (!raf) then = performance.now(); e.preventDefault(); e.stopPropagation(); nudge(d, e.timeStamp);
}, { passive: false, capture: true });
// One swipe, one part. A short drag leans and comes back.
addEventListener('touchstart', e => { const p = e.touches[0]; G.touch = e.touches.length === 1 && !going ? { x: p.clientX, y: p.clientY, t: performance.now(), d: 0, v: 0, way: 0 } : null }, { passive: true });
addEventListener('touchmove', e => {
  if (going && e.cancelable) return e.preventDefault(); const t = G.touch; if (!t || e.touches.length > 1) return; const p = e.touches[0], d = t.y - p.clientY, now = performance.now(); if (!t.way) t.way = Math.abs(d) >= Math.abs(t.x - p.clientX) && guided(d) ? 1 : -1; if (t.way < 0 || !e.cancelable) return;
  e.preventDefault(); t.v = mix(t.v, (d - t.d) / Math.max(1, now - t.t), .5); t.t = now; t.d = d; if (!raf) then = now; const s = Math.sign(d); if (!G.on && !d) return; hold(); G.push = d; G.need = innerHeight * .09;
  G.lean = moving() || body.classList.contains('look') || (s < 0 && G.k === 0) || (s > 0 && G.k === rests.length - 1) ? 0 : .3 * s * (1 - Math.exp(-Math.abs(d) / (innerHeight * .22))); run();
}, { passive: false });
const letGo = e => { const t = G.touch; G.touch = null; if (!t || t.way < 1) { G.free = performance.now(); return run() } const s = Math.sign(t.d), meant = e.type === 'touchend' && (Math.abs(t.d) > innerHeight * .09 || (Math.abs(t.d) > 22 && t.v * s > .3 && performance.now() - t.t < 90)); G.push = G.lean = 0; if (meant) G.k = clamp(G.k + s, 0, rests.length - 1); run() };
addEventListener('touchend', letGo); addEventListener('touchcancel', letGo);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || body.classList.contains('look') || e.target.closest?.('input,textarea,select') || (e.key === ' ' && e.target.closest?.('button,a'))) return;
  if (going && /^(Arrow|Page| |Home|End)/.test(e.key)) return e.preventDefault(); const s = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (!s || !guided(s)) return; e.preventDefault(); if (e.repeat && moving()) return; guideTo((G.on ? G.k : Math.round(uOf(scrollY))) + s);
});
cue.onclick = () => guideTo(G.k + 1);
function cueUp() { // says what comes next, and fills as you push
  const k = G.k, near = Math.abs(uOf(scrollY) - k) < .22, show = !!view && near && k < rests.length - 1; cue.classList.toggle('on', show); if (near && k !== G.seen && k < rests.length - 1) { G.seen = k; cue.querySelector('b').textContent = k < build.stops.length ? build.stops[k].name : k < marks.length && pick.children.length ? 'My other projects' : 'What I can do for you'; if (k || /\/|projects/.test(location.hash)) try { history.replaceState(null, '', k < marks.length ? '#' + name + (k ? '/' + build.stops[k - 1].id : '') : '#projects') } catch { } } // every stop has its own address to share
  cue.style.setProperty('--f', G.push > 0 && !moving() ? clamp(G.push / G.need).toFixed(3) : 0);
}

/* ---------- The 3D view ---------- */
let view = null, P = 0, raf = 0, then = 0, clock = 0;
const run = () => { if (!raf) raf = requestAnimationFrame(tick) };
function tick(now) {
  raf = 0; const dt = clamp((now - then) / 1000 || .016, .001, .05); then = now; lenis?.raf(now); guide(dt, now); if (motion) clock += dt;
  let to = goal(); if (G.on) { local = G.u; to = Math.min(G.u, marks.length - 1); P += to - was } was = to; // while guided, the machine moves exactly with the page
  const gap = to - P; P = Math.abs(gap) > 2.2 ? to - Math.sign(gap) * 1 : Math.abs(gap) < 2e-4 ? to : P + gap * (1 - Math.exp(-dt * 12)); P = clamp(P, 0, Math.max(0, marks.length - 1));
  const y = scrollY, H = innerHeight;
  // Texts fade as they pass each other; the ruler and header follow
  const at = P, now_ = Math.round(at), low = infoTop - y; G.below = -low; texts.forEach((t, i) => { const d = at - i, o = d >= 0 ? 1 - smooth(.08, .5, d) : 1 - smooth(.12, .55, -d); if (Math.abs(d) < 1.2) t.style.opacity = o; t.style.visibility = o > .01 ? '' : 'hidden' });
  rail.querySelectorAll('button').forEach((b, i) => { const c = String(i + 1 === now_); if (b.getAttribute('aria-current') !== c) b.setAttribute('aria-current', c); const n = clamp(local - i).toFixed(3); if (b.dataset.n !== n) { b.dataset.n = n; b.style.setProperty('--n', n) } });
  
  cueUp();
  const past = y > pickTop - H * .5, inPick = pick.children.length > 0 && y > pickTop - 70 && low > 60;
  body.classList.toggle('away', past); body.classList.toggle('over', inPick); body.classList.toggle('past', low <= 60); { const on = i => { const d = Math.abs(P - i); return i < 1 ? 0 : 1 - smooth(.3, .75, d) }, k = phone() || past || body.classList.contains('look') ? 0 : 1; let l = 0, r = 0; for (const i of [Math.floor(P), Math.ceil(P)]) i > 0 && i % 2 === 0 ? r = Math.max(r, on(i)) : l = Math.max(l, on(i)); veil.style.setProperty('--l', l * k); veil.style.setProperty('--r', r * k) }
  const seen = low > 0; let busy = false;
  if (view && seen) busy = view.draw(dt);
  if (!document.hidden && ((seen && (view?.live() || P !== to || busy)) || lenis?.isScrolling || G.on)) run();
}
let idle = 0; addEventListener('scroll', () => { if (!G.on) { G.below = scrollY - infoTop; G.free = performance.now(); clearTimeout(idle); idle = setTimeout(run, 300) } view?.scrolled(); run() }, { passive: true });
addEventListener('resize', () => { const below = G.below, k = below < -2 ? G.k : -1; measure(); if (!going) jump(k >= 0 ? yOf(k) : infoTop + below); view?.resize(); run() }); addEventListener('wheel', () => { if (!raf) then = performance.now(); run() }, { passive: true });
// Smooth wheel scrolling (Lenis). Touch keeps the phone's own scrolling, and the page works without it.
import('https://cdn.jsdelivr.net/npm/lenis@1.3.11/dist/lenis.mjs').then(m => { lenis = new m.default({ lerp: .075, wheelMultiplier: .9, autoRaf: false }); measure(); run() }).catch(() => { });
// A link inside the page wins over a move that is still under way
document.addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]:not(.see)')) jump(scrollY) }, true);
addEventListener('pageswap', e => e.viewTransition?.ready.catch(() => { })); // a skipped page fade is not an error
document.addEventListener('visibilitychange', () => { then = performance.now(); run() });
document.fonts?.ready.then(() => { measure(); run() });
const motionBtn = $('#motion'); motionBtn.onclick = () => { motion = !motion; motionBtn.innerHTML = (motion ? 'Pause' : 'Play') + '<span> motion</span>'; run() };

const loaded = {}, loadModel = n => loaded[n] ??= new Promise((ok, no) => { const m = BUILDS[n].model; if (window.MODELS?.[m]) return ok(); const s = document.createElement('script'); s.src = `models/${m}.js`; s.onload = ok; s.onerror = no; document.head.append(s) });

// Switching machines: from the picker the chosen half grows to fill the screen, then its own scroll begins
let going = false;
const spot = h => { const [n, id] = h.replace(/^#/, '').split('/'); return BUILDS[n] ? [n, Math.max(0, BUILDS[n].stops.findIndex(s => s.id === id) + 1)] : null }; // '#turbine/pieces' is one stop
async function go(n, fromPick, at = 0) {
  if (going || !BUILDS[n]) return; if (n === name) { if (at || P > 1.6 || scrollY > pickTop) { await fade(true); jump(marks[at].a); P = was = at; run(); await frames(); fade(false); if (at) sections[at].querySelector('h2').focus({ preventScroll: true }) } else guideTo(0); return }
  going = true; view?.close(true); try { await loadModel(n) } catch { }
  if (fromPick && view) { jump(pickTop); body.classList.add('going'); await view.expand(n); }
  else await fade(true);
  body.classList.add('land'); setBuild(n); G.k = 0; G.seen = -1; jump(0); P = was = 0; measure(); jump(0); await view?.show(n, fromPick); if (at) { jump(marks[at].a); P = was = at }
  then = performance.now(); run(); await frames(); // the first pictures are drawn before the words fade in
  body.classList.remove('going', 'land'); fade(false); going = false; run(); const h = at ? sections[at].querySelector('h2') : $('h1'); h.tabIndex = -1; h.focus({ preventScroll: true });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go, pick.contains(b)); const a = e.target.closest('a.see'); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); const [n, at] = spot(a.hash); go(n, false, at) } });
if (location.hash === '#projects') PROJECTS.forEach(p => { new Image().src = p.picture }); // coming back to the choice: fetch its pictures first
// Leaving for SolaDry or FLAZMA: remember this spot, so the browser's own Back button returns to the choice too
pick.addEventListener('click', e => { if (e.target.closest('a[href]')) history.replaceState(null, '', '#projects') });
addEventListener('hashchange', () => { if (location.hash === '#projects' && pick.children.length) return jump(pickTop); const s = spot(location.hash); if (s && (s[0] !== name || s[1])) go(s[0], false, s[1]) });

const [first, firstStop] = spot(location.hash) || [ORDER[0], 0], toPick = location.hash === '#projects'; // '#projects' opens at the other two projects
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
setBuild(first, true); run();

/* ================================================================== */
async function start() {
  const T = await import('three'); await Promise.all([loadModel(first), Promise.race([document.fonts?.load('800 100px "Sofia Sans Extra Condensed"'), new Promise(r => setTimeout(r, 2500))])]);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
  const V = (x, y, z) => new T.Vector3(x, y, z), camera = new T.PerspectiveCamera(30, 1, .05, 60), I4 = new T.Matrix4();

  /* Studio light: a dark room with softboxes, baked once per theme */
  const pmrem = new T.PMREMGenerator(renderer), studios = {};
  const STUDIO = {
    dusk: { room: 0x50657f, floor: 0x24384a, key: 3, fill: .5, boxes: [[[-4, -3, 5], 4.4, 2.6, 13], [[5, 1, 2], .5, 6, 12, '#9cc8ff'], [[-5, 2.5, 1], .55, 6, 20], [[1.5, -6, .5], .8, 5, 7], [[0, 5, 6], 6, 1.2, 6, '#8fbcff']], shadow: .42, exposure: 1.06 },
    day: { room: 0x8f9a98, floor: 0x9ba39c, key: 3.4, fill: .55, boxes: [[[-3, -4, 6], 4.6, 3.2, 8], [[5, 2, 3], .8, 5, 9], [[-5, 3, 2], .6, 5, 8], [[1, -6, 1], .7, 5, 5]], shadow: .3, exposure: .98 },
    leaf: { room: 0x5c7468, floor: 0x16382b, key: 2.7, fill: .5, boxes: [[[-3, -4, 6], 4, 3, 9], [[5, 1, 2], .6, 6, 13, '#fff0b8'], [[-5, 2, 1.5], .6, 6, 12], [[1, -6, 1], .7, 5, 5]], shadow: .5, exposure: .98 }
  };
  function studio(k) {
    if (studios[k]) return studios[k]; const s = STUDIO[k], sc = new T.Scene(), g = new T.BoxGeometry(), m = (c, i) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide });
    const wall = m(s.room, 1), room = new T.Mesh(g, [wall, wall, wall, wall, wall, m(s.floor, 1)]); room.scale.setScalar(16); sc.add(room);
    for (const [p, w, h, i, c] of s.boxes) { const b = new T.Mesh(new T.PlaneGeometry(w, h), m(c || '#ffffff', i)); b.position.set(...p); b.up.set(0, 0, 1); b.lookAt(0, 0, 0); sc.add(b) }
    return studios[k] = pmrem.fromScene(sc, .008).texture;
  }

  /* Materials. Every part can turn into its own drawing (uGhost) and dissolve (uHide). */
  // One small tiling noise picture gives every surface its smears, brush marks and grain
  const noise = (() => {
    const n = 256, d = new Uint8Array(n * n * 4), F = new Float32Array(n * n), G = new Float32Array(n * n); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const [c, w] of [[4, .5], [8, .28], [16, .14], [64, .08]]) { const L = Array.from({ length: c * c }, rnd), k = n / c; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / k, Y = y / k, i = X | 0, j = Y | 0, u = (X - i) ** 2 * (3 - 2 * (X - i)), v = (Y - j) ** 2 * (3 - 2 * (Y - j)), g = (a, b) => L[(b % c) * c + a % c]; F[y * n + x] += w * mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v) } }
    for (let i = 0; i < n * n; i++) G[i] = rnd(); for (let i = 0; i < n * n; i++) { d[i * 4] = F[i] * 255; d[i * 4 + 1] = (G[i] + G[(i + 1) % (n * n)]) * 127; d[i * 4 + 3] = 255 }
    const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  })();
  // Parts can sink into the backdrop (uGhost) or fade away (uHide). Finishes: 0 paint, 1 printed layers, 2 solar cells, 3 metal
  function material(col, rough, metal, more = {}, line = 0) {
    if (metal > .8) line = 3; const m = new T.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal, ...more, forceSinglePass: true }); // one pass: two-sided fading parts would otherwise be set up again twice in every frame
    m.userData = { u: { uGhost: { value: 0 }, uHide: { value: 0 }, uPaper: { value: new T.Color() }, uHot: { value: 0 }, uAcc: { value: new T.Color() }, uN: { value: noise } }, clear: !!more.transparent };
    m.defines = { ...m.defines, FINISH: line };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, m.userData.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;vN0=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vN0;uniform float uGhost,uHide,uHot;uniform vec3 uPaper,uAcc;uniform sampler2D uN;')
        .replace('#include <color_fragment>', `#include <color_fragment>
 vec3 an=abs(vN0);vec2 q=an.z>an.x&&an.z>an.y?vL.xy:an.x>an.y?vL.yz:vL.xz;float big=texture2D(uN,q*1.7).r;
#if FINISH==2
 if(vL.z>.83025){vec2 k=abs(fract(vec2(vL.x/.0875,vL.y/.085))-.5);diffuseColor.rgb=mix(vec3(.006,.012,.04),vec3(.02,.034,.085),big);diffuseColor.rgb+=.22*step(.482,max(k.x,k.y));}
#elif FINISH==3
 diffuseColor.rgb*=.86+.28*big;
#else
 diffuseColor.rgb*=.95+.1*big;
#endif
 diffuseColor.rgb=mix(diffuseColor.rgb,uAcc,uHot*.35);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#if FINISH==3
 roughnessFactor=clamp(roughnessFactor+(big-.5)*.16+(texture2D(uN,q*vec2(17.,.7)).g-.5)*.22,.07,.9);
#else
 roughnessFactor=clamp(roughnessFactor+(big-.5)*.2+(texture2D(uN,q*9.).g-.5)*.05,.06,1.);
#endif`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#if FINISH==1
 {float w=fwidth(vL.z)*1000.;float f=1.-smoothstep(.12,.5,w);normal=normalize(normal+(viewMatrix*vec4(0,0,1,0)).xyz*cos(vL.z*6981.)*.09*f);}
#endif`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uAcc*uHot*.2;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,uPaper,uGhost*.88);gl_FragColor.a*=1.-uHide;');
    };
    m.customProgramCacheKey = () => 'part' + line; return m;
  }
  const FINISH = {
    vawt: id => /hub|rib|blade.*(short|long)\[/.test(id) ? ['#f4f5f4', .36, 0, {}, 1] : /dowel|spar|tube/.test(id) ? ['#c4c8cc', .25, 1] : /end_plate|stage|core_disc/.test(id) ? ['#eff1f1', .3, 0, { side: T.DoubleSide }] : ['#f1f3f3', .28, 0],
  };

  /* Geometry from the packed model files */
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
  function geometry(s) {
    const X = new Int16Array(bytes(s.p)), I = s.w === 4 ? new Uint32Array(bytes(s.i)) : new Uint16Array(bytes(s.i)), q = s.q / 1000, n = I.length / 3;
    const N = new Float32Array(I.length), L = new Float32Array(n), use = new Map(); // face normals, then smooth across gentle bends only
    for (let t = 0; t < n; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[t * 3] = x; N[t * 3 + 1] = y; N[t * 3 + 2] = z; L[t] = Math.hypot(x, y, z) || 1;
      for (let k = 0; k < 3; k++) { const i = I[t * 3 + k], u = use.get(i); u ? u.push(t) : use.set(i, [t]) }
    }
    const pos = new Float32Array(n * 9), nor = new Float32Array(n * 9);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
      const i = I[t * 3 + k], o = (t * 3 + k) * 3; let x = 0, y = 0, z = 0;
      for (const f of use.get(i)) if ((N[f * 3] * N[t * 3] + N[f * 3 + 1] * N[t * 3 + 1] + N[f * 3 + 2] * N[t * 3 + 2]) / L[f] / L[t] > .8) { x += N[f * 3]; y += N[f * 3 + 1]; z += N[f * 3 + 2] }
      const l = Math.hypot(x, y, z) || 1; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; for (let r = 0; r < 3; r++) pos[o + r] = X[i * 3 + r] * q;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.computeBoundingBox(); g.computeBoundingSphere();
    return { g };
  }
  const own = g => { g.computeBoundingBox(); g.computeBoundingSphere(); const n = g.index ? g.toNonIndexed() : g; n.computeBoundingBox(); n.computeBoundingSphere(); return { g: n } };
  // The turn about a fixed hinge that takes pose A to pose B
  function hinge(A, B) {
    const D = B.clone().multiply(A.clone().invert()), q = new T.Quaternion().setFromRotationMatrix(D), d = V().setFromMatrixPosition(D); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const a = 2 * Math.acos(clamp(q.w, -1, 1)); if (a < 1e-3) return d.length() < 1e-5 ? null : (s, R) => R.makeTranslation(d.x * s, d.y * s, d.z * s);
    const u = V(q.x, q.y, q.z).normalize(), along = d.dot(u), p = d.clone().addScaledVector(u, -along), c = p.clone().addScaledVector(V().crossVectors(u, p), 1 / Math.tan(a / 2)).multiplyScalar(.5);
    return (s, R) => { R.makeRotationAxis(u, a * s); const t = c.clone().sub(c.clone().applyMatrix4(R)).addScaledVector(u, along * s); return R.setPosition(t) };
  }

  /* One machine: bodies with their poses, ready to draw */
  const machines = {};
  function machine(n) {
    if (machines[n]) return machines[n]; const B = BUILDS[n], M = MODELS[B.model], group = new T.Group(), shapes = geos[n] || M.shapes.map(geometry), bodies = [], paper = new T.Color(B.lit), acc = new T.Color(B.hot || B.accent);
    paper.convertLinearToSRGB();
    const add = (id, c, s, keys) => {
      const m = material(...FINISH[B.model](id, c)), mesh = new T.Mesh(s.g, m), u = m.userData.u;
      u.uPaper.value.copy(paper); u.uAcc.value.copy(acc); mesh.matrixAutoUpdate = false; mesh.castShadow = !m.transparent; mesh.receiveShadow = true; if (m.transparent) mesh.renderOrder = 3;
      const c0 = s.g.boundingBox.getCenter(V()).applyMatrix4(keys[0]), mid = [c0.x * 1000, c0.y * 1000, c0.z * 1000], part = B.parts.findIndex(p => p[0].test(id)); mesh.userData.body = bodies.length; group.add(mesh);
      bodies.push({ id, mesh, u, keys, inv0: keys[0].clone().invert(), fold: keys.slice(1).map((k, i) => hinge(keys[i], k)), mid, part, big: s.g.boundingSphere.radius > .055, box: s.g.boundingBox, ghost: 0, hide: 0, clear: m.transparent, m: new T.Matrix4() });
    };
    const mm = a => { const m = new T.Matrix4().fromArray(a); m.elements[12] /= 1000; m.elements[13] /= 1000; m.elements[14] /= 1000; return m };
    M.bodies.forEach(b => add(b.id, b.c, shapes[b.s], b.m.map(mm)));
    const S = { n, B, group, bodies, extra: {}, stops: [B.hero, ...B.stops] };
    S.floor = place(S); S.lamp = sunFor(); S.floor.add(S.lamp, S.lamp.target);
    // Both looks of each material (solid and fading) are prepared now, so nothing stutters mid-scroll
    for (const fading of [true, false]) { bodies.forEach(b => { if (!b.clear) b.mesh.material.transparent = fading }); const pre = new T.Scene(); pre.environment = studio(B.studio); pre.fog = S.fog; pre.add(group, S.floor, hemi.clone()); renderer.compile(pre, camera); pre.remove(group, S.floor) }
    return machines[n] = S;
  }
  /* The places. Each machine stands where it belongs: sky, hills, ground and plants that move in one wind. */
  const PLACE = {
    turbine: { top: '#081a36', mid: '#143459', low: '#6288b0', sun: [-.5, 1, .06], glow: '#a58f92', cloud: '#5f86b0', stars: 1, hills: ['#0f2440', '#1b3a5e', '#345c86'], ground: '#1b3a3a', root: '#0f2a2c', tip: '#4d8272', kind: 0, n: 42000, pad: null, word: '#2059a6', fog: '#2c4f74' },
  };
  const raw = c => new T.Color(c).convertLinearToSRGB(), wind = { value: 0 };
  function place(S) {
    const k = PLACE[S.n], g = new T.Group(), sun = new T.Vector3(...k.sun).normalize(); S.place = g; S.fog = new T.Fog(k.fog, 13, 64);
    const sky = new T.Mesh(new T.SphereGeometry(118, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { top: { value: raw(k.top) }, mid: { value: raw(k.mid) }, low: { value: raw(k.low) }, glow: { value: raw(k.glow) }, cloud: { value: raw(k.cloud) }, stars: { value: k.stars || 0 }, sun: { value: sun }, uN: { value: noise }, t: wind }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 top,mid,low,glow,cloud,sun;uniform sampler2D uN;uniform float t,stars;varying vec3 d;void main(){vec3 n=normalize(d);float h=max(n.z,0.);vec3 c=mix(low,mid,smoothstep(0.,.2,h));c=mix(c,top,smoothstep(.12,.75,h));float s=max(dot(n,sun),0.);c+=glow*(pow(s,8.)*.22+pow(s,90.)*.5);vec2 q=n.xy/(h+.16)*.055+t*.0006;float a=texture2D(uN,q*vec2(1.,1.8)).r*.65+texture2D(uN,q*3.1).r*.35;c=mix(c,cloud,smoothstep(.47,.72,a)*.42*smoothstep(.02,.22,h));if(stars>0.){vec2 g=vec2(atan(n.y,n.x)*46.,n.z*52.),i=floor(g),f=fract(g)-.5;float r=fract(sin(dot(i,vec2(41.3,289.1)))*43758.5),e=fract(r*57.3);vec2 o=(vec2(e,fract(r*91.7))-.5)*.6;c+=step(.8,r)*(.35+.65*e)*smoothstep(.075,.0,length(f-o))*smoothstep(.05,.2,h);}c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)/200.;gl_FragColor=vec4(c,1.);}' })); sky.renderOrder = 1; sky.frustumCulled = false; g.add(sky);
    // Three rows of hills, paler with distance
    [[104, 9, 2], [80, 6.5, 1], [58, 3.6, 0]].forEach(([r, h, i], j) => {
      const N = 180, p = [], c = [], ix = [], a = raw(k.hills[i]), b = a.clone().lerp(raw(k.low), .45);
      for (let n = 0; n <= N; n++) { const u = n / N * 2 * Math.PI, y = h * (.5 + .3 * Math.sin(u * 3 + i * 2) + .16 * Math.sin(u * 7 + i * 5) + .07 * Math.sin(u * 17 + i) + .035 * Math.sin(u * 41 + i * 3)); p.push(Math.cos(u) * r, Math.sin(u) * r, -1.5, Math.cos(u) * r, Math.sin(u) * r, Math.max(.3, y)); c.push(b.r, b.g, b.b, a.r, a.g, a.b); if (n < N) { const q = n * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) } }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(c, 3)); geo.setIndex(ix);
      const m = new T.Mesh(geo, new T.ShaderMaterial({ side: T.DoubleSide, depthWrite: false, vertexShader: 'attribute vec3 color;varying vec3 c;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}' })); m.renderOrder = 2 + j; m.frustumCulled = false; g.add(m);
    });
    const earth = (col, rough, scale) => { const m = new T.MeshStandardMaterial({ color: col, roughness: rough, envMapIntensity: .5 }); m.onBeforeCompile = s => { s.uniforms.uN = { value: noise }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D uN;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.62+.5*texture2D(uN,vW.xy*' + scale + ').r+.28*texture2D(uN,vW.xy*' + scale + '*5.3).g;') }; m.customProgramCacheKey = () => 'earth' + scale; return m };
    const ground = new T.Mesh(new T.CircleGeometry(66, 48), earth(k.ground, 1, '.31')); ground.position.z = k.pad ? -.07 : 0; ground.receiveShadow = true; g.add(ground);
    if (k.pad) { const [w, d] = k.pad, r = .08, s = new T.Shape(); s.moveTo(-w / 2 + r, -d / 2); s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r); s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); s.lineTo(-w / 2 + r, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); s.lineTo(-w / 2, -d / 2 + r); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2); const pad = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .08, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 4 }), earth(k.slab || '#c3bfb2', .85, '.53')); pad.position.z = -.0935; pad.receiveShadow = true; g.add(pad) }
    S.calm = { value: 0 }; g.add(plants(k, S)); lettering(S, k); return g;
  }
  // Grass: one blade shape, thousands of times, bent by the same travelling gusts
  function plants(k, S) {
    const base = new T.PlaneGeometry(1, 1, 1, k.kind === 0 ? 2 : 3).translate(0, .5, 0), geo = new T.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position);
    const n = Math.round(k.n * (phone() ? .5 : 1)), A = new Float32Array(n * 4), B = new Float32Array(n * 4); let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const [px, py] = k.pad ? [k.pad[0] / 2 + .06, k.pad[1] / 2 + .06] : [0, 0];
    for (let i = 0; i < n; i++) {
      let x, y, r, tries = 0; do { r = k.kind === 0 ? rnd() < .3 ? 2.6 * Math.sqrt(rnd()) : 2.6 + 22 * rnd() ** 1.7 : .3 + 27 * rnd() ** 1.75; const a = rnd() * 2 * Math.PI; x = Math.cos(a) * r; y = Math.sin(a) * r; if (k.kind === 2) { x = Math.round(x / .72) * .72 + (rnd() - .5) * .1; y = Math.round(y / .3) * .3 + (rnd() - .5) * .08 } } while (k.pad && Math.abs(x) < px + (k.kind === 2 ? .2 : 0) && Math.abs(y) < py && tries++ < 40);
      r = Math.hypot(x, y); const far = 1 + r * .11, h = k.kind === 0 ? (.07 + rnd() * .13) * (.6 + .4 * smooth(.3, 1.8, r)) : k.kind === 1 ? .4 + rnd() * .26 : .16 + rnd() * .16;
      A.set([x, y, rnd() * 6.283, h * (1 + r * .012)], i * 4); B.set([(k.kind === 0 ? .021 : k.kind === 1 ? .013 : .062) * far * (.7 + rnd() * .6), rnd(), k.kind === 2 ? .9 + rnd() * .9 : k.kind === 1 ? .35 + rnd() * .55 : .25 + rnd() * .8, rnd()], i * 4);
    }
    geo.setAttribute('A', new T.InstancedBufferAttribute(A, 4)); geo.setAttribute('B', new T.InstancedBufferAttribute(B, 4)); geo.instanceCount = n;
    const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { t: wind, calm: S.calm, root: { value: raw(k.root) }, tip: { value: raw(k.tip) }, fog: { value: raw(k.fog) }, sun: { value: new T.Vector2(k.sun[0], k.sun[1]).normalize() } }, defines: { KIND: k.kind }, vertexShader: `attribute vec4 A,B;uniform float t;varying float v,far,tone;varying float back;uniform vec2 sun;
void main(){float y=position.y,c=cos(A.z),s=sin(A.z);
#if KIND==2
 float w=sin(3.14159*pow(y,.8))*.95+.05;
#elif KIND==1
 float w=y>.62?1.7*(1.-(y-.62)*2.3):.55;
#else
 float w=1.-y*.92;
#endif
 float gust=sin(A.x*.55+A.y*.22-t*1.9)*.5+sin(A.x*.21-A.y*.33-t*1.1+2.)*.5,flick=sin(t*5.+B.y*40.)*.12;
 float bend=B.z*y*y;vec3 p=vec3(position.x*B.x*w,bend*A.w,y*A.w*(1.-.32*bend));p.xy=mat2(c,s,-s,c)*p.xy;
 float blow=(.22+.3*gust+flick*.5)*y*y*A.w*${k.kind === 0 ? '1.5' : k.kind === 1 ? '.55' : '.3'};p.x+=blow;p.z-=abs(blow)*.22;
 vec3 at=vec3(A.xy,${k.pad ? '-.07' : '0.'});float d=distance(cameraPosition,at);p*=smoothstep(${k.kind === 1 ? '1.6,3.4' : '.35,1.5'},d);
 vec4 q=viewMatrix*vec4(at+p,1.);v=y;far=smoothstep(9.,30.,d);tone=B.w;back=.5+.5*dot(normalize(cameraPosition.xy-A.xy),-sun)+gust*.12;gl_Position=projectionMatrix*q;}`,
      fragmentShader: 'uniform vec3 root,tip,fog;uniform float calm;varying float v,far,tone,back;void main(){vec3 c=mix(root,tip,v*v*.75+v*.25)*(.8+.4*tone);c+=tip*v*max(back,0.)*.22;c=mix(c,mix(root,tip,.3),calm*.8);gl_FragColor=vec4(mix(c,fog,far*.62),1.);}' });
    const mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; return mesh;
  }
  // The name stands in the field as giant letters; the machine and the plants pass in front of it
  function lettering(S, k) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), f = '800 400px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'; x.font = f; const w = x.measureText(S.B.word); c.width = Math.ceil(w.actualBoundingBoxLeft + w.actualBoundingBoxRight) + 8; const up = w.actualBoundingBoxAscent, dn = Math.max(0, w.actualBoundingBoxDescent); c.height = Math.ceil(up + dn) + 8; x.font = f;
    x.fillStyle = '#fff'; x.fillText(S.B.word, 4 + w.actualBoundingBoxLeft, 4 + up); const t = new T.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = T.NoColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0, .5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { m: { value: t }, c: { value: raw(k.word) }, d: { value: raw(k.word).lerp(raw(k.root), .55) }, o: { value: 1 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D m;uniform vec3 c,d;uniform float o;varying vec2 v;void main(){float a=texture2D(m,v).a;gl_FragColor=vec4(mix(d,c,smoothstep(-.1,.75,v.y)),a*o);}' })); m.renderOrder = 1; m.frustumCulled = false; S.word = m; S.wordRatio = c.height / c.width; S.group.add(m);
  }
  function setWord(S) { // sized so the name spans the opening view, whatever the screen
    const o = S.cams[0], X = axes(0, 0, 0), y = o.yaw * RAD, far = phone() ? 2.6 : S.B.back || 4, D = o.d + far, t = 1 / Math.tan(o.fov * RAD / 2), asp = W / H, wide = 2 * D * asp / t * (phone() ? .94 : .955), f = V(-Math.cos(y), -Math.sin(y), 0), s = V(-f.y * -1, -f.x, 0); s.set(f.y, -f.x, 0);
    S.word.position.copy(o.c).addScaledVector(f, far).addScaledVector(s, -o.cx * asp * D / t); S.word.position.z = phone() ? 1.15 : -.05; S.word.rotation.set(Math.PI / 2, 0, y + Math.PI / 2, 'ZYX'); S.word.scale.set(wide, Math.min(wide * S.wordRatio, D / t), 1);
  }

  /* Camera geometry: yaw and pitch say where we stand, roll tips the picture */
  const axes = (y, p, r) => { y *= RAD; p *= RAD; r *= RAD; const f = V(-Math.cos(p) * Math.cos(y), -Math.cos(p) * Math.sin(y), -Math.sin(p)), s = V().crossVectors(f, V(0, 0, 1)).normalize(), u = V().crossVectors(s, f), c = Math.cos(r), n = Math.sin(r); return { f, s: s.clone().multiplyScalar(c).addScaledVector(u, -n), u: u.clone().multiplyScalar(c).addScaledVector(s, n) } };
  // The part of the screen the machine should fill, in -1..1: centre x, y and half sizes
  const region = i => phone() ? (i === 0 ? [0, .3, .94, .5] : i < 0 ? [0, .36, .92, .52] : [0, .42, .96, .43]) : i === 0 ? [.3, .02, .84, .86] : [i % 2 ? .38 : -.38, .06, .6, .82];
  function fit(points, cam, reg, scale) {
    if (cam.at && !phone()) reg = [...cam.at, reg[2], reg[3]];
    const X = axes(cam.yaw, cam.pitch, cam.roll || 0), fov = cam.fov || 30, t = 1 / Math.tan(fov * RAD / 2), asp = W / H, c = V(); points.forEach(p => c.add(p)); c.divideScalar(points.length || 1); let d = 6;
    for (let k = 0; k < 14; k++) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of points) { const q = p.clone().sub(c), z = Math.max(.05, q.dot(X.f) + d), x = q.dot(X.s) * t / asp / z, y = q.dot(X.u) * t / z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      c.addScaledVector(X.s, (x0 + x1) / 2 * d * asp / t).addScaledVector(X.u, (y0 + y1) / 2 * d / t); d = Math.max(.12, d * mix(1, Math.max((x1 - x0) / 2 / reg[2], (y1 - y0) / 2 / reg[3]) / scale, .8));
    }
    return { c, d, yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll || 0, fov, cx: reg[0], cy: reg[1] };
  }
  const mixCam = (a, b, e) => ({ c: a.c.clone().lerp(b.c, e), d: Math.exp(mix(Math.log(a.d), Math.log(b.d), e)), yaw: mix(a.yaw, b.yaw, e), pitch: mix(a.pitch, b.pitch, e), roll: mix(a.roll, b.roll, e), fov: mix(a.fov, b.fov, e), cx: mix(a.cx, b.cx, e), cy: mix(a.cy, b.cy, e) });
  function aim(o, asp) {
    const X = axes(o.yaw, o.pitch, o.roll); camera.fov = o.fov; camera.aspect = asp; camera.near = Math.max(.01, o.d * .02); camera.far = 130; camera.updateProjectionMatrix();
    const e = camera.projectionMatrix.elements; e[8] = -o.cx; e[9] = -o.cy; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.position.copy(o.c).addScaledVector(X.f, -o.d); camera.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(X.s, X.u, X.f.clone().negate())); camera.updateMatrixWorld();
  }

  /* Pose every body for a point between two stops */
  const KEYS = ['spin', 'wind'];
  const values = (a, b, e) => Object.fromEntries(KEYS.map(k => [k, mix(a.v?.[k] || 0, b.v?.[k] || 0, e)]));
  const tm = new T.Matrix4(), t2 = new T.Matrix4();
  function pose(S, A, Z, e, v, spin) {
    const spinM = spin ? new T.Matrix4().makeRotationZ(spin) : null;
    return S.bodies.map(b => {
      const m = b.m.copy(b.keys[0]), p = A.move?.(b.id, b.mid), q = Z.move?.(b.id, b.mid); if (p || q) for (let r = 0; r < 3; r++) m.elements[12 + r] += mix(p?.[r] || 0, q?.[r] || 0, e) / 1000;
      if (spinM) m.premultiply(spinM); return m;
    });
  }
  const corners = (S, re, v) => { const pts = []; S.bodies.forEach(b => { if (re && !re.test(b.id)) return; for (let c = 0; c < 8; c++) pts.push(V(c & 1 ? b.box.max.x : b.box.min.x, c & 2 ? b.box.max.y : b.box.min.y, c & 4 ? b.box.max.z : b.box.min.z).applyMatrix4(b.m)) }); return pts };
  function plan(S) { // one camera per stop, worked out from the parts it must show
    if (S.key === W + 'x' + H) return; S.key = W + 'x' + H;
    S.cams = S.stops.map((s, i) => { const v = values(s, s, 0); pose(S, s, s, 0, v, 0); return fit(s.box ? s.box.map(p => V(...p).multiplyScalar(.001)) : corners(S, s.frame || (s.focus && !s.wide ? s.focus : null), v), s.cam, region(i), s.cam.fill * (s.zoom || 1) * (phone() && s.cam.fill > 1 && i ? .9 : 1)) });
    S.cams.forEach((c, i) => { if (i) c.yaw -= 360 * Math.round((c.yaw - S.cams[i - 1].yaw) / 360) });
      S.wide = S.stops.map((s, i) => { const z = S.stops[i + 1]; if (!z || (s.v?.fold || 0) === (z.v?.fold || 0)) return null; const m = mixCam(S.cams[i], S.cams[i + 1], .5), pts = []; for (const k of [.35, .6]) { const v = { ...values({}, {}, 0), fold: k }; pose(S, {}, {}, 0, v, 0); pts.push(...corners(S, null, v)) } return fit(pts, m, phone() ? [0, .22, .94, .6] : [(m.cx || 0) * .6, -.02, .8, .8], 1) });
    const s = { v: S.stops[0].v, cam: { yaw: -70, pitch: 7, roll: 0 } };
    setWord(S); S.pick = s; pose(S, s, s, 0, values(s, s, 0), 0); S.pts = corners(S, null, values(s, s, 0));
  }

  /* Scene */
  const scene = new T.Scene(), hemi = new T.HemisphereLight(0xffffff, 0x888888, .3); scene.add(hemi);
  let rate = 1, turn = 0, W = 1, H = 1, quality = 1, slow = 0, cur = null, spin = 0, dragX = 0, dragY = 0, toX = 0, toY = 0, hot = -1, look = null, L = 0, intro = 1, split = null, lookTo = 0, skip = false, pace = .016; const geos = {}, warm = [];
  function resize() { W = canvas.clientWidth; H = canvas.clientHeight; const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(.95e6 / (W * H))) * quality; renderer.setPixelRatio(d); renderer.setSize(W, H, false); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); if (look) look.cam = lookCam(look.ids) }
  function sunFor() { const key = new T.DirectionalLight(0xffffff, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.normalBias = .006; key.shadow.radius = 5; return key }
  function dress(S, shadowAt, R) { const key = S.lamp, k = STUDIO[S.B.studio]; scene.environment = studio(S.B.studio); scene.fog = S.fog; wind.value = clock; key.intensity = k.key; hemi.intensity = k.fill; renderer.toneMappingExposure = k.exposure; const o = shadowAt; key.target.position.copy(o); key.position.set(o.x - 2.2, o.y - 2.6, o.z + 4.2); const c = key.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = .2; c.far = 11; c.updateProjectionMatrix(); key.target.updateMatrixWorld() }
  const extras = () => { };
  function apply(S, pos, o) { // o.ghost(b,i) 0..1, o.xray 0..1
    S.bodies.forEach((b, i) => {
      const g = o.ghost(b, i); let x = g * o.xray; if (b.clear) x = Math.max(x, g); b.mesh.matrix.copy(pos[i]); b.u.uHide.value = x; if (!b.clear) b.mesh.material.transparent = x > .004; b.u.uHot.value = Math.max(i === hot && !look ? 1 : 0, b.tint ? 2.3 * (o.v.sense || 0) : 0);
      b.mesh.visible = x < .985; b.mesh.castShadow = !b.clear && x < .5 && b.big;
    });
  }

  function draw(dt) {
    if (split) return drawSplit(dt); const S = cur; if (!S) return false; if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize(); plan(S);
    if (warm.length) { const O = machine(warm.shift()); if (O !== S) { plan(O); world(O, { x: 0, y: 0, w: 4, h: 4 }, O.cams[0], values(O.pick, O.pick, 0), 0) } }
    const i = Math.min(S.stops.length - 1, Math.floor(P)), j = Math.min(S.stops.length - 1, i + 1), f = P - i, e = mix(f, smooth(0, 1, f), .3), A = S.stops[i], Z = S.stops[j], v = values(A, Z, e);
    const full = v.spin > .995; rate += ((motion && full ? 1 : 0) - rate) * (1 - Math.exp(-dt * 2.5)); if (v.spin < .005) spin = turn = 0; spin += dt * 1.5 * rate; if (full) { spin %= 2 * Math.PI; turn = spin > 2 * Math.PI / 3 ? 2 * Math.PI : 0 } const half = spin - turn;
    const pos = pose(S, A, Z, e, v, S.n === 'turbine' ? half * smooth(0, 1, v.spin) : 0);
    dragX += (toX - dragX) * (1 - Math.exp(-dt * 10)); dragY += (toY - dragY) * (1 - Math.exp(-dt * 10));
    let cam = mixCam(S.cams[i], S.cams[j], e); if (S.wide[i]) cam = mixCam(cam, { ...S.wide[i], yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll, fov: cam.fov }, Math.sin(Math.PI * e) ** 2); L += (lookTo - L) * (1 - Math.exp(-dt * 6)); if (Math.abs(lookTo - L) < .001) L = lookTo; if (!lookTo && L === 0) look = null;
    let c = cam; if (look) c = mixCam(cam, look.cam, ease(L)); c = { ...c, yaw: c.yaw + dragX, pitch: clamp(c.pitch + dragY, -12, 89) };
    const loose = [A, Z].some(s => s.focus && s.move) ? Math.max(A.move ? 1 - e : 0, Z.move ? e : 0) : 0;
    const focusOf = s => b => s.focus && !s.focus.test(b.id) ? 1 : 0, ga = focusOf(A), gz = focusOf(Z), LL = ease(L);
    const xr = mix(+A.xray || 0, +Z.xray || 0, e);
    apply(S, pos, { v, loose, keep: (A.focus || '') + '' + (Z.focus || ''), xray: mix(xr, 1, LL), ghost: (b, k) => { let g = mix(ga(b), gz(b), smooth(.1, .9, e)); if (look) g = mix(g, look.ids.has(k) ? 0 : 1, LL); return g } });
    extras(S, v);
    S.word.material.uniforms.o.value = 1 - smooth(.12, .7, P); S.word.visible = P < .7;
    aim(c, W / H); S.calm.value = smooth(12, 34, c.pitch); dress(S, V(0, 0, .8), 2.1); const sig = [S.n, P, v.spin ? spin : 0, L, intro].join(); if (sig !== S.cast && (pace < .024 || (skip = !skip) || !motion)) { S.cast = sig; renderer.shadowMap.needsUpdate = true } // shadows are redrawn only when something moved
    const r = pick.getBoundingClientRect(); renderer.setClearColor(0, 0); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.clear(); if (r.top > 1) { if (r.top < H) { renderer.setScissor(0, H - r.top, W, r.top); renderer.setScissorTest(true) } renderer.render(scene, camera); renderer.setScissorTest(false) }
    dims(S, A, Z, i, j, f, 1 - LL); if (!G.on) hover(S);
    // The next two machines wait in the picker, each in its own world
    if (r.top < innerHeight) { pick.querySelectorAll('[data-go]').forEach(b => side(b.dataset.go, b.getBoundingClientRect(), pickHot === b ? 1 : 0, dt)); }
    if (motion && !document.hidden) { if (dt < .09) pace += (dt - pace) * .06; slow = pace > .0205 ? slow + 1 : 0; if (slow > 40 && quality > .74 && !G.on && document.hasFocus()) { quality *= .88; slow = -40; resize() } }
    return look !== null || Math.abs(toX - dragX) > .02 || Math.abs(toY - dragY) > .02 || intro < 1 || r.top < innerHeight && Object.values(heat).some(h => h > .001 && h < .999);
  }

  /* The picker */
  let pickHot = null; const heat = {};
  pick.addEventListener('pointerover', e => { pickHot = e.target.closest('button'); run() }); pick.addEventListener('pointerleave', () => { pickHot = null; run() }); pick.addEventListener('focusin', e => { pickHot = e.target.closest('button'); run() }); pick.addEventListener('focusout', () => pickHot = null);
  function pickCam(S, w, h, warm) { const id = [w, h, S.key].map(x => typeof x === 'number' ? Math.round(x) : x).join(); if (S.pc?.id === id) return { ...S.pc.c, d: S.pc.c.d / (1 + .08 * warm) }; const save = [W, H]; W = w; H = h; const c = fit(S.pts, S.pick.cam, phone() ? [.44, -.1, .52, .82] : [0, -.27, .84, .62], S.n === 'turbine' ? 1 : 1.04); [W, H] = save; S.pc = { id, c }; return { ...c, d: c.d / (1 + .08 * warm) } }
  function world(S, box, cam, v, ghost) { // draw one machine into one rectangle of the screen
    const old = cur.group.parent; scene.remove(cur.group, cur.floor); scene.add(S.group, S.floor); const p = pose(S, S.pick, S.pick, 0, v, S.n === 'turbine' ? clock * 1.5 : 0); const h = hot; hot = -1; const l = look; look = null; apply(S, p, { v, loose: 0, keep: '', xray: 0, ghost: () => ghost }); hot = h; look = l; extras(S, v);
    S.word.visible = split?.n === S.n; S.word.material.uniforms.o.value = split ? smooth(.45, 1, split.t) : 0; aim(cam, box.w / box.h); S.calm.value = smooth(12, 34, cam.pitch); dress(S, V(0, 0, .8), 2.1); const sig = 'pick' + (S.n === 'turbine' ? clock : ''); if (S.cast !== sig) { S.cast = sig; renderer.shadowMap.needsUpdate = true } renderer.setScissorTest(true); const y = H - box.y - box.h; renderer.setViewport(box.x, y, box.w, box.h); renderer.setScissor(box.x, y, box.w, box.h); renderer.setClearColor(S.B.paper, 1); renderer.clear(); renderer.render(scene, camera); renderer.setScissorTest(false);
    scene.remove(S.group, S.floor); scene.add(cur.group, cur.floor);
  }
  function side(n, r, warm, dt) { if (!window.MODELS?.[BUILDS[n].model]) { loadModel(n).then(run); return } const S = machine(n); plan(S); heat[n] = (heat[n] || 0) + (warm - (heat[n] || 0)) * (1 - Math.exp(-dt * 5)); const c = pickCam(S, r.width, r.height, heat[n]); c.yaw += heat[n] * 5; S.last = c; world(S, { x: r.left, y: r.top, w: r.width, h: r.height }, c, values(S.pick, S.pick, 0), 0) }
  function drawSplit(dt) { split.t = Math.min(1, split.t + Math.min(dt, .034) / (motion ? 1.6 : .35)); const e = ease(split.t); split.at.forEach(([n, a, z]) => { const S = machine(n), box = { x: mix(a.x, z.x, e), y: mix(a.y, z.y, e), w: Math.max(1, mix(a.w, z.w, e)), h: Math.max(1, mix(a.h, z.h, e)) }; if (box.w < 2 || box.h < 2) return; let c = S.last || pickCam(S, a.w, a.h, 0); const v = values(S.pick, S.pick, 0); if (n === split.n) { c = mixCam(c, S.cams[0], e); Object.assign(v, values(S.pick, S.stops[0], e)) } world(S, box, c, v, 0) }); svg.innerHTML = ''; if (split.t >= 1) { const d = split.done; split = null; d() } return true }
  const expand = n => new Promise(done => { const at = [...pick.children].map(b => { const r = b.getBoundingClientRect(), a = { x: r.left, y: r.top, w: r.width, h: r.height }, me = b.dataset.go === n, before = pick.firstElementChild === b, small = phone(); plan(machine(b.dataset.go)); return [b.dataset.go, a, me ? { x: 0, y: 0, w: W, h: H } : small ? { x: 0, y: before ? 0 : H, w: W, h: 0 } : { x: before ? 0 : W, y: 0, w: 0, h: H }] }); const mine = split = { n, at, t: 0, done }; setTimeout(() => { if (split === mine) { split.t = 1; run() } }, 6000); run() });

  /* Dimensions drawn on the real parts */
  const flat = p => { const q = p.clone().project(camera); return [(q.x + 1) * W / 2, (1 - q.y) * H / 2] };
  function dims(S, A, Z, i, j, f, show) {
    let s = ''; for (const [st, w] of [[A, 1 - smooth(.04, .22, f)], [i === j ? {} : Z, smooth(.8, .97, f)]]) for (const d of st.dims || []) {
      const o = w * show * (intro >= 1 ? 1 : 0); if (o < .02) continue; let m = I4; if (d.on) { const b = S.bodies.find(b => d.on.test(b.id)); m = b.m.clone().multiply(b.inv0) }
      const pt = (p, k) => flat(V(p[0] + d.off[0] * k, p[1] + d.off[1] * k, p[2] + d.off[2] * k).multiplyScalar(.001).applyMatrix4(m)), a = pt(d.a, 1), b = pt(d.b, 1), a0 = pt(d.a, .06), b0 = pt(d.b, .06), a1 = pt(d.a, 1.1), b1 = pt(d.b, 1.1), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, g = ease(o), P2 = (p, q, k) => [mix(q[0], p[0], k), mix(q[1], p[1], k)], c = [mx, my], a2 = P2(a, c, g), b2 = P2(b, c, g), len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
      const tipAt = (p, k) => `<path class="tip" d="M${p[0]} ${p[1]}l${k * (ux * 13) - uy * 4.2} ${k * (uy * 13) + ux * 4.2}l${uy * 8.4} ${-ux * 8.4}z"/>`; const n = v => v.map(x => x.toFixed(1)).join(' ');
      const tx = clamp(mx, 46, W - 52), ty = clamp(my, 84, H - 24); s += `<g opacity="${o.toFixed(2)}"><path d="M${n(a0)}L${n(a1)}M${n(b0)}L${n(b1)}M${n(a2)}L${n(b2)}"/>${tipAt(a2, 1)}${tipAt(b2, -1)}<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}">${d.t} mm</text></g>`;
    }
    // Coloured pins sit on the real sensors; one of each kind carries its name
    for (const [st, w] of [[A, 1 - smooth(.04, .3, f)], [i === j ? {} : Z, smooth(.62, .97, f)]]) for (const k of st.pins || []) {
      const o = w * show; if (o < .02) continue; S.bodies.forEach(b => {
        if (!k.on.test(b.id)) return; const [x, y] = flat(b.box.getCenter(V()).applyMatrix4(b.m)), named = k.tag.test(b.id) && !phone(); s += `<g opacity="${o.toFixed(2)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${phone() ? 9 : 13}" fill="${k.c}" fill-opacity=".22" stroke="${k.c}" stroke-width="2"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${phone() ? 3.5 : 5}" fill="${k.c}"/>${named ? `<text class="pin" x="${(x + 21).toFixed(1)}" y="${y.toFixed(1)}">${k.t}</text>` : ''}</g>`;
      });
    }
    if (svg.innerHTML !== s) svg.innerHTML = s;
  }

  /* Click a part to fly to it */
  const ray = new T.Raycaster(), mouse = { x: 0, y: 0, on: false, moved: false };
  const partAt = (x, y) => { const S = cur; ray.setFromCamera(new T.Vector2(x / W * 2 - 1, 1 - y / H * 2), camera); const hits = ray.intersectObjects(S.bodies.filter(b => b.mesh.visible && b.u.uGhost.value < .5 && b.u.uHide.value < .5).map(b => b.mesh), false); const h = hits.find(h => !S.bodies[h.object.userData.body].clear) || hits[0]; return h ? h.object.userData.body : -1 };
  function hover(S) { if (!mouse.moved) return; mouse.moved = false; const over = mouse.on && !look && !split && scrollY < pickTop - innerHeight * .4 ? partAt(mouse.x, mouse.y) : -1; if (over !== hot) { hot = over; run() } const p = hot >= 0 ? S.B.parts[S.bodies[hot].part] : null; canvas.classList.toggle('part', !!p); tip.style.opacity = p ? 1 : 0; if (p) { tip.textContent = p[1]; tip.style.transform = `translate(${clamp(mouse.x + 16, 0, W - 170)}px,${mouse.y + 20}px)` } }
  function lookCam(ids) {
    const S = cur, pts = []; ids.forEach(i => { const b = S.bodies[i]; for (let c = 0; c < 8; c++) pts.push(V(c & 1 ? b.box.max.x : b.box.min.x, c & 2 ? b.box.max.y : b.box.min.y, c & 4 ? b.box.max.z : b.box.min.z).applyMatrix4(b.m)) });
    const base = mixCam(S.cams[Math.round(P)] || S.cams[0], S.cams[Math.round(P)] || S.cams[0], 0), c = V(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length); if (Math.max(...pts.map(p => p.distanceTo(c))) < .07) for (const s of [-1, 1]) pts.push(c.clone().add(V(.07 * s, 0, 0)), c.clone().add(V(0, .07 * s, 0)), c.clone().add(V(0, 0, .07 * s)));
    return fit(pts, { ...base, pitch: clamp(base.pitch, 8, 60), fov: 26 }, phone() ? [0, .32, .86, .56] : [.3, 0, .62, .8], 1);
  }
  let from = null;
  function openLook(ids, title, text, stop) {
    if (!ids.length) return; toX = dragX = 0; toY = dragY = 0; look = { ids: new Set(ids), stop }; look.cam = lookCam(look.ids); lookTo = 1; L = Math.max(L, .001); from = document.activeElement; body.classList.add('look'); tip.style.opacity = 0; hot = -1;
    card.hidden = false; card.querySelector('h2').textContent = title; card.querySelector('p').textContent = text; const here = cur.stops[Math.round(P)]?.id; $('#why').hidden = !stop || stop === here; $('#why').onclick = () => { close(); goStop(cur.stops.findIndex(s => s.id === stop)) }; $('#back').focus({ preventScroll: true }); measureNow = scrollY; run();
  }
  let measureNow = 0;
  function close(quick) { if (!look && card.hidden) return; lookTo = 0; toX = toY = 0; if (quick) { L = 0; look = null } body.classList.remove('look'); card.hidden = true; from?.isConnected && from.focus?.({ preventScroll: true }); run() }
  $('#back').onclick = () => close();
  addEventListener('keydown', e => { if (!look) return; if (e.key === 'Escape') close(); const k = { ArrowLeft: [14, 0], ArrowRight: [-14, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (k) { e.preventDefault(); toX += k[0]; toY += k[1]; run() } });

  // The page sits on top of the canvas but lets the pointer through, so dragging and clicking reach the machine
  let grab = null;
  canvas.addEventListener('pointerdown', e => { grab = { x: e.clientX, y: e.clientY, a: toX, b: toY, far: 0 }; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId) });
  canvas.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = e.pointerType === 'mouse'; mouse.moved = true; if (grab) { grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y)); if (grab.far > 5) { toX = grab.a - (e.clientX - grab.x) * .3; toY = clamp(grab.b + (e.clientY - grab.y) * .2, -40, 60) } } run() });
  canvas.addEventListener('pointerup', e => { const g = grab; grab = null; if (!g || g.far > 5) return; const k = partAt(e.clientX, e.clientY); if (k < 0) { if (look) close(); return } const b = cur.bodies[k], p = cur.B.parts[b.part]; if (p) openLook([k], p[1], p[2], p[3]) });
  canvas.addEventListener('pointercancel', () => grab = null); canvas.addEventListener('pointerleave', () => { mouse.on = false; mouse.moved = true; run() });

  async function show(n) { const S = machine(n); if (cur) scene.remove(cur.group, cur.floor); cur = S; hot = -1; look = null; L = lookTo = 0; toX = toY = dragX = dragY = 0; slow = -120; scene.add(S.group, S.floor); if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize(); plan(S); draw(.001) }
  resize(); await show(first); if (firstStop) { jump(marks[firstStop].a); P = was = firstStop } else if (toPick && pick.children.length) { measure(); jump(pickTop); P = was = goal() } body.classList.add('ready'); fade(false);
  view = {
    draw, resize: () => { resize() }, close,
    // Something on screen moves by itself, so keep drawing; otherwise the page rests and costs nothing
    live() { if (!motion || !cur) return split || intro < 1; if (split || intro < 1 || look) return true; return pick.getBoundingClientRect().top > 1 || !!pick.querySelector('[data-go]') }, show: async (n, soft) => { rate = 1; if (soft) spin = (clock * 1.5) % (2 * Math.PI); await show(n) }, expand,
    scrolled() { if (look && Math.abs(scrollY - measureNow) > 60) close(); if (Math.abs(goal() - Math.round(goal())) > .25) toX = toY = 0; mouse.moved = true },
    lookAtStop(id) { const s = cur.stops.find(s => s.id === id), p = cur.B.parts.find(p => p[3] === id); openLook(cur.bodies.map((b, i) => (s.closer || s.focus).test(b.id) ? i : -1).filter(i => i >= 0), s.name, s.lead, id) }
  };
  window.still = (p, opt = {}) => { motion = false; motionBtn.innerHTML = 'Play<span> motion</span>'; clock = opt.clock ?? 3; intro = 1; const i = Math.floor(p), m = marks[i], f = p - i; jump(m.a + m.h * f); G.free = 1e12; G.k = Math.round(p); P = was = goal(); tick(performance.now()); return P }; // for checking one moment
  window.stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, quality, dpr: renderer.getPixelRatio(), P, u: G.u, k: G.k, cam: camera.position.toArray(), at: id => cur?.bodies.find(b => b.id === id)?.m.elements.slice(), split: split?.t ?? null });
  run();
  setTimeout(() => pick.querySelectorAll('img').forEach(i => { i.loading = 'eager'; i.decode().catch(() => { }) }), 1200); // the project pictures, before anyone gets there
  // Prepare the other two machines while the visitor reads, a little at a time
  setTimeout(async () => { for (const n of ORDER) if (n !== name) { await loadModel(n); const G = []; let t = performance.now(); for (const s of MODELS[BUILDS[n].model].shapes) { G.push(geometry(s)); if (performance.now() - t > 5) { await new Promise(r => setTimeout(r, 12)); t = performance.now() } } geos[n] = G; machine(n); await new Promise(r => setTimeout(r, 600)); warm.push(n); run() } }, 1500);
}
start().catch(e => { console.error(e); body.classList.remove('swap'); body.classList.add('flat', 'ready'); measure() });
