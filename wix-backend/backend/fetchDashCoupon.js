// backend/fetchDashCoupon.js
// FETCH DASH: 3,000 TREATS FOR A $3 GOODWOOKIE COUPON (4 Dec 2026, draft).
//
// The game spends 3,000 treats from the jar on the phone and asks this file
// for a code. Each code is a real Wix coupon made on the spot:
//   $3 off, one use, on an order of $25 or more, good for 30 days.
// One coupon per player each calendar month (UTC), counted by the same player
// ID the free portraits use (the visitor ID made from X-Device-Id).
//
// Treats live on the phone, so the server can't check the jar. The limits
// that keep this cheap are the month rule, the $25 minimum and the single
// use. A coupon can't leave out sizes (Wix coupons go down to a product or a
// collection, not a variant), so 4XL and 5XL aren't excluded.
//
// Each coupon made is a row in FetchDashCoupons (playerId, month, code,
// couponId, issuedAt), kept 13 months for the coupon-to-order count, then
// removed by removeOldCouponRows() in the nightly job. A deletion request
// (deleteGamePlayerData) should remove the player's rows too.
//
// NOT LIVE. Nothing here runs until Don adds it to the site (README.md).

import wixData from 'wix-data';

export const COUPON_RULES = {
  dollars: 3,
  treats: 3000,
  minimumSubtotal: 25,
  validDays: 30,
  keepMonths: 13,
};

const COUPONS = 'FetchDashCoupons';
const DAY = 24 * 60 * 60 * 1000;
// No 0/O or 1/I/L, so a code read off a phone screen can't be misread
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** "2026-12": the calendar month (UTC) a coupon counts against. */
export function monthOf(d) {
  return d.toISOString().slice(0, 7);
}

/** A code such as "FD-7KQ2-MX9P". `rand` returns 0..1 (Math.random by default). */
export function newCode(rand = Math.random) {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length) % ALPHABET.length];
  return `FD-${s.slice(0, 4)}-${s.slice(4)}`;
}

/**
 * What Wix's createCoupon is given (@wix/marketing coupons). Wix takes either
 * a scope or a minimum subtotal, not both; the $25 minimum is what matters,
 * and Wix Stores is the shop either way. Times are milliseconds as text.
 */
export function couponSpec(code, now) {
  return {
    name: `Fetch Dash treats ${code}`,
    code,
    startTime: `${now.getTime()}`,
    expirationTime: `${now.getTime() + COUPON_RULES.validDays * DAY}`,
    usageLimit: 1,
    limitPerCustomer: 1,
    moneyOffAmount: COUPON_RULES.dollars,
    minimumSubtotal: COUPON_RULES.minimumSubtotal,
    active: true,
    tags: ['fetch-dash'],
  };
}

/** When the player can have their next coupon: the first of next month (UTC). */
export function nextMonthStart(now) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

// The player's ID as the game routes know it: the visitor ID http-functions.js
// makes from X-Device-Id ("game-" and the phone's ID), the same ID the
// player's other rows use, so a deletion request finds the coupon rows too.
const ID = /^[A-Za-z0-9:_-]{16,80}$/;

/**
 * Makes this month's coupon for a player, or gives back the one they already
 * have (so a retry after a dropped connection doesn't lose the code).
 *
 *   { ok: true, code, expires, again }         again: true when it's last time's
 *   { ok: false, code: 'bad_player' | 'coupon_unavailable' }
 *
 * `createCoupon` is @wix/marketing's coupons.createCoupon, elevated by the
 * caller (PASTE-STEPS.md). It is passed in so this can be tested off the site.
 */
export async function issueGameCoupon(playerId, { createCoupon, now = new Date(), rand = Math.random } = {}) {
  if (typeof playerId !== 'string' || !ID.test(playerId)) return { ok: false, code: 'bad_player' };
  const month = monthOf(now);
  const had = await wixData.query(COUPONS).eq('playerId', playerId).eq('month', month).limit(1).find({ suppressAuth: true });
  if (had.items.length) {
    const row = had.items[0];
    return { ok: true, code: row.code, expires: row.expires, again: true, next: nextMonthStart(now).toISOString() };
  }
  const code = newCode(rand);
  const spec = couponSpec(code, now);
  const expires = new Date(Number(spec.expirationTime)).toISOString();
  let made;
  try {
    made = await createCoupon(spec);
  } catch (e) {
    console.error('fetchDashCoupon: createCoupon failed', e && e.message);
    return { ok: false, code: 'coupon_unavailable' };
  }
  await wixData.insert(
    COUPONS,
    { playerId, month, code, couponId: (made && (made._id || made.id)) || '', issuedAt: now, expires },
    { suppressAuth: true },
  );
  return { ok: true, code, expires, again: false, next: nextMonthStart(now).toISOString() };
}

/** For jobs.config: the nightly coupon clean-up (03:00 UTC is fine). */
export function nightlyCouponCleanup() {
  return removeOldCouponRows();
}

/** Nightly: removes coupon rows older than 13 months. Counts only in the log. */
export async function removeOldCouponRows({ now = new Date(), dryRun = false } = {}) {
  const cutoff = new Date(now.getTime() - COUPON_RULES.keepMonths * 31 * DAY);
  const res = await wixData.query(COUPONS).lt('issuedAt', cutoff).limit(1000).find({ suppressAuth: true });
  if (!dryRun) for (const r of res.items) await wixData.remove(COUPONS, r._id, { suppressAuth: true });
  return { removed: res.items.length, dryRun };
}

/** For a deletion request: the player's coupon rows. */
export async function removePlayerCoupons(playerId, { dryRun = true } = {}) {
  const res = await wixData.query(COUPONS).eq('playerId', playerId).limit(1000).find({ suppressAuth: true });
  if (!dryRun) for (const r of res.items) await wixData.remove(COUPONS, r._id, { suppressAuth: true });
  return { rows: res.items.length, dryRun };
}

/**
 * Coupon tracking (launch checklist w6): coupons made and used, month by
 * month, to see whether the coupon brings orders. Run it from the Code panel:
 *
 *   couponReport({ queryCoupons })            the last 3 months
 *   couponReport({ queryCoupons, months: 12 })
 *
 * Each coupon is single use, so a used coupon is one order of $25 or more.
 * `queryCoupons` is @wix/marketing's coupons.queryCoupons, elevated (the same
 * way as createCoupon). Only counts come back; no player IDs.
 */
export async function couponReport({ queryCoupons, months = 3, now = new Date() } = {}) {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  const rows = [];
  let page = await wixData.query(COUPONS).ge('issuedAt', from).limit(1000).find({ suppressAuth: true });
  rows.push(...page.items);
  while (page.hasNext()) {
    page = await page.next();
    rows.push(...page.items);
  }
  // how many times each code was used, 100 codes a call
  const used = new Map();
  const codes = rows.map((r) => r.code).filter(Boolean);
  for (let i = 0; i < codes.length; i += 100) {
    const filter = JSON.stringify({ 'specification.code': { $hasSome: codes.slice(i, i + 100) } });
    const res = await queryCoupons({ filter, paging: { limit: 100 } });
    for (const c of (res && res.coupons) || []) used.set(c.specification && c.specification.code, Number(c.numberOfUsages) || 0);
  }
  const byMonth = {};
  for (const r of rows) {
    const m = (byMonth[r.month] ??= { made: 0, used: 0, open: 0, expiredUnused: 0, discount: 0 });
    const n = used.get(r.code) || 0;
    m.made++;
    if (n > 0) {
      m.used++;
      m.discount += COUPON_RULES.dollars;
    } else if (r.expires && new Date(r.expires) < now) m.expiredUnused++;
    else m.open++;
  }
  const total = Object.values(byMonth).reduce((t, m) => ({ made: t.made + m.made, used: t.used + m.used }), { made: 0, used: 0 });
  return { since: from.toISOString().slice(0, 10), byMonth, total, useRate: total.made ? Math.round((total.used / total.made) * 100) + '%' : 'none made yet' };
}
