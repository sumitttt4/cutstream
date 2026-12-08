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
export const LEGAL_UPDATED = "8 December 2026";

/** Days a Pro purchase can be refunded, no questions asked. */
export const REFUND_DAYS = 14;

/** The public source code. Set NEXT_PUBLIC_SOURCE_URL if the repository moves. */
export const SOURCE_URL = (process.env.NEXT_PUBLIC_SOURCE_URL || "https://github.com/sumitttt4/cutstream").replace(
  /\/$/,
  "",
);

/** Chrome Web Store listing for the extension. Empty: the landing CTA opens the studio instead. */
export const EXTENSION_URL = process.env.NEXT_PUBLIC_EXTENSION_URL || "";

/** CutStream's licence (see LICENSE). */
export const LICENSE_NAME = "MIT";

export const SITE_NAME = "CutStream";
export const SITE_DESCRIPTION =
  "CutStream auto-cuts dead air and frozen screens while you record, zooms in on your clicks and frames the result as a studio launch video, all in your browser. Free to use; Pro is a one-time licence.";
