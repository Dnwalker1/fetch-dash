// backend/fetchDashCoupon.js
// FETCH DASH: 3,000 TREATS FOR A $3 GOODWOOKIE COUPON (4 Dec 2026, draft).
//
// The game spends 3,000 treats from the jar on the phone and asks this file
// for a code. Each code is a real Wix coupon made on the spot:
//   $3 off, one use, on an order of $25 or more, good for 30 days.
// One coupon per player each calendar month (UTC), counted by the same player
// ID the free portraits use (X-Device-Id).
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

/** What Wix's createCoupon is given (wix-marketing-backend). */
export function couponSpec(code, now) {
  return {
    name: `Fetch Dash treats ${code}`,
    code,
    startTime: now,
    expirationTime: new Date(now.getTime() + COUPON_RULES.validDays * DAY),
    usageLimit: 1,
    limitPerCustomer: 1,
    moneyOffAmount: COUPON_RULES.dollars,
    minimumSubtotal: COUPON_RULES.minimumSubtotal,
    scope: { namespace: 'stores' },
    active: true,
  };
}

/** When the player can have their next coupon: the first of next month (UTC). */
export function nextMonthStart(now) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Makes this month's coupon for a player, or gives back the one they already
 * have (so a retry after a dropped connection doesn't lose the code).
 *
 *   { ok: true, code, expires, again }         again: true when it's last time's
 *   { ok: false, code: 'bad_player' | 'coupon_unavailable' }
 *
 * `createCoupon` is wix-marketing-backend's coupons.createCoupon, elevated by
 * the caller (README.md). It is passed in so this can be tested off the site.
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
  let made;
  try {
    made = await createCoupon(spec);
  } catch (e) {
    console.error('fetchDashCoupon: createCoupon failed', e && e.message);
    return { ok: false, code: 'coupon_unavailable' };
  }
  await wixData.insert(
    COUPONS,
    { playerId, month, code, couponId: (made && made.id) || '', issuedAt: now, expires: spec.expirationTime.toISOString() },
    { suppressAuth: true },
  );
  return { ok: true, code, expires: spec.expirationTime.toISOString(), again: false, next: nextMonthStart(now).toISOString() };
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
