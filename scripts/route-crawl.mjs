#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { loadPlaywright, launchChromium } from "./lib/playwright-loader.mjs";
import { isLegalPage } from "./lib/enterprise.mjs";
import { evaluateRobots, fetchRobotsPolicy } from "./lib/robots-policy.mjs";
import { isMain } from "./lib/runtime.mjs";

function usage() {
  console.log(`Usage:
  node scripts/route-crawl.mjs --url <url> --out RECON/routes [--label original] [--max-pages 25] [--max-depth 2] [--width 1440] [--wait 800] [--allow-subdomains]

Crawls same-site internal links, captures a screenshot per route, and writes a route map.
`);
}

export function parseArgs(argv) {
  const out = {
    url: "",
    outDir: "RECON/routes",
    label: "site",
    maxPages: 25,
    maxDepth: 2,
    width: 1440,
    waitMs: 800,
    allowSubdomains: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--url") out.url = argv[++i] || "";
    else if (arg === "--out") out.outDir = argv[++i] || "RECON/routes";
    else if (arg === "--label") out.label = argv[++i] || "site";
    else if (arg === "--max-pages") out.maxPages = Number(argv[++i]);
    else if (arg === "--max-depth") out.maxDepth = Number(argv[++i]);
    else if (arg === "--width") out.width = Number(argv[++i]);
    else if (arg === "--wait") out.waitMs = Number(argv[++i]);
    else if (arg === "--allow-subdomains") out.allowSubdomains = true;
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  if (!Number.isInteger(out.maxPages) || out.maxPages <= 0) throw new Error("--max-pages must be a positive integer.");
  if (!Number.isInteger(out.maxDepth) || out.maxDepth < 0) throw new Error("--max-depth must be a non-negative integer.");
  if (!Number.isFinite(out.width) || out.width <= 0) throw new Error("--width must be a positive number.");
  if (!Number.isFinite(out.waitMs) || out.waitMs < 0) throw new Error("--wait must be a non-negative number.");
  return out;
}

export async function captureWithRetry(capture) {
  let last = { ok: false, status: 0, reason: "Capture failed." };
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      last = await capture(attempt);
    } catch (error) {
      last = { ok: false, status: Number(error.status) || 0, reason: error.message };
    }
    if (last.ok) {
      return {
        ...last,
        captureStatus: "captured",
        attemptCount: attempt,
        reason: "",
        retryResult: attempt === 2 ? { attempt, status: last.status || 0, captureStatus: "captured", reason: "" } : null,
      };
    }
  }
  return {
    ...last,
    captureStatus: "failed",
    attemptCount: 2,
    retryResult: { attempt: 2, status: last.status || 0, captureStatus: "failed", reason: last.reason || "Capture failed." },
  };
}

function normalizeUrl(rawUrl, baseUrl) {
  try {
    const url = new URL(rawUrl, baseUrl);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    url.hash = "";
    url.searchParams.sort();
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

function sameSite(candidate, origin, allowSubdomains) {
  const url = new URL(candidate);
  const root = new URL(origin);
  if (url.origin === root.origin) return true;
  return allowSubdomains && url.hostname.endsWith(`.${root.hostname}`);
}

function routeFileName(url) {
  const parsed = new URL(url);
  const clean = `${parsed.hostname}${parsed.pathname}`.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "route";
  const hash = crypto.createHash("sha1").update(url).digest("hex").slice(0, 8);
  return `${clean}-${hash}.png`;
}

function summarizeMarkdown(result) {
  const lines = [
    `# ${result.label} route map`,
    "",
    `- URL: ${result.url}`,
    `- Captured routes: ${result.routes.length}`,
    `- Max depth: ${result.maxDepth}`,
    `- Max pages: ${result.maxPages}`,
    "",
    "## Routes",
    "| Depth | Status | Path | Title | H1 | Links | Screenshot |",
    "|---:|---:|---|---|---|---:|---|",
  ];
  for (const route of result.routes) {
    const url = new URL(route.url);
    const pathLabel = `${url.pathname}${url.search}`;
    lines.push(`| ${route.depth} | ${route.status || ""} | ${pathLabel || "/"} | ${route.title.replaceAll("|", "\\|")} | ${route.h1.join(" / ").replaceAll("|", "\\|")} | ${route.linkCount} | ${route.screenshot} |`);
  }
  if (result.failed.length || result.skipped.length) {
    lines.push("");
    lines.push("## Skipped / Failed");
    for (const item of [...result.failed, ...result.skipped].slice(0, 80)) {
      lines.push(`- ${item.url} · ${item.reason}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

async function collectPage(page) {
  return page.evaluate(() => {
    const text = (node) => (node?.textContent || "").trim().replace(/\s+/g, " ");
    const sourceUrl = (node) => node.currentSrc || node.src || node.getAttribute("src") || "";
    const links = Array.from(document.querySelectorAll("a[href]")).map((a) => ({
      href: a.href,
      text: text(a).slice(0, 120),
    }));
    const headings = Array.from(document.querySelectorAll("h1,h2,h3")).slice(0, 40).map((node) => ({
      tag: node.tagName.toLowerCase(),
      text: text(node).slice(0, 160),
    }));
    const sections = Array.from(document.querySelectorAll("main,article,section,aside,footer")).slice(0, 80).map((node) => ({
      tag: node.tagName.toLowerCase(),
      id: node.id || "",
      heading: text(node.querySelector("h1,h2,h3,h4,h5,h6")).slice(0, 160),
      body: text(node).slice(0, 4000),
    }));
    const bodyCopy = Array.from(document.querySelectorAll("main p,article p,section p,main li,article li,section li"))
      .map((node) => text(node)).filter(Boolean).slice(0, 400);
    const videos = Array.from(document.querySelectorAll("video")).map((video) => ({
      src: sourceUrl(video),
      poster: video.poster || "",
      controls: video.controls,
      autoplay: video.autoplay,
      muted: video.muted,
      loop: video.loop,
      sources: Array.from(video.querySelectorAll("source")).map((source) => ({ src: source.src, type: source.type || "" })),
      tracks: Array.from(video.querySelectorAll("track")).map((track) => ({ src: track.src, kind: track.kind || "", label: track.label || "" })),
    }));
    const media = [
      ...videos.map((video) => ({ type: "video", ...video })),
      ...Array.from(document.querySelectorAll("audio,iframe,object,embed")).map((node) => ({
        type: node.tagName.toLowerCase(),
        src: sourceUrl(node) || node.data || "",
      })),
    ];
    const legalLinks = Array.from(document.querySelectorAll("a[href]")).filter((anchor) =>
      /privacy|terms|legal|cookie|隐私|条款/i.test(`${anchor.href} ${text(anchor)}`),
    ).map((anchor) => ({ text: text(anchor).slice(0, 240), href: anchor.href }));
    const legalBody = text(document.querySelector("main,article") || document.body).slice(0, 20000);
    const structuredDataTypes = Array.from(document.querySelectorAll("script[type='application/ld+json']")).flatMap((node) => {
      try {
        const value = JSON.parse(node.textContent);
        return [value["@type"]].flat().filter(Boolean);
      } catch {
        return [];
      }
    });
    return {
      href: location.href,
      title: document.title || "",
      lang: document.documentElement.lang || "",
      locale: document.documentElement.lang || "",
      metaDescription: document.querySelector("meta[name='description']")?.content || "",
      canonical: document.querySelector("link[rel='canonical']")?.href || "",
      robots: document.querySelector("meta[name='robots']")?.content || "",
      openGraph: Object.fromEntries(Array.from(document.querySelectorAll("meta[property^='og:']"))
        .map((node) => [node.getAttribute("property"), node.content])),
      structuredDataTypes,
      forms: Array.from(document.forms).map((form) => ({
        action: form.action,
        method: form.method,
        fields: Array.from(form.elements).map((field) => ({ name: field.name, type: field.type, required: field.required })),
      })),
      images: Array.from(document.images).map((image) => ({ src: image.currentSrc || image.src, alt: image.alt })),
      downloads: Array.from(document.querySelectorAll("a[download],a[href$='.pdf'],a[href$='.doc'],a[href$='.docx']")).map((a) => a.href),
      sections,
      bodyCopy,
      media,
      videos,
      legalText: "",
      legalLinks,
      contentStatus: {
        copy: sections.some((section) => section.body) || bodyCopy.length ? "observed" : "pending-review",
        media: media.length || document.images.length ? "observed" : "pending-review",
        legal: "not-applicable",
      },
      legalBody,
      h1: Array.from(document.querySelectorAll("h1")).map((node) => text(node)).filter(Boolean).slice(0, 8),
      headings,
      scrollHeight: document.documentElement.scrollHeight,
      counts: {
        links: links.length,
        images: document.images.length,
        canvas: document.querySelectorAll("canvas").length,
        forms: document.forms.length,
        buttons: document.querySelectorAll("button,[role='button']").length,
      },
      links,
    };
  });
}

function writeResult(outDir, result) {
  fs.mkdirSync(outDir, { recursive: true });
  const jsonFile = path.join(outDir, `${result.label}-route-map.json`);
  const mdFile = path.join(outDir, `${result.label}-route-map.md`);
  fs.writeFileSync(jsonFile, `${JSON.stringify(result, null, 2)}\n`);
  fs.writeFileSync(mdFile, summarizeMarkdown(result));
  return jsonFile;
}

export async function runRouteCrawl(args) {
  const startUrl = normalizeUrl(args.url, args.url);
  if (!startUrl) throw new Error(`Invalid URL: ${args.url}`);
  const outDir = path.resolve(args.outDir);
  const screenshotsDir = path.join(outDir, "screenshots");
  fs.mkdirSync(screenshotsDir, { recursive: true });
  const policy = await fetchRobotsPolicy(startUrl);
  const startOrigin = new URL(startUrl).origin;
  const policyCache = new Map([[startOrigin, Promise.resolve({ origin: startOrigin, ...policy })]]);
  const policyForUrl = async (targetUrl) => {
    const origin = new URL(targetUrl).origin;
    if (!policyCache.has(origin)) {
      policyCache.set(origin, fetchRobotsPolicy(targetUrl).then((originPolicy) => ({ origin, ...originPolicy })));
    }
    return policyCache.get(origin);
  };
  const policyDecision = async (targetUrl) => {
    const originPolicy = await policyForUrl(targetUrl);
    if (!originPolicy.allowed && !originPolicy.content) {
      return { allowed: false, reason: originPolicy.reason };
    }
    const parsed = new URL(targetUrl);
    return evaluateRobots(originPolicy.content, `${parsed.pathname}${parsed.search}`, originPolicy.userAgent);
  };
  const policies = async () => Promise.all([...policyCache.values()]);
  const baseResult = {
    schemaVersion: 1,
    label: args.label,
    url: startUrl,
    capturedAt: new Date().toISOString(),
    maxPages: args.maxPages,
    maxDepth: args.maxDepth,
    allowSubdomains: args.allowSubdomains,
    policy,
    policies: await policies(),
    routes: [],
    failed: [],
    skipped: [],
  };
  if (!policy.allowed) {
    const result = { ...baseResult, status: "blocked" };
    return { status: "blocked", jsonFile: writeResult(outDir, result), result };
  }
  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  const page = await browser.newPage({ viewport: { width: args.width, height: 900 }, deviceScaleFactor: 1 });
  const blockedResources = [];
  await page.route("**/*", async (route) => {
    const requestUrl = route.request().url();
    try {
      const parsed = new URL(requestUrl);
      if (sameSite(requestUrl, startUrl, args.allowSubdomains)) {
        const decision = await policyDecision(parsed.href);
        if (!decision.allowed) {
          blockedResources.push({ url: requestUrl, reason: decision.reason });
          await route.abort("blockedbyclient");
          return;
        }
      }
    } catch {}
    await route.continue();
  });
  const queue = [{ url: startUrl, depth: 0, from: "" }];
  const seen = new Set();
  const routes = [];
  const failed = [];
  const skipped = [];
  try {
    while (queue.length && routes.length < args.maxPages) {
      const current = queue.shift();
      if (!current || seen.has(current.url)) continue;
      seen.add(current.url);
      if (current.depth > args.maxDepth) {
        skipped.push({ url: current.url, reason: `depth>${args.maxDepth}`, inScope: false, captureStatus: "skipped" });
        continue;
      }
      if (!sameSite(current.url, startUrl, args.allowSubdomains)) {
        skipped.push({ url: current.url, reason: "external", inScope: false, captureStatus: "skipped" });
        continue;
      }
      const routePolicy = await policyDecision(current.url);
      if (!routePolicy.allowed) {
        skipped.push({ url: current.url, reason: routePolicy.reason, inScope: false, captureStatus: "blocked-by-policy" });
        continue;
      }
      const consoleErrors = [];
      const onConsole = (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      };
      page.on("console", onConsole);
      try {
        const captured = await captureWithRetry(async () => {
          const response = await page.goto(current.url, { waitUntil: "domcontentloaded", timeout: 45000 });
          const status = response?.status() || 0;
          if (status < 200 || status >= 400) return { ok: false, status, reason: `HTTP ${status}` };
          await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
          if (args.waitMs > 0) await page.waitForTimeout(args.waitMs);
          const data = await collectPage(page);
          if (isLegalPage({ url: data.href, title: data.title, h1: data.h1 })) {
            data.legalText = data.legalBody;
            data.contentStatus.legal = data.legalText ? "observed" : "pending-review";
          }
          const screenshotName = routeFileName(current.url);
          const screenshotPath = path.join(screenshotsDir, screenshotName);
          await page.screenshot({ path: screenshotPath, fullPage: true });
          return { ok: true, status, data, screenshot: path.relative(outDir, screenshotPath) };
        });
        if (captured.captureStatus === "failed") {
          const record = {
            url: current.url,
            from: current.from,
            depth: current.depth,
            status: captured.status || 0,
            inScope: true,
            required: true,
            captureStatus: "failed",
            reason: captured.reason,
            attemptCount: captured.attemptCount,
            retryResult: captured.retryResult,
            title: "",
            h1: [],
            linkCount: 0,
            screenshot: "",
          };
          routes.push(record);
          failed.push(record);
          continue;
        }
        const data = captured.data;
        routes.push({
          url: current.url,
          from: current.from,
          depth: current.depth,
          status: captured.status,
          title: data.title,
          lang: data.lang,
          locale: data.locale,
          metaDescription: data.metaDescription,
          canonical: data.canonical,
          inScope: true,
          required: true,
          captureStatus: "captured",
          reason: "",
          attemptCount: captured.attemptCount,
          retryResult: captured.retryResult,
          robots: data.robots,
          openGraph: data.openGraph,
          structuredDataTypes: data.structuredDataTypes,
          forms: data.forms,
          images: data.images,
          downloads: data.downloads,
          sections: data.sections,
          bodyCopy: data.bodyCopy,
          media: data.media,
          videos: data.videos,
          legalText: data.legalText,
          legalLinks: data.legalLinks,
          contentStatus: data.contentStatus,
          h1: data.h1,
          headings: data.headings,
          counts: data.counts,
          linkCount: data.links.length,
          screenshot: captured.screenshot,
          consoleErrors,
        });
        for (const link of data.links) {
          const nextUrl = normalizeUrl(link.href, current.url);
          if (!nextUrl || seen.has(nextUrl)) continue;
          if (!sameSite(nextUrl, startUrl, args.allowSubdomains)) continue;
          queue.push({ url: nextUrl, depth: current.depth + 1, from: current.url });
        }
      } finally {
        page.off("console", onConsole);
      }
    }
  } finally {
    await browser.close();
  }
  const result = {
    ...baseResult,
    status: failed.length ? "partial" : "complete",
    routes,
    failed,
    skipped,
    blockedResources,
    policies: await policies(),
  };
  return { status: result.status, jsonFile: writeResult(outDir, result), result };
}

if (isMain(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help || !args.url) {
      usage();
      process.exit(args.help ? 0 : 1);
    }
    const outcome = await runRouteCrawl(args);
    if (outcome.status === "blocked") throw new Error(`Acquisition blocked: ${outcome.result.policy.reason}. Evidence: ${outcome.jsonFile}`);
    console.log(outcome.jsonFile);
  } catch (error) {
    console.error(`route-crawl failed: ${error.message}`);
    process.exit(1);
  }
}
