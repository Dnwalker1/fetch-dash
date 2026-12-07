// Run with: npm run test:wix
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { couponReport, couponSpec, issueGameCoupon, monthOf, newCode, nextMonthStart, removeOldCouponRows, removePlayerCoupons } from 'backend/fetchDashCoupon';
import { db } from 'wix-data';

const P = '0f8c2a4e-1b2c-5d3e-8f40-123456789abc';
let made;
const createCoupon = async (spec) => {
  made.push(spec);
  return { id: `c${made.length}` };
};
beforeEach(() => {
  db.clear();
  made = [];
});

test('coupon: $3 off, one use, $25 minimum, 30 days', () => {
  const now = new Date('2026-12-04T15:00:00Z');
  const s = couponSpec('FD-ABCD-EFGH', now);
  assert.equal(s.moneyOffAmount, 3);
  assert.equal(s.minimumSubtotal, 25);
  assert.equal(s.usageLimit, 1);
  assert.equal(new Date(Number(s.expirationTime)).toISOString(), '2027-01-03T15:00:00.000Z');
  assert.equal(s.startTime, `${now.getTime()}`);
  assert.equal(s.scope, undefined, 'Wix takes a scope or a minimum subtotal, not both');
  assert.match(newCode(), /^FD-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  assert.equal(monthOf(now), '2026-12');
  assert.equal(nextMonthStart(now).toISOString(), '2027-01-01T00:00:00.000Z');
});

test('coupon: one a month; asking again gives back the same code', async () => {
  const now = new Date('2026-12-04T15:00:00Z');
  const a = await issueGameCoupon(P, { createCoupon, now });
  assert.equal(a.ok, true);
  assert.equal(a.again, false);
  const b = await issueGameCoupon(P, { createCoupon, now: new Date('2026-12-30T10:00:00Z') });
  assert.equal(b.code, a.code);
  assert.equal(b.again, true);
  assert.equal(made.length, 1, 'no second Wix coupon in the same month');
  const c = await issueGameCoupon(P, { createCoupon, now: new Date('2027-01-01T00:00:01Z') });
  assert.notEqual(c.code, a.code);
  assert.equal(made.length, 2);
});

test('coupon: bad player IDs and Wix failures are refused, and nothing is saved', async () => {
  assert.deepEqual(await issueGameCoupon('nope', { createCoupon }), { ok: false, code: 'bad_player' });
  const r = await issueGameCoupon(P, { createCoupon: async () => { throw new Error('down'); } });
  assert.deepEqual(r, { ok: false, code: 'coupon_unavailable' });
  assert.equal(db.get('FetchDashCoupons')?.size ?? 0, 0);
});

test('coupon rows: removed after 13 months and on a deletion request', async () => {
  await issueGameCoupon(P, { createCoupon, now: new Date('2025-10-01T00:00:00Z') });
  await issueGameCoupon(P, { createCoupon, now: new Date('2026-12-01T00:00:00Z') });
  assert.deepEqual(await removeOldCouponRows({ now: new Date('2026-12-04T00:00:00Z') }), { removed: 1, dryRun: false });
  assert.equal((await removePlayerCoupons(P)).rows, 1);
  assert.equal(db.get('FetchDashCoupons').size, 1, 'a dry run by default');
  await removePlayerCoupons(P, { dryRun: false });
  assert.equal(db.get('FetchDashCoupons').size, 0);
});

test('coupon report: made and used per month, from Wix usage counts', async () => {
  const Q = '1f8c2a4e-1b2c-5d3e-8f40-123456789abc';
  const a = await issueGameCoupon(P, { createCoupon, now: new Date('2026-11-10T00:00:00Z') });
  const b = await issueGameCoupon(P, { createCoupon, now: new Date('2026-12-02T00:00:00Z') });
  await issueGameCoupon(Q, { createCoupon, now: new Date('2026-12-03T00:00:00Z') });
  const asked = [];
  const queryCoupons = async (q) => {
    asked.push(JSON.parse(q.filter));
    return { coupons: [{ specification: { code: a.code }, numberOfUsages: 1 }, { specification: { code: b.code }, numberOfUsages: 0 }] };
  };
  const r = await couponReport({ queryCoupons, now: new Date('2026-12-20T00:00:00Z') });
  assert.equal(asked[0]['specification.code'].$hasSome.length, 3);
  assert.deepEqual(r.byMonth['2026-11'], { made: 1, used: 1, open: 0, expiredUnused: 0, discount: 3 });
  assert.deepEqual(r.byMonth['2026-12'], { made: 2, used: 0, open: 2, expiredUnused: 0, discount: 0 });
  assert.deepEqual(r.total, { made: 3, used: 1 });
  assert.equal(r.useRate, '33%');
});
