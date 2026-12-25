import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, balance, range, shift, dayKey, summary, dueRecaps, clean } from '../logic.js';

let n = 0;
const buy = (name, amount, date, cat = 'drinks') => ({ id: `e${n++}`, type: 'spend', name, amount, ts: +new Date(date), cat, shape: 'can', color: '#3E7BFF' });

test('amounts accept comma or dot and reject anything unclear', () => {
  assert.equal(parseAmount('1,50'), 150);
  assert.equal(parseAmount('1.5'), 150);
  assert.equal(parseAmount('19.99'), 1999);
  assert.equal(parseAmount('1 200'), 120000);
  for (const bad of ['', '-3', '1.234', 'abc', '1,2,3', '1e5']) assert.equal(parseAmount(bad), null);
});
test('balance adds money, removes spending, applies corrections', () => {
  assert.equal(balance([{ type: 'add', amount: 10000 }, { type: 'spend', amount: 150 }, { type: 'fix', amount: -350 }]), 9500);
});
test('weeks run Monday to Sunday, also over new year', () => {
  const [a, b] = range('week', new Date('2026-12-31T12:00'));
  assert.equal(dayKey(a), '2026-12-28');
  assert.equal(dayKey(b), '2027-01-04');
  assert.equal(dayKey(range('week', new Date('2026-12-27T23:59'))[0]), '2026-12-21');
});
test('month shift from the 31st does not skip February', () => {
  assert.equal(dayKey(shift('month', new Date('2026-01-31T10:00'), 1)), '2026-02-01');
});
test('summary ranks things, merging names that differ only by case', () => {
  const e = [buy('Red Bull', 150, '2026-12-21T08:00'), buy('red bull', 150, '2026-12-22T08:00'), buy('Pizza', 250, '2026-12-22T13:00', 'food'), buy('Old', 999, '2026-12-20T23:59')];
  const s = summary(e, 'week', new Date('2026-12-25'), +new Date('2026-12-25T12:00'));
  assert.equal(s.total, 550);
  assert.deepEqual(s.things.map((t) => [t.key, t.total, t.count]), [['red bull', 300, 2], ['pizza', 250, 1]]);
  assert.equal(s.categories[0].name, 'Drinks');
  assert.equal(s.previous, 999);
  assert.deepEqual(s.buckets.map((b) => b.total), [150, 400, 0, 0, 0, 0, 0]);
  assert.equal(s.perDay, 110);
});
test('year buckets cover every month once and add up', () => {
  const s = summary([buy('A', 100, '2026-03-29T12:00'), buy('B', 200, '2026-12-31T23:59')], 'year', new Date('2026-06-01'));
  assert.equal(s.buckets.length, 12);
  assert.equal(s.buckets.reduce((t, b) => t + b.total, 0), 300);
});
test('recaps appear once per finished period and return if it changes', () => {
  const e = [buy('Red Bull', 150, '2026-12-31T08:00')];
  const now = +new Date('2027-01-01T09:00');
  const due = dueRecaps(e, {}, now);
  assert.deepEqual(due.map((d) => d.kind), ['day', 'month', 'year']);
  const seen = Object.fromEntries(due.map((d) => [d.key, d.total]));
  assert.equal(dueRecaps(e, seen, now).length, 0);
  e.push(buy('Taxi', 500, '2026-12-31T23:00'));
  assert.equal(dueRecaps(e, seen, now).length, 3);
});
test('clean rejects foreign files and drops broken rows', () => {
  assert.equal(clean({ foo: 1 }), null);
  const c = clean({ app: 'YankoSpend', entries: [buy('ok', 100, '2026-01-01'), { id: 'x', type: 'spend', amount: 'NaN', ts: 1 }], buttons: [{ id: 'b', name: 'RB', price: 150, color: '"><img>', shape: 'nope', cat: '__proto__' }] });
  assert.equal(c.entries.length, 1);
  assert.deepEqual([c.buttons[0].cat, c.buttons[0].shape, c.buttons[0].color], ['other', 'box', '#D9A066']);
});
