import { createHairEngine, webgl2Supported } from './engine/index.js';
import { lookParams, TEXTURES } from './data/looks.js';
import { applySubstances } from './data/substances.js';
import { createOilPractice } from './practice/oil.js';
import { createSerumPractice } from './practice/serum.js';
import {
  composeRitual, PRODUCTS, CONCERNS, KINDS, DROPS, WHERE_LABELS, WHEN_LABELS,
  SHADE_LABELS, PATTERN_LABELS, TEXTURE_LABELS, STATE_LABELS,
} from './content.js';

// Three views share one page:
//   client:  accueil → shade → pattern → texture → concern → habits → sent (brief to send)
//   stylist: opens the brief link, builds the routine, sends a routine link back
//   client:  opens the routine link → routine (the stylist's routine) → finish (try the oil)
//            or serum (practise the scalp serum), offered only when the stylist prescribed them

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app'), panel = $('#panel'), live = $('#live');
const ORDER = ['accueil', 'shade', 'pattern', 'texture', 'concern', 'habits', 'sent', 'stylist', 'routine', 'finish', 'serum'];
const PROGRESS = { shade: 0, pattern: 1, texture: 2, concern: 3, habits: 4 };
const TIME_LABELS = { 5: 'Under 5 minutes', 15: '5 to 15 minutes', 30: 'Over 15 minutes' };
const HEAT_LABELS = { rarely: 'Rarely', weekly: 'Weekly', daily: 'Daily' };

const state = {
  shade: 'brunette', state: 'natural', pattern: 'wavy', texture: 'medium', concern: null,
  time: '15', heat: 'weekly', current: '', note: '', day: 0,
  routine: [], stylistName: '', stylistNote: '',
};
let scene = 'accueil';

// ---------- hair (with a static fallback) ----------
const canvas = $('#hair');
let hair;
try {
  if (!webgl2Supported()) throw new Error('no webgl2');
  const q = new URLSearchParams(location.search);
  hair = createHairEngine(canvas, { tier: q.has('tier') ? Number(q.get('tier')) : undefined, maxFrames: Number(q.get('frames')) || 0 });
  applySubstances(hair);
} catch {
  app.classList.add('static');
  canvas.remove();
  $('#hint').remove();
  const img = document.createElement('img');
  img.className = 'poster'; img.alt = ''; img.src = 'assets/poster.webp';
  $('#stage').prepend(img);
  const noop = () => {};
  hair = {
    setFrame: noop, setLook: noop, setView: noop, setMode: noop, swish: noop, autoApply: noop, on: () => noop,
    setSubstance: noop, setBrush: noop, loadBrush: noop, fill: noop, clear: noop, read: () => 0, lengthPoints: 1, brush: { channel: 'oil', supply: 0 },
    setPartings: noop, partings: [], pickScalp: () => ({ kind: 'none' }), depositScalp: () => 0, clearScalp: noop, scalpTotal: () => 0, scalpPlaced: 0,
  };
}
const oil = createOilPractice(hair, { capacity: () => TEXTURES[state.texture].capacity });
const serum = createSerumPractice(hair, canvas || document.createElement('canvas'), { doses: PRODUCTS.genesisSerum.doses });

// The app describes hair (shade, pattern, goal, treated, day three, oil step, comparing).
// lookParams() turns that into the engine's numeric look.
const lookState = { shade: state.shade, pattern: state.pattern, texture: state.texture, concern: null, treated: false, age: 0, apply: false, comparing: false };
function updateLook(patch = {}, instant) {
  Object.assign(lookState, patch);
  hair.setLook(lookParams(lookState), instant ? { instant } : undefined);
}
function setMode(m) { hair.setMode(m); updateLook({ apply: m === 'apply' }); }
window.strandLab = { hair, oil, state, get briefURL() { return briefURL(); }, get routineURL() { return routineURL(); } };

// The visible height of the hair area comes from CSS (--stage-h). The renderer frames the hair
// inside it and eases between values, so the canvas never resizes when the screen changes.
function syncFrame() {
  const v = parseFloat(getComputedStyle(app).getPropertyValue('--stage-h'));
  hair.setFrame(Number.isFinite(v) ? Math.min(1, v / 100) : 1);
}
matchMedia('(max-width: 860px)').addEventListener('change', syncFrame);

const lookFromState = () => ({ shade: state.shade, pattern: state.pattern, texture: state.texture, concern: state.concern });

const hint = $('#hint');
let lightLearned = false;
const retireHint = () => { lightLearned = true; if (hint && (scene === 'accueil' || scene === 'shade')) hint.dataset.hidden = 'true'; };
function setHint(text) {
  if (!hint) return;
  if (!text) { hint.dataset.hidden = 'true'; return; }
  hint.textContent = text; hint.dataset.hidden = 'false';
}
canvas?.addEventListener('pointerdown', retireHint, { once: true });
canvas?.addEventListener('pointermove', () => setTimeout(retireHint, 2500), { once: true });

// ---------- goals list ----------
const wishes = $('#f-concern');
for (const [key, c] of Object.entries(CONCERNS)) {
  const label = document.createElement('label');
  label.className = 'choice wish';
  label.innerHTML = `<input type="radio" name="concern" value="${key}"><span class="face"><span class="name">${c.label}</span><span class="desc">${c.line}</span><span class="tick" aria-hidden="true"></span></span>`;
  wishes.append(label);
}

// ---------- inputs → state → hair ----------
panel.addEventListener('change', (e) => {
  const { name, value } = e.target;
  if (!name || !(name in state)) return;
  state[name] = name === 'day' ? Number(value) : value;
  if (name === 'day') { updateLook({ age: state.day }); advise(oil.coverage()); return; }
  if (name === 'time' || name === 'heat') return;
  updateLook(lookFromState());
  if (name === 'concern') $('#to-habits').disabled = false;
  if (name === 'pattern' || name === 'texture') hair.swish();
});
$('#current').addEventListener('input', (e) => { state.current = e.target.value.slice(0, 120); });
$('#note').addEventListener('input', (e) => { state.note = e.target.value.slice(0, 280); });
$('#stylist-name').addEventListener('input', (e) => { state.stylistName = e.target.value.slice(0, 40); });
$('#stylist-note').addEventListener('input', (e) => { state.stylistNote = e.target.value.slice(0, 400); });

// ---------- scenes ----------
function go(next, { push = true } = {}) {
  if (!ORDER.includes(next) || next === scene) return;
  const prev = scene; scene = next;
  if (prev === 'serum') serum.stop();
  for (const s of $$('.scene')) {
    const on = s.dataset.scene === next;
    s.hidden = !on;
    s.classList.toggle('enter', on);
  }
  app.dataset.scene = next;
  syncFrame();
  panel.scrollTop = 0;
  const p = PROGRESS[next];
  $$('#progress li').forEach((li, i) => {
    if (i === p) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    li.dataset.state = p !== undefined && i < p ? 'done' : '';
  });
  setHint(next === 'accueil' || next === 'shade' ? (lightLearned ? '' : 'Move your finger over the hair to move the light') : next === 'finish' ? 'Drag down through the lengths' : next === 'serum' ? 'Drag along the parting' : '');
  enter[next]?.(prev);
  $(`.scene[data-scene="${next}"] h1, .scene[data-scene="${next}"] h2`)?.focus({ preventScroll: true });
  if (push) history.pushState({ scene: next }, '', `${location.search}#${next}`);
}

const enter = {
  accueil() { hair.setView('portrait'); setMode('light'); },
  shade() { hair.setView('portrait'); setMode('light'); },
  pattern() { hair.setView('portrait'); },
  texture() { hair.setView('lengths'); },
  concern() { hair.setView('portrait'); updateLook({ treated: false, age: 0 }); },
  habits() { hair.setView('portrait'); },
  sent() { setMode('light'); hair.setView('portrait'); renderSummary($('#brief')); },
  stylist() {
    setMode('light'); hair.setView('portrait'); updateLook({ ...lookFromState(), treated: false });
    if (!state.routine.length) state.routine = composeRitual(state).map((s) => s.id);
    renderSummary($('#stylist-brief'), { forStylist: true });
    renderEditor();
  },
  routine() { setMode('light'); hair.setView('portrait'); updateLook({ treated: true }); renderRitual(); },
  finish() {
    // The oil step starts from the untreated hair so the oil's effect is the visible change.
    setMode('apply'); hair.setView('lengths'); updateLook({ treated: false, age: state.day });
    resetOil();
  },
  serum() {
    // Dry hair, untreated, seen from above with one parting open.
    updateLook({ treated: false, age: 0 });
    const p = PRODUCTS.genesisSerum;
    $('#serum-label').innerHTML = `The label says: ${esc(p.amount)}. ${esc(p.how)} <a href="${p.url}" target="_blank" rel="noopener">kerastase.com.au</a>`;
    $('#doses-total').textContent = String(p.doses);
    serum.start();
  },
};

panel.addEventListener('click', (e) => {
  const t = e.target.closest('[data-go], [data-back]');
  if (!t) return;
  if (t.matches('[data-back]')) { history.state ? history.back() : go(ORDER[Math.max(0, ORDER.indexOf(scene) - 1)]); return; }
  go(t.dataset.go);
});
window.addEventListener('popstate', (e) => go(e.state?.scene || 'accueil', { push: false }));

// ---------- links: client → stylist (brief) and stylist → client (routine) ----------
function briefParams() {
  const p = { v: 'brief', shade: state.shade, c: state.state, fall: state.pattern, feel: state.texture, wish: state.concern || '', time: state.time, heat: state.heat };
  if (state.current) p.cur = state.current;
  if (state.note) p.note = state.note;
  return p;
}
const linkFor = (params) => { const u = new URL(location.href); u.hash = ''; u.search = new URLSearchParams(params).toString(); return u.toString(); };
const briefURL = () => linkFor(briefParams());
function routineURL() {
  const p = { ...briefParams(), v: 'routine', r: state.routine.join(',') };
  if (state.stylistName) p.sn = state.stylistName;
  if (state.stylistNote) p.sm = state.stylistNote;
  return linkFor(p);
}

// ---------- summary card (client's view and stylist's view) ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
function renderSummary(el, { forStylist = false } = {}) {
  const c = state.concern ? CONCERNS[state.concern] : null;
  el.innerHTML = `
    <div class="carte-head"><span class="brand">Strand Lab</span><span class="kind">${forStylist ? 'From your client' : 'Hair summary'}</span></div>
    <dl>
      <dt>Colour</dt><dd>${SHADE_LABELS[state.shade]}${state.state !== 'natural' ? `, ${STATE_LABELS[state.state].toLowerCase()}` : ''}</dd>
      <dt>Pattern</dt><dd>${PATTERN_LABELS[state.pattern]}</dd>
      <dt>Thickness</dt><dd>${TEXTURE_LABELS[state.texture]}</dd>
      <dt>Goal</dt><dd>${c ? `${c.label}: ${c.line.toLowerCase()}` : 'Not given'}</dd>
      <dt>Mornings</dt><dd>${TIME_LABELS[state.time] || ''}</dd>
      <dt>Heat styling</dt><dd>${HEAT_LABELS[state.heat] || ''}</dd>
      ${state.current ? `<dt>Uses now</dt><dd>${esc(state.current)}</dd>` : ''}
    </dl>
    ${state.note ? `<p class="note">Note: ${esc(state.note)}</p>` : ''}`;
}

// ---------- stylist: routine editor ----------
const addSelect = $('#add-product');
{
  const byKind = {};
  for (const [id, p] of Object.entries(PRODUCTS)) (byKind[p.kind] ||= []).push([id, p]);
  addSelect.innerHTML = '<option value="">Choose a product to add</option>' + Object.entries(byKind).map(([k, items]) =>
    `<optgroup label="${KINDS[k].label}">${items.map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
}
function renderEditor() {
  const list = $('#editor');
  if (!state.routine.length) { list.innerHTML = '<li class="empty">No steps yet. Add a product below.</li>'; return; }
  list.innerHTML = state.routine.map((id, i) => {
    const p = PRODUCTS[id];
    return `<li data-i="${i}">
      <span class="what"><span>Step ${i + 1} · ${KINDS[p.kind].label}</span><b>${esc(p.name)}</b></span>
      <span class="ctrls">
        <button type="button" data-act="up" aria-label="Move ${esc(p.name)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" data-act="down" aria-label="Move ${esc(p.name)} down" ${i === state.routine.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" data-act="remove" aria-label="Remove ${esc(p.name)}">✕</button>
      </span></li>`;
  }).join('');
}
$('#editor').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const i = Number(b.closest('li').dataset.i), r = state.routine;
  if (b.dataset.act === 'remove') { live.textContent = `Removed ${PRODUCTS[r[i]].name}.`; r.splice(i, 1); }
  if (b.dataset.act === 'up' && i > 0) [r[i - 1], r[i]] = [r[i], r[i - 1]];
  if (b.dataset.act === 'down' && i < r.length - 1) [r[i + 1], r[i]] = [r[i], r[i + 1]];
  renderEditor();
});
$('#add').addEventListener('click', () => {
  const id = addSelect.value; if (!id) return;
  if (!state.routine.includes(id)) { state.routine.push(id); live.textContent = `Added ${PRODUCTS[id].name}.`; }
  addSelect.value = ''; renderEditor();
});

// ---------- client: the routine from the stylist ----------
function zoneSVG(where) {
  const scalpOn = where === 'scalp' || where === 'all' ? 'on' : '';
  const lengthsOn = where === 'lengths' || where === 'ends' ? 'on' : '';
  return `<svg class="zone" viewBox="0 0 64 76" aria-hidden="true">
    <path class="hair-shape" d="M32 4c15 0 24 11 24 26v34c0 6-6 9-24 9S8 70 8 64V30C8 15 17 4 32 4z"/>
    <path class="${scalpOn}" d="M32 4c15 0 24 11 24 22H8C8 15 17 4 32 4z" opacity=".9"/>
    <path class="${lengthsOn}" d="M8 44h48v8H8z" opacity="${where === 'lengths' ? '.55' : '.35'}"/>
    <path class="${lengthsOn}" d="M8 52h48v12c0 6-6 9-24 9S8 70 8 64z" opacity=".9"/>
  </svg>`;
}

let current = 0;
function renderRitual() {
  const who = state.stylistName ? state.stylistName : 'your stylist';
  $('#t-routine').textContent = `Your routine from ${who}`;
  $('#profile').textContent = `${SHADE_LABELS[state.shade]}, ${PATTERN_LABELS[state.pattern].toLowerCase()}, ${TEXTURE_LABELS[state.texture].toLowerCase()} hair.${state.concern ? ` Goal: ${CONCERNS[state.concern].label.toLowerCase()}.` : ''}`;
  const msg = $('#stylist-message');
  msg.hidden = !state.stylistNote;
  msg.innerHTML = state.stylistNote ? `<b>Note from ${esc(who)}</b>${esc(state.stylistNote)}` : '';
  const steps = state.routine.map((id) => ({ id, ...PRODUCTS[id] }));
  const list = $('#steps'), dots = $('#dots');
  list.innerHTML = ''; dots.innerHTML = '';
  steps.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'step'; li.dataset.kind = s.kind;
    const meta = [
      ['Where', WHERE_LABELS[s.where]], ['When', WHEN_LABELS[s.when]],
      s.amount && ['Amount', s.amount], s.leave && ['Leave', s.leave], s.freq && ['How often', s.freq],
    ].filter(Boolean).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    li.innerHTML = `
      <div class="step-top"><p class="step-kind"><span class="num">Step ${i + 1}</span> · ${KINDS[s.kind].label}</p>${zoneSVG(s.where)}</div>
      <h3><a href="${s.url}" target="_blank" rel="noopener">${esc(s.name)}</a></h3>
      ${s.for ? `<p class="for">For ${s.for}</p>` : ''}
      <dl class="meta">${meta}</dl>
      <p class="how">${s.how || 'Follow the directions on the label.'}</p>`;
    list.append(li);
    dots.append(document.createElement('span'));
  });
  $('#to-finish').hidden = !state.routine.includes('elixir');
  $('#to-serum').hidden = !state.routine.includes('genesisSerum');
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting && en.intersectionRatio > 0.6) {
      const i = [...list.children].indexOf(en.target);
      current = i;
      [...dots.children].forEach((d, j) => { d.dataset.on = String(j === i); });
      $('#prev').disabled = i === 0; $('#next').disabled = i === steps.length - 1;
      const s = steps[i];
      hair.setView(s.where === 'scalp' || s.where === 'all' ? 'portrait' : 'lengths');
    }
  }, { root: list, threshold: [0.6] });
  [...list.children].forEach((c) => io.observe(c));
  if (dots.firstChild) dots.firstChild.dataset.on = 'true';
  current = 0; $('#prev').disabled = true; $('#next').disabled = steps.length < 2;
  live.textContent = `Your routine has ${steps.length} steps.`;
}
const scrollToStep = (d) => {
  const list = $('#steps'), items = [...list.children];
  if (!items.length) return;
  const i = Math.max(0, Math.min(items.length - 1, current + d));
  list.scrollTo({ left: items[i].offsetLeft - list.firstElementChild.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
$('#prev').addEventListener('click', () => scrollToStep(-1));
$('#next').addEventListener('click', () => scrollToStep(1));

// ---------- finish: dispense and work the oil through ----------
const dropBtn = $('#drop');
let swished = false;
function resetOil() {
  swished = false;
  oil.clear();
  $('#drops').textContent = '0';
  const rec = DROPS[state.texture];
  $('#rec').textContent = `${rec} ${rec === 1 ? 'drop' : 'drops'} recommended for ${TEXTURE_LABELS[state.texture].toLowerCase()} hair`;
  const toPct = (v) => Math.min(100, (v / 2) * 100);
  const ideal = $('#ideal'); ideal.style.left = `${toPct(0.6)}%`; ideal.style.width = `${toPct(1.2) - toPct(0.6)}%`;
  advise(oil.coverage());
}
function dispense() {
  // One press of the pump = one drop. Capped at four so the overdose is demonstrable but bounded.
  if (oil.coverage().drops >= 4) return;
  oil.dispense(1);
  navigator.vibrate?.(10);
  dropBtn.dataset.dispensed = 'false'; void dropBtn.offsetWidth; dropBtn.dataset.dispensed = 'true';
}
dropBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); dropBtn.dataset.pressed = 'true'; dispense(); });
const release = () => { dropBtn.dataset.pressed = 'false'; };
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) dropBtn.addEventListener(ev, release);
dropBtn.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); dropBtn.dataset.pressed = 'true'; dispense(); } });
dropBtn.addEventListener('keyup', release);

const cmp = $('#compare');
// Snaps rather than tweens, so the difference reads.
const cmpOn = (e) => { e.preventDefault(); updateLook({ comparing: true }, ['channelScale']); cmp.textContent = 'Showing without oil'; };
const cmpOff = () => { updateLook({ comparing: false }, ['channelScale']); cmp.textContent = 'Hold to see without oil'; };
cmp.addEventListener('pointerdown', cmpOn);
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) cmp.addEventListener(ev, cmpOff);
cmp.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) cmpOn(e); });
cmp.addEventListener('keyup', cmpOff);
$('#auto').addEventListener('click', () => {
  const c = oil.coverage();
  const want = DROPS[state.texture];
  if (c.drops < want && c.supply < 0.2) for (let i = c.drops; i < want; i++) oil.dispense(1);
  hair.autoApply();
});
$('#reset').addEventListener('click', resetOil);

oil.on(advise);
function advise(c) {
  $('#drops').textContent = String(c.drops);
  const pct = (v) => `${Math.min(100, (v / 2) * 100)}%`;
  $('#m-len').style.left = pct(c.lengths);
  $('#m-root').style.left = pct(c.roots * 1.6);
  const steps = $$('#instructions li');
  const set = (i) => steps.forEach((li, j) => { li.dataset.done = String(j < i); li.dataset.now = String(j === i); });
  const adv = $('#advice');
  let msg, tone = '';
  const fine = state.texture === 'fine';
  if (c.drops === 0) { msg = 'Press the pump to put a drop of oil in your palm.'; set(0); }
  else if (c.roots > 0.35) { msg = 'Oil is reaching the roots, which makes hair look greasy. Keep to the mid-lengths and ends.'; tone = 'warn'; set(2); }
  else if (c.lengths > 1.3) { msg = fine ? 'This is more oil than fine hair can absorb. It will look flat and heavy.' : 'This is a lot of oil. The hair will start to look weighed down.'; tone = 'warn'; set(2); }
  else if (c.lengths > 0.6) { msg = state.day ? 'By day three the hair is still smooth, with less shine.' : 'This is about the right amount for your hair. Hold the compare button to see the difference.'; set(3); if (!swished) { swished = true; hair.swish(); } }
  else if (c.lengths > 0.2) { msg = c.supply > 0.05 ? 'Some shine so far. Keep working it towards the ends.' : 'Some shine so far. Add another drop for more.'; set(1); }
  else { msg = 'Now drag down through the lengths of the hair.'; set(1); }
  if (adv.textContent !== msg) { adv.textContent = msg; adv.dataset.tone = tone; }
}

// ---------- serum: one parting at a time, one dose per section ----------
$('#fill').addEventListener('click', () => { if (!serum.fill()) adviseSerum(serum.coverage(), true); else navigator.vibrate?.(10); });
$('#serum-auto').addEventListener('click', () => serum.autoApply());
$('#serum-reset').addEventListener('click', () => serum.start());
serum.on((c) => adviseSerum(c));
function adviseSerum(c, refused = false) {
  $('#doses').textContent = String(c.filled);
  $('#fill').disabled = c.filled >= c.doses || c.loaded > 0 || c.busy;
  const steps = $$('#serum-steps li');
  const set = (i) => steps.forEach((li, j) => { li.dataset.done = String(j < i); li.dataset.now = String(j === i); });
  let msg, tone = '';
  if (c.done) { msg = `All ${c.doses} doses are on the scalp, section by section. The label says not to rinse.`; set(3); }
  else if (refused) { msg = `The label says ${c.doses} doses. Place the one in the pipette first.`; }
  else if (c.last === 'hair') { msg = 'That was on the hair. The serum goes on the scalp, so place it in the parting.'; tone = 'warn'; set(1); }
  else if (c.last === 'off') { msg = 'Touch the parting on the head to place the serum.'; set(1); }
  else if (c.last === 'empty') { msg = 'Fill the pipette first.'; set(0); }
  else if (c.loaded > 0) { msg = c.loaded > 0.95 ? 'Now drag along the parting to place the dose.' : 'Keep going along the parting until the pipette is empty.'; set(1); }
  else if (c.filled > 0) { msg = `Dose ${c.filled} is on. The parting is moving to the next section. Fill the pipette again.`; set(2); }
  else { msg = 'Fill the pipette to begin.'; set(0); }
  const adv = $('#serum-advice');
  if (adv.textContent !== msg) { adv.textContent = msg; adv.dataset.tone = tone; }
}

// ---------- sharing ----------
async function share(url, title, text) {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch { /* dismissed */ } }
  await copy(url);
}
async function copy(url, btn) {
  try { await navigator.clipboard.writeText(url); live.textContent = 'Link copied.'; if (btn) flash(btn, 'Copied'); }
  catch { prompt('Copy this link:', url); }
}
function flash(btn, text) { const t = btn.textContent; btn.textContent = text; setTimeout(() => { btn.textContent = t; }, 1600); }

$('#share').addEventListener('click', () => share(briefURL(), 'My hair summary', 'My hair summary from Strand Lab, for my next appointment.'));
$('#copy').addEventListener('click', (e) => copy(briefURL(), e.currentTarget));
$('#send-routine').addEventListener('click', () => share(routineURL(), 'Your hair routine', `Your hair routine${state.stylistName ? ` from ${state.stylistName}` : ''}.`));
$('#copy-routine').addEventListener('click', (e) => copy(routineURL(), e.currentTarget));
// Demo shortcuts so one person can see both sides without sending anything.
$('#to-stylist').addEventListener('click', () => { state.routine = []; go('stylist'); });
$('#to-client').addEventListener('click', () => go('routine'));
$('#again').addEventListener('click', () => {
  history.replaceState(null, '', location.pathname);
  Object.assign(state, { concern: null, note: '', current: '', routine: [], stylistName: '', stylistNote: '' });
  $$('input[name="concern"]').forEach((i) => { i.checked = false; });
  for (const id of ['note', 'current', 'stylist-name', 'stylist-note']) $(`#${id}`).value = '';
  $('#to-habits').disabled = true;
  updateLook({ ...lookFromState(), treated: false, age: 0 }); oil.clear();
  go('shade');
});

// ---------- boot ----------
function boot() {
  const q = new URLSearchParams(location.search);
  const view = q.get('v');
  if ((view === 'brief' || view === 'routine') && CONCERNS[q.get('wish')]) {
    const pick = (k, allowed, fallback) => (allowed.includes(q.get(k)) ? q.get(k) : fallback);
    state.shade = pick('shade', Object.keys(SHADE_LABELS), 'brunette');
    state.state = pick('c', Object.keys(STATE_LABELS), 'natural');
    state.pattern = pick('fall', Object.keys(PATTERN_LABELS), 'wavy');
    state.texture = pick('feel', Object.keys(TEXTURE_LABELS), 'medium');
    state.time = pick('time', Object.keys(TIME_LABELS), '15');
    state.heat = pick('heat', Object.keys(HEAT_LABELS), 'weekly');
    state.concern = q.get('wish');
    state.current = (q.get('cur') || '').slice(0, 120);
    state.note = (q.get('note') || '').slice(0, 280);
    if (view === 'routine') {
      state.routine = (q.get('r') || '').split(',').filter((id) => PRODUCTS[id]);
      state.stylistName = (q.get('sn') || '').slice(0, 40);
      state.stylistNote = (q.get('sm') || '').slice(0, 400);
    }
  }
  for (const [k, v] of Object.entries(state)) {
    const el = $(`input[name="${k}"][value="${v}"]`); if (el) el.checked = true;
  }
  $('#note').value = state.note; $('#current').value = state.current;
  if (state.concern) $('#to-habits').disabled = false;
  updateLook(lookFromState());
  syncFrame();
  history.replaceState({ scene: 'accueil' }, '', location.pathname + location.search);
  if (view === 'brief' && state.concern) go('stylist');
  else if (view === 'routine' && state.concern) go('routine');
  else $$('.scene[data-scene="accueil"]').forEach((s) => s.classList.add('enter'));
}
boot();
