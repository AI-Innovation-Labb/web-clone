#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { loadPlaywright, launchChromium } from "./lib/playwright-loader.mjs";
import { normalizeObservableState, semanticObservableHash } from "./lib/observable-state.mjs";
import { evaluateRobots, fetchRobotsPolicy } from "./lib/robots-policy.mjs";
import { sanitizeUrl } from "./network-capture.mjs";

function usage() {
  console.log(`Usage:
  node scripts/interaction-probe.mjs --url <url> --out RECON/interactions [--label original] [--max-clicks 12] [--max-hovers 8] [--wait 800] [--width 1440]

Exercises scroll, hover, safe clicks, and canvas drag gestures, then saves screenshots plus state/network evidence.
`);
}

function parseArgs(argv) {
  const out = {
    url: "",
    outDir: "RECON/interactions",
    label: "site",
    maxClicks: 12,
    maxHovers: 8,
    waitMs: 800,
    width: 1440,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--url") out.url = argv[++i] || "";
    else if (arg === "--out") out.outDir = argv[++i] || "RECON/interactions";
    else if (arg === "--label") out.label = argv[++i] || "site";
    else if (arg === "--max-clicks") out.maxClicks = Number(argv[++i]);
    else if (arg === "--max-hovers") out.maxHovers = Number(argv[++i]);
    else if (arg === "--wait") out.waitMs = Number(argv[++i]);
    else if (arg === "--width") out.width = Number(argv[++i]);
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  if (!Number.isInteger(out.maxClicks) || out.maxClicks < 0) throw new Error("--max-clicks must be a non-negative integer.");
  if (!Number.isInteger(out.maxHovers) || out.maxHovers < 0) throw new Error("--max-hovers must be a non-negative integer.");
  if (!Number.isFinite(out.waitMs) || out.waitMs < 0) throw new Error("--wait must be a non-negative number.");
  if (!Number.isFinite(out.width) || out.width <= 0) throw new Error("--width must be a positive number.");
  return out;
}

function shortHash(value) {
  return crypto.createHash("sha1").update(value).digest("hex").slice(0, 10);
}

function safeFileName(label) {
  return label.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "step";
}

function markdown(result) {
  const lines = [
    `# ${result.label} interaction probe`,
    "",
    `- URL: ${result.url}`,
    `- Actions: ${result.actions.length}`,
    `- Console errors: ${result.consoleErrors.length}`,
    `- Network events: ${result.network.length}`,
    "",
    "## Actions",
    "| # | Type | Target | Changed | URL after | Screenshot |",
    "|---:|---|---|---:|---|---|",
  ];
  result.actions.forEach((action, index) => {
    lines.push(`| ${index + 1} | ${action.type} | ${String(action.target || "").replaceAll("|", "\\|")} | ${action.changed ? "yes" : "no"} | ${action.after.url.replaceAll("|", "\\|")} | ${action.screenshot || ""} |`);
  });
  if (result.findings.length) {
    lines.push("");
    lines.push("## Findings");
    for (const finding of result.findings) lines.push(`- ${finding}`);
  }
  return `${lines.join("\n")}\n`;
}

async function snapshot(page) {
  return page.evaluate(() => {
    const text = (node) => (node?.textContent || "").trim().replace(/\s+/g, " ");
    const visible = (selector) => Array.from(document.querySelectorAll(selector)).filter((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    }).length;
    const bodyText = document.body?.innerText || "";
    const html = document.documentElement.outerHTML;
    return {
      url: location.href,
      title: document.title || "",
      activeElement: document.activeElement?.tagName?.toLowerCase() || "",
      scrollY: Math.round(window.scrollY),
      bodyTextChars: bodyText.length,
      bodyTextStart: bodyText.trim().replace(/\s+/g, " ").slice(0, 500),
      counts: {
        dialogs: visible("dialog,[role='dialog'],[aria-modal='true']"),
        popovers: visible("[popover],.popover,.modal,.drawer,.menu,[role='menu']"),
        canvases: document.querySelectorAll("canvas").length,
        videos: document.querySelectorAll("video").length,
        buttons: document.querySelectorAll("button,[role='button']").length,
        forms: document.forms.length,
      },
      htmlHash: "__HASH_PLACEHOLDER__",
      htmlLength: html.length,
    };
  });
}

async function hashSnapshot(page, state) {
  const hashes = await page.evaluate(() => {
    const hash = (value) => {
      let result = 0;
      for (let index = 0; index < value.length; index += 1) result = ((result << 5) - result + value.charCodeAt(index)) | 0;
      return String(result);
    };
    const root = document.documentElement.cloneNode(true);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    const comments = [];
    while (walker.nextNode()) comments.push(walker.currentNode);
    for (const comment of comments) comment.remove();
    const html = root.outerHTML;
    const semanticAttributes = ["open", "hidden", "aria-hidden", "aria-expanded", "aria-selected", "aria-checked", "aria-pressed", "aria-modal", "popover", "selected", "checked", "disabled"];
    const visible = (node) => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth) return false;
      if (node.hidden || node.getAttribute("aria-hidden") === "true" || style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0 || style.pointerEvents === "none") return false;
      const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
      const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1);
      const hit = document.elementFromPoint(x, y);
      return Boolean(hit && (hit === node || node.contains(hit) || hit.contains(node)));
    };
    const describe = (node, matchKey = "", kind = "") => {
      const attributes = Object.fromEntries(semanticAttributes
        .filter((name) => node.hasAttribute(name))
        .map((name) => [name, node.getAttribute(name) || true]));
      const native = {};
      if ("checked" in node) native.checked = Boolean(node.checked);
      if ("open" in node) native.open = Boolean(node.open);
      if ("selected" in node) native.selected = Boolean(node.selected);
      if ("disabled" in node) native.disabled = Boolean(node.disabled);
      return {
        matchKey,
        controlId: node.id || "",
        kind,
        visible: visible(node),
        attributes,
        native,
      };
    };
    const overlayNodes = Array.from(document.querySelectorAll("dialog,[role='dialog'],[aria-modal='true'],[popover],.popover,.modal,.drawer,.menu,[role='menu']"));
    const domPath = (node) => {
      const parts = [];
      for (let current = node; current && current.parentElement && parts.length < 6; current = current.parentElement) {
        const siblings = Array.from(current.parentElement.children).filter((candidate) => candidate.tagName === current.tagName);
        parts.unshift(`${current.tagName.toLowerCase()}:${siblings.indexOf(current) + 1}`);
      }
      return parts.join(">");
    };
    const overlays = overlayNodes.map((node) => {
      const kind = node.getAttribute("role") || node.tagName.toLowerCase();
      return describe(node, node.id ? `id:${node.id}` : `path:${domPath(node)}`, kind);
    });
    return { htmlHash: hash(html), observableState: { overlays } };
  });
  return { ...state, htmlHash: hashes.htmlHash, observableState: hashes.observableState, semanticHash: semanticObservableHash(hashes.observableState) };
}

async function candidates(page) {
  return page.evaluate(() => {
    function selectorFor(node) {
      if (node.id && !/\s/.test(node.id)) return `#${CSS.escape(node.id)}`;
      const parts = [];
      let current = node;
      while (current && current.nodeType === Node.ELEMENT_NODE && parts.length < 6) {
        const tag = current.tagName.toLowerCase();
        const parent = current.parentElement;
        if (!parent) {
          parts.unshift(tag);
          break;
        }
        const sameTag = Array.from(parent.children).filter((child) => child.tagName === current.tagName);
        const index = sameTag.indexOf(current) + 1;
        parts.unshift(`${tag}:nth-of-type(${index})`);
        current = parent;
      }
      return parts.join(" > ");
    }
    const text = (node) => (node.innerText || node.textContent || node.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ");
    const visible = (node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width >= 8 && rect.height >= 8 && style.visibility !== "hidden" && style.display !== "none";
    };
    const interactiveNodes = Array.from(document.querySelectorAll("button,a[href],summary,input,textarea,select,[role='button'],[tabindex]"));
    const interactive = interactiveNodes
      .filter(visible)
      .slice(0, 80)
      .map((node) => {
        const rect = node.getBoundingClientRect();
        const tag = node.tagName.toLowerCase();
        const href = node.href || node.getAttribute("href") || "";
        const safeClick = tag === "button" || tag === "summary" || node.getAttribute("role") === "button" || href.startsWith("#") || href.startsWith(location.origin);
        return {
          selector: selectorFor(node),
          tag,
          type: node.getAttribute("type") || "",
          role: node.getAttribute("role") || "",
          actionKey: `click:${tag}:${node.getAttribute("role") || "none"}:${node.getAttribute("type") || "none"}`,
          ariaControls: node.getAttribute("aria-controls") || "",
          href,
          text: text(node).slice(0, 120),
          ariaLabel: node.getAttribute("aria-label") || "",
          safeClick,
          rect: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        };
      });
    const canvases = Array.from(document.querySelectorAll("canvas")).filter(visible).slice(0, 4).map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        selector: selectorFor(node),
        rect: {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      };
    });
    return { interactive, canvases };
  });
}

function hasChanged(before, after) {
  if (before.url !== after.url) return true;
  if (before.htmlHash !== after.htmlHash) return true;
  if (before.scrollY !== after.scrollY) return true;
  return JSON.stringify(before.counts) !== JSON.stringify(after.counts);
}

async function freshPage(browser, args, network, consoleErrors, acquisitionPolicy, blockedByPolicy) {
  const page = await browser.newPage({ viewport: { width: args.width, height: 900 }, deviceScaleFactor: 1 });
  const targetOrigin = new URL(args.url).origin;
  await page.route("**/*", async (route) => {
    const requestUrl = route.request().url();
    try {
      const parsed = new URL(requestUrl);
      if (parsed.origin === targetOrigin) {
        const decision = evaluateRobots(acquisitionPolicy.content, `${parsed.pathname}${parsed.search}`, acquisitionPolicy.userAgent);
        if (!decision.allowed) {
          blockedByPolicy.push({ url: sanitizeUrl(requestUrl), reason: decision.reason });
          await route.abort("blockedbyclient");
          return;
        }
      }
    } catch {}
    await route.continue();
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("response", (response) => {
    const request = response.request();
    if (["xhr", "fetch"].includes(request.resourceType())) {
      network.push({ url: sanitizeUrl(response.url()), status: response.status(), method: request.method(), resourceType: request.resourceType() });
    }
  });
  await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  if (args.waitMs > 0) await page.waitForTimeout(args.waitMs);
  return page;
}

function sanitizeStateUrl(state) {
  if (!state || typeof state !== "object") return state;
  return { ...state, url: state.url ? sanitizeUrl(state.url) : state.url };
}

function sanitizeActionUrls(action) {
  return {
    ...action,
    before: sanitizeStateUrl(action.before),
    after: sanitizeStateUrl(action.after),
    ...(action.observable ? { observable: sanitizeStateUrl(action.observable) } : {}),
    ...(action.meta ? {
      meta: { ...action.meta, href: action.meta.href ? sanitizeUrl(action.meta.href) : action.meta.href },
    } : {}),
  };
}

async function captureAction(page, outDir, index, action, before) {
  if (action.type === "scroll") {
    await page.evaluate((ratio) => window.scrollTo({ top: Math.round((document.documentElement.scrollHeight - window.innerHeight) * ratio), behavior: "instant" }), action.ratio);
  } else if (action.type === "hover") {
    await page.locator(action.selector).first().hover({ timeout: 3000 });
  } else if (action.type === "click") {
    await page.locator(action.selector).first().click({ timeout: 4000 });
  } else if (action.type === "canvas-drag") {
    const rect = action.rect;
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + Math.min(180, rect.width * 0.25), y + Math.min(120, rect.height * 0.2), { steps: 8 });
    await page.mouse.up();
  }
  await page.waitForTimeout(450);
  const after = await hashSnapshot(page, await snapshot(page));
  const screenshotName = `${String(index + 1).padStart(2, "0")}-${safeFileName(`${action.type}-${action.target || action.selector || "page"}`)}-${shortHash(JSON.stringify(action))}.png`;
  const screenshotPath = path.join(outDir, "screenshots", screenshotName);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  const countKeys = new Set([...Object.keys(before.counts || {}), ...Object.keys(after.counts || {})]);
  const actedTargetState = action.selector ? await page.locator(action.selector).first().evaluate((node) => {
    const attributes = Object.fromEntries(["open", "hidden", "aria-hidden", "aria-expanded", "aria-selected", "aria-checked", "aria-pressed", "aria-modal", "popover", "selected", "checked", "disabled"]
      .filter((name) => node.hasAttribute(name)).map((name) => [name, node.getAttribute(name) || true]));
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    const native = {};
    if ("checked" in node) native.checked = Boolean(node.checked);
    if ("open" in node) native.open = Boolean(node.open);
    if ("selected" in node) native.selected = Boolean(node.selected);
    if ("disabled" in node) native.disabled = Boolean(node.disabled);
    return { tag: node.tagName.toLowerCase(), role: node.getAttribute("role") || "", inputType: node.getAttribute("type") || "", visible: Boolean(rect.width && rect.height) && !node.hidden && style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0, attributes, native };
  }).catch(() => ({ removed: true })) : {};
  const overlayState = ({ visible, attributes, native }) => ({ visible, attributes, native });
  const beforeOverlays = new Map((before.observableState.overlays || []).map((overlay) => [overlay.matchKey, overlay]));
  const afterOverlays = new Map((after.observableState.overlays || []).map((overlay) => [overlay.matchKey, overlay]));
  // Count each overlay identity once across the transition, not once per snapshot.
  const overlaysByKey = new Map([...beforeOverlays, ...afterOverlays]);
  const overlayKinds = [...overlaysByKey.values()].reduce((counts, overlay) => {
    counts.set(overlay.kind, (counts.get(overlay.kind) || 0) + 1);
    return counts;
  }, new Map());
  const overlays = [...new Set([...beforeOverlays.keys(), ...afterOverlays.keys()])].map((key) => {
    const previous = beforeOverlays.get(key);
    const next = afterOverlays.get(key);
    const controlsId = action.meta?.ariaControls || "";
    const controlled = Boolean(controlsId) && (previous?.controlId === controlsId || next?.controlId === controlsId);
    const beforeState = previous ? overlayState(previous) : null;
    const afterState = next ? overlayState(next) : null;
    if (!controlled && JSON.stringify(beforeState) === JSON.stringify(afterState)) return null;
    return {
      ...(controlled ? { binding: "controlled-overlay" } : (overlayKinds.get(next?.kind || previous?.kind || "") === 1 ? { binding: `single-unbound:${next?.kind || previous?.kind || ""}` } : {})),
      kind: next?.kind || previous?.kind || "",
      before: beforeState,
      after: afterState,
      added: !previous,
      removed: !next,
    };
  }).filter(Boolean);
  const ambiguousKinds = [...new Set(overlays.filter((overlay) => !overlay.binding && overlayKinds.get(overlay.kind) > 1).map((overlay) => overlay.kind))];
  const observableState = normalizeObservableState({
    actedTarget: {
      actionKey: action.meta?.actionKey
        ? action.meta.actionKey.replace(/^click:/, `${action.type}:`)
        : `${action.type}:page`,
      state: actedTargetState,
    },
    overlays,
  });
  const observable = {
    changed: hasChanged(before, after),
    url: after.url,
    state: action.state || action.meta?.state || "",
    activeElement: after.activeElement || "",
    scrollDelta: Number.isFinite(after.scrollY) && Number.isFinite(before.scrollY) ? after.scrollY - before.scrollY : null,
    resultingHash: after.htmlHash || "",
    semanticState: observableState,
    semanticHash: semanticObservableHash(observableState),
    ambiguous: ambiguousKinds.length > 0,
    ambiguityReason: ambiguousKinds.length ? `Multiple unbound ${ambiguousKinds.join(", ")} overlays changed.` : "",
    countDelta: Object.fromEntries([...countKeys].sort().map((key) => [
      key,
      Number(after.counts?.[key] || 0) - Number(before.counts?.[key] || 0),
    ])),
  };
  return {
    ...action,
    before,
    after,
    changed: observable.changed,
    observable,
    screenshot: path.relative(outDir, screenshotPath),
  };
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.url) {
    usage();
    process.exit(args.help ? 0 : 1);
  }

  const acquisitionPolicy = await fetchRobotsPolicy(args.url);
  if (!acquisitionPolicy.allowed) throw new Error(`Acquisition blocked: ${acquisitionPolicy.reason}`);
  const target = new URL(args.url);
  const targetDecision = evaluateRobots(acquisitionPolicy.content, `${target.pathname}${target.search}`, acquisitionPolicy.userAgent);
  if (!targetDecision.allowed) throw new Error(`Acquisition blocked: ${targetDecision.reason}`);

  const outDir = path.resolve(args.outDir);
  fs.mkdirSync(path.join(outDir, "screenshots"), { recursive: true });

  const { chromium } = loadPlaywright();
  const browser = await launchChromium(chromium);
  const network = [];
  const consoleErrors = [];
  const blockedByPolicy = [];

  const seedPage = await freshPage(browser, args, network, consoleErrors, acquisitionPolicy, blockedByPolicy);
  const initial = await hashSnapshot(seedPage, await snapshot(seedPage));
  const discovered = await candidates(seedPage);
  await seedPage.screenshot({ path: path.join(outDir, "screenshots", "00-initial.png"), fullPage: true });
  await seedPage.close();

  const actions = [
    { type: "scroll", target: "middle", ratio: 0.5 },
    { type: "scroll", target: "bottom", ratio: 1 },
    ...discovered.interactive.slice(0, args.maxHovers).map((item) => ({ type: "hover", target: item.text || item.ariaLabel || item.selector, selector: item.selector, meta: item })),
    ...discovered.interactive.filter((item) => item.safeClick).slice(0, args.maxClicks).map((item) => ({ type: "click", target: item.text || item.ariaLabel || item.selector, selector: item.selector, meta: item })),
    ...discovered.canvases.map((item) => ({ type: "canvas-drag", target: item.selector, selector: item.selector, rect: item.rect })),
  ];

  const results = [];
  for (let index = 0; index < actions.length; index += 1) {
    const page = await freshPage(browser, args, network, consoleErrors, acquisitionPolicy, blockedByPolicy);
    const before = await hashSnapshot(page, await snapshot(page));
    try {
      results.push(await captureAction(page, outDir, index, actions[index], before));
    } catch (error) {
      results.push({
        ...actions[index],
        before,
        after: before,
        changed: false,
        screenshot: "",
        error: error.message,
      });
    } finally {
      await page.close();
    }
  }

  await browser.close();

  const changedCount = results.filter((action) => action.changed).length;
  const findings = [
    `${discovered.interactive.length} visible interactive candidates discovered`,
    `${discovered.canvases.length} visible canvas targets discovered`,
    `${changedCount}/${results.length} actions changed DOM, URL, scroll, or visible overlay counts`,
  ];
  if (discovered.canvases.length) findings.push("Canvas drag evidence exists; inspect screenshots before simplifying WebGL/Canvas behavior.");

  const result = {
    label: args.label,
    url: sanitizeUrl(args.url),
    capturedAt: new Date().toISOString(),
    policy: acquisitionPolicy,
    blockedByPolicy,
    initial: sanitizeStateUrl(initial),
    discovered: {
      ...discovered,
      interactive: discovered.interactive.map((item) => ({
        ...item,
        href: item.href ? sanitizeUrl(item.href) : item.href,
      })),
    },
    actions: results.map(sanitizeActionUrls),
    network,
    consoleErrors,
    findings,
  };
  const jsonFile = path.join(outDir, `${args.label}-interactions.json`);
  const mdFile = path.join(outDir, `${args.label}-interactions.md`);
  fs.writeFileSync(jsonFile, `${JSON.stringify(result, null, 2)}\n`);
  fs.writeFileSync(mdFile, markdown(result));
  console.log(jsonFile);
} catch (error) {
  console.error(`interaction-probe failed: ${error.message}`);
  process.exit(1);
}
