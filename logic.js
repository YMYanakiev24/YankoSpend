// Pure money and date logic. Amounts are whole cents, so sums never drift.

export const CATEGORIES = {
  food: { label: 'Food', shape: 'burger', color: '#FF9F2E' },
  drinks: { label: 'Drinks', shape: 'can', color: '#3E7BFF' },
  transport: { label: 'Transport', shape: 'ticket', color: '#2FBF8F' },
  shopping: { label: 'Shopping', shape: 'shop', color: '#FF7FB5' },
  fun: { label: 'Fun', shape: 'game', color: '#A56BFF' },
  health: { label: 'Health', shape: 'med', color: '#FF4F2E' },
  bills: { label: 'Bills', shape: 'bill', color: '#8FD3FF' },
  other: { label: 'Other', shape: 'box', color: '#D9A066' },
};
export const SHAPES = ['can', 'bottle', 'cup', 'burger', 'snack', 'ticket', 'fuel', 'shop', 'game', 'med', 'bill', 'box'];
export const COLORS = ['#3E7BFF', '#FF4F2E', '#FF9F2E', '#FFD84A', '#2FBF8F', '#8FD3FF', '#FF7FB5', '#A56BFF', '#D9A066', '#F3EDFF'];
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'RON', 'TRY', 'PLN', 'CZK'];
export const KINDS = ['day', 'week', 'month', 'year'];
const MAX = 1e10;

export function parseAmount(text) {
  const t = String(text).replace(/[\s\u00a0]/g, '');
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ''] = t.split(/[.,]/);
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return cents <= MAX ? cents : null;
}
export const toInput = (cents) => (cents / 100).toFixed(2);

export function balance(entries) {
  return entries.reduce((sum, e) => sum + (e.type === 'spend' ? -e.amount : e.amount), 0);
}

export function range(kind, when) {
  const d = new Date(when);
  const y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  if (kind === 'day') return [new Date(y, m, day), new Date(y, m, day + 1)];
  if (kind === 'week') {
    const back = (d.getDay() + 6) % 7; // weeks start on Monday
    return [new Date(y, m, day - back), new Date(y, m, day - back + 7)];
  }
  if (kind === 'month') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
}

// Moves by whole periods, always from the period's start (so 31 Jan + 1 month is Feb).
export function shift(kind, when, n) {
  const [s] = range(kind, when);
  const y = s.getFullYear(), m = s.getMonth(), d = s.getDate();
  if (kind === 'day') return new Date(y, m, d + n);
  if (kind === 'week') return new Date(y, m, d + 7 * n);
  if (kind === 'month') return new Date(y, m + n, 1);
  return new Date(y + n, 0, 1);
}

export const dayKey = (when) => {
  const d = new Date(when);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const periodKey = (kind, when) => `${kind}:${dayKey(range(kind, when)[0])}`;

const spentIn = (entries, [a, b]) => entries.filter((e) => e.type === 'spend' && e.ts >= +a && e.ts < +b);
const sum = (list) => list.reduce((s, e) => s + e.amount, 0);

function group(list, keyOf) {
  const map = new Map();
  for (const e of [...list].sort((a, b) => b.ts - a.ts)) {
    const key = keyOf(e);
    const g = map.get(key) || { key, name: e.name, cat: e.cat, shape: e.shape, color: e.color, total: 0, count: 0 };
    g.total += e.amount;
    g.count += 1;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || b.count - a.count);
}

export function summary(entries, kind, when, now = Date.now()) {
  const r = range(kind, when);
  const list = spentIn(entries, r);
  const buckets = [];
  if (kind !== 'day') {
    const step = kind === 'year' ? 'month' : 'day';
    for (let d = r[0]; d < r[1]; d = shift(step, d, 1)) buckets.push({ start: d, total: sum(spentIn(list, range(step, d))) });
  }
  // Average over days actually lived through since tracking began.
  const first = entries.reduce((m, e) => Math.min(m, e.ts), Infinity);
  const from = range('day', Math.max(+r[0], Math.min(first, +r[1] - 1)))[0];
  const to = Math.min(+r[1], +range('day', now)[1]);
  const days = Math.max(1, Math.round((to - from) / 864e5));
  const total = sum(list);
  return {
    start: r[0], end: r[1], list, total, count: list.length, buckets,
    perDay: Math.round(total / days),
    previous: sum(spentIn(entries, range(kind, shift(kind, when, -1)))),
    things: group(list, (e) => e.name.trim().toLowerCase()),
    categories: group(list, (e) => e.cat).map((g) => ({ ...g, ...CATEGORIES[g.cat], name: CATEGORIES[g.cat].label })),
  };
}

// Finished periods whose receipt hasn't been seen in its final form.
export function dueRecaps(entries, seen, now = Date.now()) {
  return KINDS.map((kind) => {
    const when = shift(kind, now, -1);
    return { kind, when: +when, key: periodKey(kind, when), total: sum(spentIn(entries, range(kind, when))) };
  }).filter((r) => r.total > 0 && seen[r.key] !== r.total);
}

// Keeps only well-formed data; returns null when the file isn't a YankoSpend backup.
export function clean(raw) {
  if (!raw || raw.app !== 'YankoSpend' || !Array.isArray(raw.entries) || !Array.isArray(raw.buttons)) return null;
  const okCents = (n) => Number.isSafeInteger(n) && Math.abs(n) <= MAX;
  const look = (o) => {
    const cat = Object.hasOwn(CATEGORIES, o.cat) ? o.cat : 'other';
    return {
      cat,
      shape: SHAPES.includes(o.shape) ? o.shape : CATEGORIES[cat].shape,
      color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : CATEGORIES[cat].color,
    };
  };
  const ids = new Set();
  const uniq = (o) => o && typeof o === 'object' && typeof o.id === 'string' && !ids.has(o.id) && ids.add(o.id);
  return {
    app: 'YankoSpend',
    currency: CURRENCIES.includes(raw.currency) ? raw.currency : 'EUR',
    ready: Boolean(raw.ready),
    seen: raw.seen && typeof raw.seen === 'object' && !Array.isArray(raw.seen) ? raw.seen : {},
    entries: raw.entries
      .filter((e) => uniq(e) && ['spend', 'add', 'fix'].includes(e.type) && okCents(e.amount)
        && (e.type === 'fix' || e.amount > 0) && Number.isFinite(e.ts) && Math.abs(e.ts) < 8e15)
      .map((e) => ({ id: e.id, type: e.type, name: String(e.name ?? '').slice(0, 40) || 'Something', amount: e.amount, ts: e.ts, ...look(e) })),
    buttons: raw.buttons
      .filter((b) => uniq(b) && okCents(b.price) && b.price > 0)
      .map((b) => ({ id: b.id, name: String(b.name ?? '').slice(0, 24) || 'Button', price: b.price, ...look(b) })),
  };
}
