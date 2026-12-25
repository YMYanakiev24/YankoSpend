import { CATEGORIES, SHAPES, COLORS, CURRENCIES, KINDS, parseAmount, toInput, balance, range, shift, dayKey, periodKey, summary, dueRecaps, clean } from './logic.js';
import { art, SHAPE_NAMES } from './shapes.js';

const KEY = 'yankospend';
const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view'), sheet = $('#sheet'), toastBox = $('#toast');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const fresh = () => ({
  app: 'YankoSpend', currency: 'EUR', ready: false, seen: {}, entries: [],
  buttons: [{ id: 'redbull', name: 'Red Bull', price: 150, cat: 'drinks', shape: 'can', color: '#3E7BFF' }],
});

/* ---------- saving ---------- */
let blocked = false; // set when stored data can't be read, so it is never overwritten
function load() {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return fresh();
    const data = clean(JSON.parse(text));
    if (data) return data;
    localStorage.setItem(`${KEY}-damaged`, text);
  } catch (err) {
    console.error(err);
    blocked = true;
  }
  return fresh();
}
let state = load();
function save() {
  if (blocked) return toast('This browser is blocking storage, so changes will not be kept.');
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('Not saved: this phone is out of storage space.'); }
}
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });

/* ---------- words and numbers ---------- */
let fmt;
const money = (cents) => {
  if (!fmt || fmt.cur !== state.currency) {
    fmt = new Intl.NumberFormat('en-GB', { style: 'currency', currency: state.currency, currencyDisplay: 'narrowSymbol' });
    fmt.cur = state.currency;
  }
  return fmt.format(cents / 100).replace('-', '\u2212');
};
const date = (d, o) => new Date(d).toLocaleDateString('en-GB', o);
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
function periodName(kind, when) {
  const same = (n) => periodKey(kind, when) === periodKey(kind, shift(kind, Date.now(), n));
  if (kind === 'day') return same(0) ? 'Today' : same(-1) ? 'Yesterday' : date(when, { weekday: 'long', day: 'numeric', month: 'long' });
  if (same(0)) return `This ${kind}`;
  if (same(-1)) return `Last ${kind}`;
  return periodDates(kind, when);
}
function periodDates(kind, when) {
  const [a, b] = range(kind, when);
  if (kind === 'day') return date(a, { weekday: 'long', day: 'numeric', month: 'long' });
  if (kind === 'week') return `${date(a, { day: 'numeric', month: 'short' })} to ${date(shift('day', b, -1), { day: 'numeric', month: 'short' })}`;
  if (kind === 'month') return date(a, { month: 'long', year: 'numeric' });
  return String(a.getFullYear());
}

/* ---------- screens ---------- */
let tab = 'machine', editing = false, last = null;
let kind = 'day', at = Date.now(), by = 'things', bar = null, shown = 60, query = '';

function render() {
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  view.className = tab;
  view.innerHTML = { machine, stats, history }[tab]();
}

const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (tab === 'machine') render(); });
addEventListener('appinstalled', () => { installEvent = null; render(); });
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function machine() {
  const today = summary(state.entries, 'day', Date.now());
  const evening = new Date().getHours() >= 20 && today.total > 0;
  const slots = state.buttons.map((b) => `
    <button class="slot" data-act="${editing ? 'edit-button' : 'buy'}" data-id="${esc(b.id)}" aria-label="${editing ? 'Edit' : 'Buy'} ${esc(b.name)}, ${money(b.price)}">
      <span class="stand">${art(b.shape, b.color)}</span>
      <span class="tag"><span class="tag-name">${esc(b.name)}</span><span class="tag-price">${editing ? 'Edit' : money(b.price)}</span></span>
    </button>`).join('');
  return `
  ${installed() ? '' : `<button class="install" data-act="install"><strong>Put YankoSpend on your phone</strong><span>${installEvent ? 'Install it now' : 'See how'}</span></button>`}
  ${evening ? `<button class="install evening" data-act="recap-today"><strong>Today's receipt is ready</strong><span>Open it</span></button>` : ''}
  <section class="cabinet">
    <div class="display">
      <p>You have</p>
      <button class="coin" data-act="money">Add money</button>
      <output style="--n:${money(balance(state.entries)).length}">${money(balance(state.entries))}</output>
    </div>
    <div class="glass${editing ? ' is-editing' : ''}">
      ${slots}
      <button class="slot empty" data-act="new-button"><span class="stand"><span class="plus" aria-hidden="true"></span></span><span class="tag"><span class="tag-name">New button</span></span></button>
    </div>
    <div class="keys">
      <button class="key main" data-act="other">Buy something else</button>
      ${state.buttons.length ? `<button class="key" data-act="toggle-edit" aria-pressed="${editing}">${editing ? 'Done' : 'Edit buttons'}</button>` : ''}
    </div>
  </section>
  <div class="tray" id="tray">${tray()}</div>
  <section class="paper today">
    <h2>Today</h2>
    ${today.count ? rows(today.list.sort((a, b) => b.ts - a.ts)) + totalRow('Spent today', today.total) : '<p class="hint">Nothing bought yet. Tap a product when you buy it.</p>'}
  </section>`;
}
function tray() {
  const e = last && state.entries.find((x) => x.id === last);
  if (!e) return '<p>What you buy drops here</p>';
  return `<span class="landed">${art(e.shape, e.color)}</span><p><strong>${esc(e.name)}</strong> ${money(e.amount)}</p><button class="key" data-act="undo">Undo</button>`;
}
const totalRow = (label, cents) => `<div class="total"><span>${label}</span><span>${money(cents)}</span></div>`;
const rows = (list) => `<ul class="rows">${list.map((e) => `
  <li><button data-act="edit-entry" data-id="${esc(e.id)}">
    ${e.type === 'spend' ? art(e.shape, e.color) : '<span class="coin-dot" aria-hidden="true"></span>'}
    <span class="who">${esc(e.name)}<small>${new Date(e.ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small></span>
    <span class="amt${e.type === 'spend' ? '' : ' in'}">${e.type === 'spend' ? money(e.amount) : (e.amount < 0 ? '' : '+') + money(e.amount)}</span>
  </button></li>`).join('')}</ul>`;

function stats() {
  const s = summary(state.entries, kind, at);
  const isNow = periodKey(kind, at) === periodKey(kind, Date.now());
  const list = by === 'things' ? s.things : s.categories;
  const top = list[0];
  const hint = periodName(kind, at) === periodDates(kind, at) ? '' : `<small>${periodDates(kind, at)}</small>`;
  return `
  <div class="switch" role="group" aria-label="Period">${KINDS.map((k) => `<button data-act="kind" data-kind="${k}" aria-pressed="${k === kind}">${cap(k)}</button>`).join('')}</div>
  <div class="pager">
    <button class="round" data-act="prev" aria-label="Earlier"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
    <h2>${periodName(kind, at)}${hint}</h2>
    <button class="round" data-act="next" aria-label="Later" ${isNow ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
  </div>
  ${!top ? `<section class="paper"><p class="hint">Nothing bought ${isNow ? 'yet' : 'here'}. ${isNow ? 'Your biggest spending shows up after the first purchase.' : ''}</p></section>` : `
  <section class="winner">
    ${art(top.shape, top.color, 'big')}
    <div><p>You spent the most on</p><h3>${esc(top.name)}</h3><p class="win-sum">${money(top.total)}</p><p>Bought ${times(top.count)}. That is ${Math.round((top.total / s.total) * 100)}% of your spending.</p></div>
  </section>
  <section class="paper">
    <div class="switch small" role="group" aria-label="Group by"><button data-act="by" data-by="things" aria-pressed="${by === 'things'}">Things</button><button data-act="by" data-by="categories" aria-pressed="${by === 'categories'}">Categories</button></div>
    <ol class="ranks">${list.slice(0, 12).map((g) => `
      <li>${art(g.shape, g.color)}<div><p><span>${esc(g.name)} <small>${g.count}×</small></span><span>${money(g.total)}</span></p><i style="width:${Math.max(2, (g.total / top.total) * 100)}%"></i></div></li>`).join('')}</ol>
    ${list.length > 12 ? `<p class="hint">And ${list.length - 12} more, ${money(list.slice(12).reduce((t, g) => t + g.total, 0))} together.</p>` : ''}
    ${totalRow('Total', s.total)}
    <p class="hint">${kind === 'day' ? '' : `About ${money(s.perDay)} a day. `}${s.previous ? `The ${kind} before: ${money(s.previous)}.` : ''}</p>
  </section>
  ${s.buckets.length ? chart(s) : ''}`}`;
}
function chart(s) {
  const max = Math.max(...s.buckets.map((b) => b.total));
  const pick = bar !== null && s.buckets[bar] ? bar : s.buckets.findIndex((b) => b.total === max);
  const b = s.buckets[pick];
  const label = (d, i) => (kind === 'week' ? date(d, { weekday: 'short' }) : kind === 'year' ? date(d, { month: 'narrow' }) : i % 7 === 0 ? d.getDate() : '');
  const full = (d) => (kind === 'year' ? date(d, { month: 'long' }) : date(d, { weekday: 'long', day: 'numeric', month: 'long' }));
  return `<section class="paper"><h2>${kind === 'year' ? 'Month by month' : 'Day by day'}</h2>
    <p class="picked"><strong>${money(b.total)}</strong> ${full(b.start)}</p>
    <div class="bars">${s.buckets.map((x, i) => `<button data-act="bar" data-i="${i}" aria-pressed="${i === pick}" aria-label="${full(x.start)}, ${money(x.total)}"><i style="height:${(x.total / max) * 100}%"></i><span>${label(x.start, i)}</span></button>`).join('')}</div></section>`;
}

function history() {
  const q = query.trim().toLowerCase();
  const all = state.entries.filter((e) => !q || e.name.toLowerCase().includes(q)).sort((a, b) => b.ts - a.ts);
  const days = new Map();
  for (const e of all.slice(0, shown)) {
    const k = dayKey(e.ts);
    days.has(k) ? days.get(k).push(e) : days.set(k, [e]);
  }
  return `
  <input class="search" type="search" id="search" placeholder="Search purchases" aria-label="Search purchases" value="${esc(query)}">
  ${all.length ? '' : `<section class="paper"><p class="hint">${q ? 'No purchase with that name.' : 'Everything you buy is listed here. Tap a line to change or delete it.'}</p></section>`}
  ${[...days.values()].map((list) => `<section class="paper"><h2>${periodName('day', list[0].ts)}</h2>${rows(list)}</section>`).join('')}
  ${all.length > shown ? '<button class="wide" data-act="more">Show older</button>' : ''}`;
}

/* ---------- sheets ---------- */
let onSubmit = null, queue = [];
function open(html, submit) {
  onSubmit = submit || null;
  sheet.innerHTML = `<form method="dialog" novalidate>${html}</form>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
const close = () => sheet.close();
sheet.addEventListener('close', () => { if (sheet.open) return; sheet.innerHTML = ''; onSubmit = null; queue = []; });
sheet.addEventListener('click', (e) => { if (e.target === sheet && state.ready) close(); });
sheet.addEventListener('cancel', (e) => { if (!state.ready) e.preventDefault(); });
sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!onSubmit) return close();
  const data = Object.fromEntries(new FormData(e.target));
  const problem = onSubmit(data);
  if (problem) {
    const el = $('.problem', sheet);
    el.textContent = problem;
    el.scrollIntoView({ block: 'nearest' });
  }
});
const amountField = (label, value = '') => `<label class="amount"><span>${label}</span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${value}" required></label>`;
const problem = '<p class="problem" role="alert"></p>';
const NEED = 'Enter an amount, like 1.50';
const chips = (chosen) => `<fieldset class="chips"><legend>Category</legend>${Object.entries(CATEGORIES).map(([k, c]) => `<label><input type="radio" name="cat" value="${k}" ${k === chosen ? 'checked' : ''}><span>${c.label}</span></label>`).join('')}</fieldset>`;

function welcome() {
  open(`<h2>How much money do you have?</h2><p class="hint">Count cash and card together. You can correct it any time.</p>
    ${amountField('Money I have')}
    <label class="field"><span>Currency</span><select name="currency">${CURRENCIES.map((c) => `<option>${c}</option>`).join('')}</select></label>
    ${problem}<button class="go">Start</button>`, (d) => {
    const cents = parseAmount(d.amount);
    if (cents === null) return NEED;
    state.currency = d.currency;
    if (cents) state.entries.push({ id: uid(), type: 'add', name: 'Starting money', amount: cents, ts: Date.now(), cat: 'other', shape: 'box', color: '#FFD84A' });
    state.ready = true;
    save(); close(); render();
    navigator.storage?.persist?.().catch(() => {});
  });
}
function moneySheet() {
  open(`<h2>Your money</h2>
    <fieldset class="chips"><legend>What happened?</legend>
      <label><input type="radio" name="mode" value="add" checked><span>I got money</span></label>
      <label><input type="radio" name="mode" value="fix"><span>Correct what I have</span></label></fieldset>
    ${amountField('Amount')}
    <label class="field" id="from"><span>Where from</span><input name="name" maxlength="40" placeholder="Salary" autocomplete="off"></label>
    ${problem}<button class="go">Save</button>`, (d) => {
    const cents = parseAmount(d.amount);
    if (cents === null || (d.mode === 'add' && !cents)) return NEED;
    const amount = d.mode === 'add' ? cents : cents - balance(state.entries);
    if (amount) state.entries.push({ id: uid(), type: d.mode, name: d.mode === 'add' ? d.name.trim() || 'Added money' : 'Correction', amount, ts: Date.now(), cat: 'other', shape: 'box', color: '#FFD84A' });
    save(); close(); render();
    toast(`You have ${money(balance(state.entries))}`);
  });
}
const localInput = (ts) => { const d = new Date(ts); return `${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function purchaseSheet(entry) {
  const names = new Map(state.entries.filter((e) => e.type === 'spend').map((e) => [e.name.toLowerCase(), e]));
  const isMoney = entry && entry.type !== 'spend';
  open(`<h2>${entry ? (isMoney ? 'Change money entry' : 'Change purchase') : 'Buy something else'}</h2>
    ${entry?.type === 'fix' ? `<p class="hint">You corrected your money by ${money(entry.amount)}.</p>` : amountField(isMoney ? 'Amount' : 'Price', entry ? toInput(entry.amount) : '')}
    ${entry?.type === 'fix' ? '' : `<label class="field"><span>${isMoney ? 'Where from' : 'What is it?'}</span><input name="name" maxlength="40" list="names" autocomplete="off" placeholder="${isMoney ? 'Salary' : 'Lunch'}" value="${entry ? esc(entry.name) : ''}"></label>`}
    ${isMoney ? '' : `<datalist id="names">${[...names.values()].slice(-50).map((e) => `<option value="${esc(e.name)}">`).join('')}</datalist>${chips(entry?.cat || 'food')}`}
    <label class="field"><span>When</span><input type="datetime-local" name="when" value="${localInput(entry?.ts ?? Date.now())}"></label>
    ${entry ? '' : '<label class="check"><input type="checkbox" name="quick"><span>Also make it a quick button</span></label>'}
    ${problem}<button class="go">${entry ? 'Save changes' : 'Buy'}</button>
    ${entry ? `<button type="button" class="quiet" data-act="delete-entry" data-id="${esc(entry.id)}">Delete</button>` : ''}`, (d) => {
    const fix = entry?.type === 'fix';
    const cents = fix ? entry.amount : parseAmount(d.amount);
    if (!cents) return NEED;
    const ts = +new Date(d.when);
    if (!d.when || Number.isNaN(ts)) return 'Pick a date and time';
    const cat = d.cat || 'other';
    const name = fix ? entry.name : d.name.trim() || (isMoney ? 'Added money' : CATEGORIES[cat].label);
    if (entry) {
      const look = !isMoney && cat !== entry.cat ? { cat, shape: CATEGORIES[cat].shape, color: CATEGORIES[cat].color } : {};
      const t = localInput(entry.ts) === d.when ? entry.ts : ts;
      Object.assign(entry, look, { name, amount: cents, ts: t });
      save(); close(); render(); toast('Changes saved');
      return;
    }
    const known = names.get(name.toLowerCase());
    const { shape, color } = known && known.cat === cat ? known : CATEGORIES[cat];
    const when = localInput(Date.now()) === d.when ? Date.now() : ts;
    if (d.quick) state.buttons.push({ id: uid(), name: name.slice(0, 24), price: cents, cat, shape, color });
    close();
    buy({ name, amount: cents, cat, shape, color, ts: when });
  });
}
function buttonSheet(b) {
  const i = state.buttons.indexOf(b);
  const cur = b || { name: '', cat: 'drinks', shape: 'cup', color: '#FF4F2E' };
  open(`<div class="preview">${art(cur.shape, cur.color, 'big')}</div><h2>${b ? 'Change button' : 'New button'}</h2>
    <label class="field"><span>Name</span><input name="name" maxlength="24" autocomplete="off" placeholder="Morning coffee" value="${esc(cur.name)}"></label>
    ${amountField('Price', b ? toInput(b.price) : '')}
    <fieldset class="pick shapes"><legend>Look</legend>${SHAPES.map((s) => `<label><input type="radio" name="shape" value="${s}" aria-label="${SHAPE_NAMES[s]}" ${s === cur.shape ? 'checked' : ''}><span>${art(s, cur.color)}</span></label>`).join('')}</fieldset>
    <fieldset class="pick colors"><legend>Color</legend>${COLORS.map((c, n) => `<label><input type="radio" name="color" value="${c}" aria-label="Color ${n + 1}" ${c === cur.color ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</fieldset>
    ${chips(cur.cat)}
    ${problem}<button class="go">${b ? 'Save changes' : 'Create button'}</button>
    ${b ? `<div class="pair"><button type="button" class="quiet" data-act="move" data-id="${esc(b.id)}" data-by="-1" ${i === 0 ? 'disabled' : ''}>Move earlier</button><button type="button" class="quiet" data-act="move" data-id="${esc(b.id)}" data-by="1" ${i === state.buttons.length - 1 ? 'disabled' : ''}>Move later</button></div>
    <button type="button" class="quiet" data-act="delete-button" data-id="${esc(b.id)}">Delete button</button><p class="hint">A new price counts from now on. Past purchases keep theirs.</p>` : ''}`, (d) => {
    const name = d.name.trim(), price = parseAmount(d.amount);
    if (!name) return 'Give the button a name';
    if (!price) return NEED;
    const next = { name, price, cat: d.cat, shape: d.shape, color: d.color };
    b ? Object.assign(b, next) : state.buttons.push({ id: uid(), ...next });
    save(); close(); render(); toast(b ? 'Changes saved' : `${name} is in the machine`);
  });
}
sheet.addEventListener('change', (e) => {
  if (e.target.name === 'mode') $('#from', sheet).hidden = e.target.value === 'fix';
  if (['shape', 'color'].includes(e.target.name)) {
    const f = new FormData(e.target.form);
    $('.preview', sheet).innerHTML = art(f.get('shape'), f.get('color'), 'big');
    if (e.target.name === 'color') sheet.querySelectorAll('.shapes label').forEach((l, i) => ($('span', l).innerHTML = art(SHAPES[i], f.get('color'))));
  }
  if (e.target.name === 'currency' && e.target.dataset.live) { state.currency = e.target.value; save(); render(); }
  if (e.target.name === 'name' && $('#names', sheet)) {
    const known = state.entries.find((x) => x.type === 'spend' && x.name.toLowerCase() === e.target.value.trim().toLowerCase());
    const radio = known && $(`[name=cat][value=${known.cat}]`, sheet);
    if (radio) radio.checked = true;
  }
  if (e.target.id === 'restore') restore(e.target.files[0]);
});

function settings() {
  open(`<h2>Settings</h2>
    <label class="field"><span>Currency</span><select name="currency" data-live="1">${CURRENCIES.map((c) => `<option ${c === state.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <p class="hint">This changes the symbol only. Amounts stay the same.</p>
    <h3>Backup</h3><p class="hint">Your data lives only on this phone. Save a backup file before you change phones or remove the app.</p>
    <div class="pair"><button type="button" class="quiet" data-act="backup">Save backup</button><label class="quiet file">Restore backup<input type="file" id="restore" accept=".json,application/json"></label></div>
    ${installed() ? '' : '<h3>Install</h3><button type="button" class="quiet" data-act="install">Put it on your home screen</button>'}
    <h3>Start over</h3><button type="button" class="quiet danger" data-act="erase">Erase everything</button>
    ${problem}<button class="go">Done</button>`);
}
function installSheet() {
  if (installEvent) {
    const ev = installEvent;
    installEvent = null;
    ev.prompt();
    ev.userChoice.then(render);
    if (sheet.open) close();
    return;
  }
  open(`<h2>Put YankoSpend on your phone</h2>${isIOS
    ? '<ol class="steps"><li>Open this page in Safari.</li><li>Tap Share. On newer iPhones it is behind the ••• button.</li><li>Choose Add to Home Screen, then Add.</li></ol><p class="hint">Do this before you start adding purchases. The home screen app keeps its own data, separate from Safari.</p>'
    : '<ol class="steps"><li>Open this page in Chrome.</li><li>Tap the ⋮ menu.</li><li>Choose Add to Home screen, then Install.</li></ol>'}
    <button class="go">Got it</button>`, state.ready ? null : () => { welcome(); });
}
async function backup() {
  const name = `YankoSpend-${dayKey(Date.now())}.json`;
  const file = new File([JSON.stringify(state)], name, { type: 'application/json' });
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function restore(file) {
  if (!file) return;
  let data = null;
  try { data = clean(JSON.parse(await file.text())); } catch { /* handled below */ }
  if (!data) { $('.problem', sheet).textContent = 'That is not a YankoSpend backup file.'; return; }
  confirmSheet('Replace what is on this phone?', `The backup has ${data.entries.length} entries and ${data.buttons.length} buttons. It replaces everything here now.`, 'Replace', () => {
    state = { ...data, ready: true }; last = null; editing = false; save(); render(); toast('Backup restored');
  });
}
function confirmSheet(title, text, yes, run) {
  open(`<h2>${title}</h2><p class="hint">${text}</p><button class="go">${yes}</button><button type="button" class="quiet" data-act="close">Cancel</button>`, () => { close(); run(); });
}

/* ---------- receipts for finished days, weeks, months, years ---------- */
function recap(r) {
  const s = summary(state.entries, r.kind, r.when);
  const top = s.things[0];
  if (!top) return;
  state.seen[r.key] = s.total;
  save();
  open(`<div class="receipt"><h2>Your ${r.kind}</h2><p>${periodDates(r.kind, r.when)}</p>
    ${art(top.shape, top.color, 'big')}
    <p>You spent the most on</p><h3>${esc(top.name)}</h3>
    <ul>${s.things.slice(0, 5).map((g) => `<li><span>${esc(g.name)} <small>${g.count}×</small></span><span>${money(g.total)}</span></li>`).join('')}
    ${s.things.length > 5 ? `<li><span>Everything else</span><span>${money(s.things.slice(5).reduce((t, g) => t + g.total, 0))}</span></li>` : ''}</ul>
    ${totalRow('Total', s.total)}
    <p>${s.previous ? `The ${r.kind} before: ${money(s.previous)}` : ''}</p></div>
    <button class="go">${queue.length ? `Next: your ${queue[0].kind}` : 'Done'}</button>
    <button type="button" class="quiet" data-act="recap-stats" data-kind="${r.kind}" data-when="${r.when}">See full stats</button>`, () => { queue.length ? recap(queue.shift()) : close(); });
}
function checkRecaps() {
  if (!state.ready || sheet.open) return;
  queue = dueRecaps(state.entries, state.seen);
  if (queue.length) recap(queue.shift());
}

/* ---------- buying ---------- */
function toast(text) {
  toastBox.textContent = text;
  toastBox.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastBox.classList.remove('on'), 2600);
}
function buy(item, from) {
  const e = { id: uid(), type: 'spend', ts: Date.now(), ...item };
  const start = from?.getBoundingClientRect();
  state.entries.push(e);
  last = e.id;
  save();
  const y = scrollY;
  render();
  scrollTo(0, y);
  navigator.vibrate?.(15);
  if (tab !== 'machine') toast(`Bought ${e.name}`);
  const landed = $('.landed .art');
  if (!start || !landed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const end = landed.getBoundingClientRect();
  const fly = landed.cloneNode(true);
  fly.setAttribute('class', 'fly');
  Object.assign(fly.style, { left: `${end.left}px`, top: `${end.top}px`, width: `${end.width}px`, height: `${end.height}px` });
  document.body.append(fly);
  landed.style.visibility = 'hidden';
  const dx = start.left + start.width / 2 - end.left - end.width / 2, dy = start.top + start.height / 2 - end.top - end.height / 2;
  const k = start.width / end.width;
  fly.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${k})`, easing: 'ease-out' },
    { transform: `translate(${dx}px,${dy - 14}px) scale(${k})`, offset: 0.22, easing: 'cubic-bezier(.5,0,.9,.6)' },
    { transform: 'translate(0,0) rotate(80deg)', offset: 0.75, easing: 'ease-out' },
    { transform: 'translate(0,-9px) rotate(30deg)', offset: 0.88, easing: 'ease-in' },
    { transform: 'none' },
  ], { duration: 620 }).finished.catch(() => {}).then(() => { fly.remove(); landed.style.visibility = ''; });
}

const byId = (list, id) => list.find((x) => x.id === id);
const remove = (list, id) => { const i = list.findIndex((x) => x.id === id); if (i >= 0) list.splice(i, 1); };
const acts = {
  buy: (el) => { const { name, price, cat, shape, color } = byId(state.buttons, el.dataset.id); buy({ name, amount: price, cat, shape, color }, $('.art', el)); },
  undo: () => { remove(state.entries, last); last = null; save(); render(); },
  other: () => purchaseSheet(),
  money: moneySheet,
  settings,
  close,
  install: installSheet,
  backup,
  'new-button': () => buttonSheet(),
  'toggle-edit': () => { editing = !editing; render(); },
  'edit-button': (el) => buttonSheet(byId(state.buttons, el.dataset.id)),
  'edit-entry': (el) => purchaseSheet(byId(state.entries, el.dataset.id)),
  'delete-entry': (el) => { remove(state.entries, el.dataset.id); save(); close(); render(); toast('Deleted'); },
  'delete-button': (el) => {
    const b = byId(state.buttons, el.dataset.id);
    confirmSheet(`Delete the ${esc(b.name)} button?`, 'Past purchases stay in your history.', 'Delete button', () => { remove(state.buttons, b.id); if (!state.buttons.length) editing = false; save(); render(); });
  },
  move: (el) => {
    const b = byId(state.buttons, el.dataset.id), i = state.buttons.indexOf(b);
    state.buttons.splice(i, 1);
    state.buttons.splice(i + Number(el.dataset.by), 0, b);
    save(); close(); render();
  },
  erase: () => confirmSheet('Erase everything?', 'All purchases, money and buttons on this phone are deleted. This cannot be undone.', 'Erase everything', () => { state = fresh(); last = null; editing = false; save(); tab = 'machine'; render(); welcome(); }),
  kind: (el) => { kind = el.dataset.kind; at = Date.now(); bar = null; render(); },
  prev: () => { at = +shift(kind, at, -1); bar = null; render(); },
  next: () => { at = +shift(kind, at, 1); bar = null; render(); },
  by: (el) => { by = el.dataset.by; render(); },
  bar: (el) => { bar = Number(el.dataset.i); render(); $(`[data-act=bar][data-i="${bar}"]`)?.focus({ preventScroll: true }); },
  more: () => { shown += 60; render(); },
  'recap-today': () => recap({ kind: 'day', when: Date.now(), key: periodKey('day', Date.now()) }),
  'recap-stats': (el) => { kind = el.dataset.kind; at = Number(el.dataset.when); bar = null; tab = 'stats'; close(); render(); scrollTo(0, 0); },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act],[data-tab]');
  if (!el || el.disabled) return;
  if (el.dataset.tab) {
    tab = el.dataset.tab; editing = false; at = Date.now(); bar = null; shown = 60; query = '';
    render(); scrollTo(0, 0);
    return;
  }
  acts[el.dataset.act](el);
});
view.addEventListener('input', (e) => {
  if (e.target.id !== 'search') return;
  query = e.target.value; shown = 60;
  const pos = e.target.selectionStart;
  render();
  const s = $('#search');
  s.focus(); s.setSelectionRange(pos, pos);
});

/* ---------- start ---------- */
let openDay = dayKey(Date.now());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (openDay !== dayKey(Date.now())) { openDay = dayKey(Date.now()); at = Date.now(); last = null; if (!sheet.open) { render(); checkRecaps(); } }
});
render();
state.ready ? checkRecaps() : welcome();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Offline mode unavailable', err));
