/** Public site facts shared by metadata, robots/sitemap and the legal pages. */

/** Absolute origin for canonical URLs and social images. Set NEXT_PUBLIC_SITE_URL in production. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

/** Where people reach you about privacy, refunds and support. Set NEXT_PUBLIC_CONTACT_EMAIL. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@cutstream.app";

/** Shown at the top of each legal page; change it whenever the wording changes. */
export const LEGAL_UPDATED = "1 December 2026";

/** Days a Pro purchase can be refunded, no questions asked. */
export const REFUND_DAYS = 14;

export const SITE_NAME = "CutStream";
export const SITE_DESCRIPTION =
  "CutStream removes silence, frozen screens and fumbled takes while you record. Stop on a pre-trimmed timeline and export in your browser.";
