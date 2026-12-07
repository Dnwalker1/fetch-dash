// backend/fetchDashCouponTools.js
// Two buttons for the Code panel (Fetch Dash coupon, 7 Dec 2026).
// Open this file in the Code panel and run either function with the ▶ test button.

import { coupons } from '@wix/marketing';
import { auth } from '@wix/essentials';
import { issueGameCoupon, couponReport } from 'backend/fetchDashCoupon';

// Makes ONE real test coupon for a pretend player. Delete it afterwards
// (Marketing > Coupons, and its row in the FetchDashCoupons collection).
export function testGameCoupon() {
  return issueGameCoupon('game-00000000-0000-4000-8000-000000000001', { createCoupon: auth.elevate(coupons.createCoupon) });
}

// Coupons made and used, month by month (counts only). months: how far back (3 by default).
export function couponReportNow(months = 3) {
  return couponReport({ queryCoupons: auth.elevate(coupons.queryCoupons), months });
}
