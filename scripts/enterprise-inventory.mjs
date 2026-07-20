#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { artifactPaths } from "./lib/artifacts.mjs";
import { buildContentInventory, buildTemplateMap, classifyPageType, templateFamily } from "./lib/enterprise.mjs";

function usage() {
  console.log("Usage: node scripts/enterprise-inventory.mjs --project <dir> --routes <route-map.json> [--recon <recon.json>]");
}

function parseArgs(argv) {
  const args = { projectDir: "", routes: "", recon: "" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--project") args.projectDir = argv[++index] || "";
    else if (arg === "--routes") args.routes = argv[++index] || "";
    else if (arg === "--recon") args.recon = argv[++index] || "";
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  return args;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
}

function reconSignals(recon) {
  return (recon?.captures || []).map((capture) => capture.signals).filter(Boolean);
}

function matchingRecon(route, signals) {
  return signals.find((signal) => signal.href === route.url) || signals.find((signal) => signal.href === route.canonical) || {};
}

function observedArray(value) {
  return Array.isArray(value) ? value : [];
}

function routeOrReconArray(routeValue, reconValue) {
  const routeItems = observedArray(routeValue);
  return routeItems.length > 0 ? routeItems : observedArray(reconValue);
}

function enrichRoute(route, signals) {
  const recon = matchingRecon(route, signals);
  const merged = { ...recon, ...route };
  const pageType = classifyPageType(merged);
  return {
    ...route,
    canonical: route.canonical || recon.canonical || "",
    locale: route.locale || route.lang || recon.locale || recon.lang || "",
    pageType,
    templateFamily: templateFamily(pageType),
    inScope: route.inScope ?? true,
    robots: route.robots || recon.robots || "",
    openGraph: { ...(recon.openGraph || {}), ...(route.openGraph || {}) },
    structuredDataTypes: routeOrReconArray(route.structuredDataTypes, recon.structuredDataTypes),
    forms: routeOrReconArray(route.forms, recon.forms),
    images: routeOrReconArray(route.images, recon.images),
    downloads: routeOrReconArray(route.downloads, recon.downloads),
  };
}

function preserveSkipped(routes) {
  return observedArray(routes).map((route) => ({
    ...route,
    canonical: route.canonical || "",
    locale: route.locale || route.lang || "",
    pageType: route.pageType || classifyPageType(route),
    templateFamily: route.templateFamily || templateFamily(route.pageType || classifyPageType(route)),
    inScope: false,
    robots: route.robots || "",
    openGraph: route.openGraph || {},
    structuredDataTypes: observedArray(route.structuredDataTypes),
    forms: observedArray(route.forms),
    images: observedArray(route.images),
    downloads: observedArray(route.downloads),
  }));
}

function buildSiteInventory(source, routes, skipped) {
  const sites = new Map();
  for (const route of routes) {
    try {
      const origin = new URL(route.url).origin;
      if (!sites.has(origin)) sites.set(origin, { url: origin, locales: [], routeCount: 0, skippedRouteCount: 0 });
      const site = sites.get(origin);
      site.routeCount += 1;
      if (route.locale && !site.locales.includes(route.locale)) site.locales.push(route.locale);
    } catch {}
  }
  for (const route of skipped) {
    try {
      const origin = new URL(route.url).origin;
      if (!sites.has(origin)) sites.set(origin, { url: origin, locales: [], routeCount: 0, skippedRouteCount: 0 });
      sites.get(origin).skippedRouteCount += 1;
    } catch {}
  }
  if (sites.size === 0 && source.url) {
    try { sites.set(new URL(source.url).origin, { url: new URL(source.url).origin, locales: [], routeCount: 0, skippedRouteCount: 0 }); } catch {}
  }
  return { schemaVersion: 1, status: "complete", sites: [...sites.values()] };
}

function writeJsonAtomically(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(temporary, file);
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.projectDir || !args.routes) {
    usage();
    process.exit(args.help ? 0 : 1);
  }
  const source = readJson(args.routes);
  const recon = args.recon ? readJson(args.recon) : {};
  const routes = observedArray(source.routes).map((route) => enrichRoute(route, reconSignals(recon)));
  const skipped = preserveSkipped(source.skipped);
  const routeMap = {
    ...source,
    schemaVersion: source.schemaVersion || 1,
    status: "complete",
    routes,
    skipped,
  };
  const paths = artifactPaths(args.projectDir);
  writeJsonAtomically(paths.siteInventory, buildSiteInventory(source, routes, skipped));
  writeJsonAtomically(paths.routeMap, routeMap);
  writeJsonAtomically(paths.templateMap, buildTemplateMap(routes));
  writeJsonAtomically(paths.contentInventory, buildContentInventory(routes));
  console.log(paths.root);
} catch (error) {
  console.error(`enterprise-inventory failed: ${error.message}`);
  process.exit(1);
}
