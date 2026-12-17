#!/usr/bin/env node
/**
 * Writes the security headers nginx sends with the web app, from the finished build.
 *
 *   node scripts/nginx-headers.mjs <dist folder> <API address> <output folder>
 *
 * The Content-Security-Policy allows scripts only from this site plus the exact inline scripts in the built
 * index.html (by their SHA-256), and network requests only to this site and the API. It is written twice:
 *   security-headers.conf        the app: may not be framed by anyone
 *   security-headers-embed.conf  /embed/: the careers page, which providers put on their own websites in an iframe
 *
 * nginx drops a server's add_header lines in any location that has its own, so every location includes one of these.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dist, apiAddress = "", output] = process.argv.slice(2);
if (!dist || !output) { console.error("usage: nginx-headers.mjs <dist> <api address> <output folder>"); process.exit(2); }

const html = readFileSync(join(dist, "index.html"), "utf8");
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]);
const hashes = inline.map((body) => `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);

let api = "";
if (apiAddress) {
  const url = new URL(apiAddress);
  if (!/^https?:$/.test(url.protocol)) throw new Error(`API address must be http(s): ${apiAddress}`);
  api = url.origin;
}

function policy({ frameAncestors }) {
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(" ")}`.trim(),
    // index.html draws its loading outline with inline styles before the app starts.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    // Pictures in emails read in the inbox (only when the person asks for them) can come from anywhere.
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob:",
    `connect-src 'self'${api ? ` ${api}` : ""}`,
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    // Downloaded PDFs open in a new tab from a blob: address; browsers show them with their built-in viewer.
    "object-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    "upgrade-insecure-requests",
  ].join("; ");
}

const common = [
  `add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;`,
  `add_header X-Content-Type-Options "nosniff" always;`,
  `add_header Referrer-Policy "strict-origin-when-cross-origin" always;`,
  `add_header Permissions-Policy "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(self), payment=(), usb=()" always;`,
  `add_header Cross-Origin-Opener-Policy "same-origin-allow-popups" always;`,
];

mkdirSync(output, { recursive: true });
writeFileSync(join(output, "security-headers.conf"), [
  "# Written by scripts/nginx-headers.mjs from the build. Do not edit by hand.",
  ...common,
  `add_header X-Frame-Options "DENY" always;`,
  `add_header Content-Security-Policy "${policy({ frameAncestors: "'none'" })}" always;`,
  "",
].join("\n"));
writeFileSync(join(output, "security-headers-embed.conf"), [
  "# Written by scripts/nginx-headers.mjs from the build. Do not edit by hand.",
  ...common,
  `add_header Content-Security-Policy "${policy({ frameAncestors: "https:" })}" always;`,
  "",
].join("\n"));
console.log(`nginx headers: ${hashes.length} inline script(s) allowed, API ${api || "(same site)"}`);
