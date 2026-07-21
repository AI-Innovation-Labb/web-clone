#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { loadPlaywright, launchChromium } from "./lib/playwright-loader.mjs";
import { isMain } from "./lib/runtime.mjs";

const REDACTED = "[REDACTED]";
const SENSITIVE_HEADER = /(^|[-_])(authorization|proxy-authorization|cookie|set-cookie|csrf|xsrf|api[-_]?key|token|secret|credential|session)([-_]|$)/i;
const SENSITIVE_FIELD = /(^|[-_])(authorization|cookie|csrf|xsrf|api[-_]?key|token|secret|credential|session|password|passwd|passcode|email|e[-_]?mail|phone|mobile|private)([-_]|$)/i;
const SAFE_CONTENT_TYPE = /^(application\/json|[^;]+\+json|application\/x-www-form-urlencoded|text\/plain|application\/graphql)(?:;|$)/i;

function normalizedSensitiveName(name) {
  return String(name).replace(/([a-z0-9])([A-Z])/g, "$1-$2");
}

function isSensitiveHeader(name) {
  return SENSITIVE_HEADER.test(normalizedSensitiveName(name));
}

function isSensitiveName(name) {
  return SENSITIVE_FIELD.test(normalizedSensitiveName(name));
}

function usage() {
  console.log(`Usage:
  node scripts/network-capture.mjs --url <url> --out RECON/network [--label original] [--wait 5000] [--max-bytes 1000000] [--capture-body-path /public/*]

Headers are redacted and bodies are omitted by default. Body capture must be explicitly
limited to declared same-origin public paths; authenticated or session-bearing traffic is blocked.
`);
}

export function parseArgs(argv) {
  const out = {
    url: "",
    outDir: "RECON/network",
    label: "site",
    waitMs: 5000,
    maxBytes: 1_000_000,
    captureBodyPaths: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--url") out.url = argv[++i] || "";
    else if (arg === "--out") out.outDir = argv[++i] || "RECON/network";
    else if (arg === "--label") out.label = argv[++i] || "site";
    else if (arg === "--wait") out.waitMs = Number(argv[++i]);
    else if (arg === "--max-bytes") out.maxBytes = Number(argv[++i]);
    else if (arg === "--capture-body-path") out.captureBodyPaths.push(argv[++i] || "");
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  if (!Number.isFinite(out.waitMs) || out.waitMs < 0) throw new Error("--wait must be a non-negative number.");
  if (!Number.isFinite(out.maxBytes) || out.maxBytes <= 0) throw new Error("--max-bytes must be a positive number.");
  if (out.captureBodyPaths.some((pattern) => !pattern)) throw new Error("--capture-body-path requires a path pattern.");
  return out;
}

export function redactHeaders(headers = {}) {
  return Object.fromEntries(Object.entries(headers).map(([name, value]) => [
    name,
    isSensitiveHeader(name) ? REDACTED : value,
  ]));
}

function hasSessionHeaders(headers = {}) {
  return Object.entries(headers).some(([name, value]) => isSensitiveHeader(name) && String(value || "").length > 0);
}

function matchesPattern(url, target, pattern) {
  let candidate = pattern;
  if (/^https?:\/\//i.test(pattern)) {
    const declared = new URL(pattern);
    if (declared.origin !== target.origin) return false;
    candidate = `${declared.pathname}${declared.search}`;
  }
  if (!candidate.startsWith("/")) return false;
  const escaped = candidate.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*");
  return new RegExp(`^${escaped}$`).test(`${url.pathname}${url.search}`);
}

export function bodyCapturePolicy({
  enabled = false,
  targetUrl,
  url,
  patterns = [],
  contentType = "",
  bytes = 0,
  maxBytes = 1_000_000,
  requestHeaders = {},
} = {}) {
  if (!enabled) return { allowed: false, reason: "Body capture is disabled by default." };
  let target;
  let resource;
  try {
    target = new URL(targetUrl);
    resource = new URL(url);
  } catch {
    return { allowed: false, reason: "A valid target and resource URL are required." };
  }
  if (resource.origin !== target.origin) return { allowed: false, reason: "Body capture is limited to same-origin resources." };
  if (!patterns.some((pattern) => matchesPattern(resource, target, pattern))) {
    return { allowed: false, reason: "Resource does not match a declared public path pattern." };
  }
  if (hasSessionHeaders(requestHeaders)) {
    return { allowed: false, reason: "Authenticated or session-bearing traffic cannot be body-captured." };
  }
  if (!SAFE_CONTENT_TYPE.test(contentType)) return { allowed: false, reason: "Content type is not approved for textual body capture." };
  if (!Number.isFinite(bytes) || bytes < 0 || bytes > maxBytes) return { allowed: false, reason: "Body size exceeds the declared capture bound." };
  return { allowed: true, reason: "Declared same-origin public textual body." };
}

function redactScalar(value) {
  return String(value)
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[REDACTED_PHONE]")
    .replace(/\b(?:bearer|basic)\s+[A-Za-z0-9._~+\/-]+=*/gi, REDACTED)
    .replace(/\b(password|passwd|passcode|access[_-]?token|refresh[_-]?token|api[_-]?key|csrf[_-]?token|xsrf[_-]?token|secret)\s*[:=]\s*([^&\s,;]+)/gi, `$1=${REDACTED}`);
}

function redactStructured(value, key = "") {
  if (isSensitiveName(key)) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => redactStructured(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redactStructured(item, name)]));
  }
  return typeof value === "string" ? redactScalar(value) : value;
}

export function sanitizeFixtureBody(body, contentType = "") {
  const text = Buffer.isBuffer(body) ? body.toString("utf8") : String(body);
  try {
    if (/json/i.test(contentType)) {
      return { safe: true, text: `${JSON.stringify(redactStructured(JSON.parse(text)), null, 2)}\n` };
    }
    if (/application\/x-www-form-urlencoded/i.test(contentType)) {
      const input = new URLSearchParams(text);
      const output = new URLSearchParams();
      for (const [name, value] of input) output.append(name, isSensitiveName(name) ? REDACTED : redactScalar(value));
      return { safe: true, text: output.toString() };
    }
    if (/text\/plain|application\/graphql/i.test(contentType)) {
      return { safe: true, text: redactScalar(text) };
    }
  } catch (error) {
    return { safe: false, text: "", reason: `Structured redaction failed: ${error.message}` };
  }
  return { safe: false, text: "", reason: "Content type cannot be safely redacted." };
}

export function safeRequestEvidence(request) {
  return {
    url: request.url(),
    method: request.method(),
    resourceType: request.resourceType(),
    headers: redactHeaders(request.headers()),
  };
}

function safeFixtureName(url, contentType) {
  const parsed = new URL(url);
  const cleanPath = parsed.pathname.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "response";
  const hash = crypto.createHash("sha1").update(url).digest("hex").slice(0, 10);
  const ext = contentType.includes("json") ? ".json" : ".txt";
  return `${cleanPath}-${hash}${ext}`;
}

export async function runNetworkCapture(args) {
  const target = new URL(args.url);
  if (target.username || target.password) throw new Error("Authenticated target URLs are outside the normal capture boundary.");
  const outDir = path.resolve(args.outDir);
  const fixturesDir = path.join(outDir, "fixtures");
  fs.mkdirSync(outDir, { recursive: true });

  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const requests = [];
  const responses = [];
  const requestByObject = new WeakMap();

  page.on("request", (request) => {
    const entry = safeRequestEvidence(request);
    const body = request.postData();
    const contentType = request.headers()["content-type"] || "";
    if (body) {
      const policy = bodyCapturePolicy({
        enabled: args.captureBodyPaths.length > 0,
        targetUrl: args.url,
        url: request.url(),
        patterns: args.captureBodyPaths,
        contentType,
        bytes: Buffer.byteLength(body),
        maxBytes: args.maxBytes,
        requestHeaders: request.headers(),
      });
      const sanitized = policy.allowed ? sanitizeFixtureBody(body, contentType) : { safe: false };
      if (policy.allowed && sanitized.safe) entry.body = sanitized.text;
      entry.bodyPolicy = sanitized.safe ? policy.reason : (sanitized.reason || policy.reason);
    }
    requests.push(entry);
    requestByObject.set(request, entry);
  });

  page.on("response", async (response) => {
    const request = response.request();
    const headers = response.headers();
    const contentType = headers["content-type"] || "";
    const entry = {
      url: response.url(),
      status: response.status(),
      ok: response.ok(),
      method: request.method(),
      resourceType: request.resourceType(),
      contentType,
      headers: redactHeaders(headers),
      fixture: "",
      error: "",
    };
    if (["xhr", "fetch"].includes(request.resourceType()) && args.captureBodyPaths.length > 0) {
      try {
        const body = await response.body();
        const policy = bodyCapturePolicy({
          enabled: true,
          targetUrl: args.url,
          url: response.url(),
          patterns: args.captureBodyPaths,
          contentType,
          bytes: body.length,
          maxBytes: args.maxBytes,
          requestHeaders: request.headers(),
        });
        if (!policy.allowed) entry.error = policy.reason;
        else {
          const sanitized = sanitizeFixtureBody(body, contentType);
          if (!sanitized.safe) entry.error = sanitized.reason;
          else {
            fs.mkdirSync(fixturesDir, { recursive: true });
            const file = path.join(fixturesDir, safeFixtureName(response.url(), contentType));
            fs.writeFileSync(file, sanitized.text);
            entry.fixture = path.relative(outDir, file);
            entry.bytes = Buffer.byteLength(sanitized.text);
          }
        }
      } catch (error) {
        entry.error = error.message;
      }
    }
    responses.push(entry);
  });

  try {
    await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForLoadState("networkidle", { timeout: args.waitMs }).catch(() => {});
    if (args.waitMs > 0) await page.waitForTimeout(args.waitMs);
  } finally {
    await browser.close();
  }

  const manifest = {
    label: args.label,
    url: args.url,
    capturedAt: new Date().toISOString(),
    policy: {
      requestAndResponseBodies: args.captureBodyPaths.length ? "declared-public-paths-only" : "omitted",
      captureBodyPaths: args.captureBodyPaths,
      authenticatedTraffic: "blocked-from-body-capture",
    },
    requestCount: requests.length,
    responseCount: responses.length,
    fixtureCount: responses.filter((response) => response.fixture).length,
    requests,
    responses,
  };
  const manifestFile = path.join(outDir, `${args.label}-network.json`);
  fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifestFile;
}

if (isMain(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help || !args.url) {
      usage();
      process.exit(args.help ? 0 : 1);
    }
    console.log(await runNetworkCapture(args));
  } catch (error) {
    console.error(`network-capture failed: ${error.message}`);
    process.exit(1);
  }
}
