/** Public site facts shared by metadata, robots/sitemap and the legal pages. */

/** Absolute origin for canonical URLs and social images. Set NEXT_PUBLIC_SITE_URL in production. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

/** Where people reach you about privacy and support. Set NEXT_PUBLIC_CONTACT_EMAIL. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@cutstream.app";

/** Shown at the top of each legal page; change it whenever the wording changes. */
export const LEGAL_UPDATED = "1 December 2026";

/** The public source code. Set NEXT_PUBLIC_SOURCE_URL if the repository moves. */
export const SOURCE_URL = (process.env.NEXT_PUBLIC_SOURCE_URL || "https://github.com/sumitttt4/cutstream").replace(
  /\/$/,
  "",
);

/**
 * Where people can chip in (Buy Me a Coffee, Ko-fi, GitHub Sponsors). Empty
 * hides every support link. Set NEXT_PUBLIC_SPONSOR_URL.
 */
export const SPONSOR_URL = process.env.NEXT_PUBLIC_SPONSOR_URL || "";

/** CutStream's licence (see LICENSE). */
export const LICENSE_NAME = "MIT";

export const SITE_NAME = "CutStream";
export const SITE_DESCRIPTION =
  "CutStream is a free, open-source screen recorder that removes silence, frozen screens and fumbled takes while you record. Stop on a pre-trimmed timeline and export in your browser.";
