#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { artifactPaths, MODES } from "./lib/artifacts.mjs";
import { isMain } from "./lib/runtime.mjs";

const VALID_STATUSES = new Set(["pass", "fail", "manual-review", "not-applicable", "not-run"]);

function usage() {
  console.log(`Usage:
  node scripts/compare-recon.mjs --project <dir> --mode <mode> [--original original-recon.json] [--clone clone-recon.json] [--visual-diff visual-diff.json] [--original-routes route-map.json] [--clone-routes route-map.json] [--original-interactions interactions.json] [--clone-interactions interactions.json] [--out acceptance-report.md]
`);
}

export function parseArgs(argv) {
  const out = {
    project: "",
    mode: "",
    original: "",
    clone: "",
    visualDiff: "",
    originalRoutes: "",
    cloneRoutes: "",
    originalInteractions: "",
    cloneInteractions: "",
    out: "",
  };
  const names = new Map([
    ["--project", "project"], ["--mode", "mode"], ["--original", "original"], ["--clone", "clone"],
    ["--visual-diff", "visualDiff"], ["--original-routes", "originalRoutes"], ["--clone-routes", "cloneRoutes"],
    ["--original-interactions", "originalInteractions"], ["--clone-interactions", "cloneInteractions"], ["--out", "out"],
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") out.help = true;
    else if (names.has(argument)) out[names.get(argument)] = argv[++index] || "";
    else throw new Error(`Unexpected argument: ${argument}`);
  }
  return out;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function readOptionalJson(file) {
  return file ? readJson(file) : null;
}

function routePath(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}` || "/";
  } catch {
    return url || "";
  }
}

function formatNumber(value, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : "n/a";
}

function visualEntries(visualDiff) {
  if (!visualDiff) return [];
  if (Array.isArray(visualDiff)) return visualDiff;
  if (Array.isArray(visualDiff.viewports)) return visualDiff.viewports;
  return [visualDiff];
}

function dimensions(entry) {
  if (entry.viewport?.width && entry.viewport?.height) return entry.viewport;
  if (entry.comparedCanvas?.width && entry.comparedCanvas?.height) return entry.comparedCanvas;
  if (entry.original?.width && entry.original?.height) return entry.original;
  return null;
}

function dimensionMismatch(entry) {
  return entry?.dimensionMismatch === true
    || /dimensions? must match|dimensions? do not match/i.test(String(entry?.error || ""))
    || (entry?.original?.width && entry?.clone?.width
      && (entry.original.width !== entry.clone.width || entry.original.height !== entry.clone.height));
}

function visualAssessment(visualDiff) {
  const entries = visualEntries(visualDiff);
  if (!entries.length) return { status: "not-run", entries: [] };
  if (entries.some(dimensionMismatch)) return { status: "fail", entries, reason: "PNG dimensions must match." };
  const complete = entries.every((entry) => Number.isFinite(entry.diffPixelRatio) && Number.isFinite(entry.ssim));
  if (!complete) return { status: "fail", entries, reason: "Visual metrics are incomplete." };
  const pass = entries.every((entry) => entry.diffPixelRatio <= 0.08 && entry.ssim >= 0.95);
  return {
    status: pass ? "pass" : "fail",
    entries,
    reason: pass ? "All measured viewports met the visual gate." : "At least one viewport missed the visual gate.",
  };
}

function routeAssessment(originalRoutes, cloneRoutes) {
  const hasRouteEvidence = (evidence) => [evidence?.routes, evidence?.skipped, evidence?.failed]
    .some((records) => Array.isArray(records) && records.length > 0);
  const hasOriginalEvidence = hasRouteEvidence(originalRoutes);
  const hasCloneEvidence = hasRouteEvidence(cloneRoutes);
  if (!hasOriginalEvidence && !hasCloneEvidence) {
    return { status: "not-run", original: [], clone: [], missing: [], failed: [], coverage: "n/a" };
  }
  const isUsableRoute = (route) => typeof route?.url === "string"
    && route.url.length > 0
    && Number.isFinite(route.status)
    && route.status >= 200
    && route.status < 400;
  const original = (originalRoutes?.routes || []).filter(isUsableRoute);
  const clone = (cloneRoutes?.routes || []).filter(isUsableRoute);
  const failureContext = [
    ...(originalRoutes?.failed || []),
    ...(cloneRoutes?.failed || []),
    ...(originalRoutes?.skipped || []).filter((route) => route.required === true),
    ...(cloneRoutes?.skipped || []).filter((route) => route.required === true),
  ];
  if (!original.length && !clone.length) {
    return {
      status: "fail",
      reason: "No successful route baseline: attempted evidence contained no comparable 2xx/3xx routes.",
      original,
      clone,
      missing: [],
      failed: failureContext,
      coverage: "n/a",
    };
  }
  if (!original.length || !clone.length) {
    return {
      status: "fail",
      reason: "Incomplete route baseline: successful comparable routes are required for both original and clone.",
      original,
      clone,
      missing: [],
      failed: failureContext,
      coverage: "n/a",
    };
  }
  const cloneByPath = new Map(clone.map((route) => [routePath(route.url), route]));
  const required = original.filter((route) => route.required !== false);
  const missing = required.filter((route) => !cloneByPath.has(routePath(route.url)));
  const failed = required.filter((route) => {
    const candidate = cloneByPath.get(routePath(route.url));
    return candidate && (!Number.isFinite(candidate.status) || candidate.status < 200 || candidate.status >= 400);
  });
  const explicitlyFailed = [
    ...(cloneRoutes?.failed || []),
    ...(cloneRoutes?.skipped || []).filter((route) => route.required === true),
  ];
  const matched = required.length - missing.length;
  const coverage = required.length ? Math.round((matched / required.length) * 100) : 100;
  return {
    status: missing.length || failed.length || explicitlyFailed.length ? "fail" : "pass",
    original,
    clone,
    missing,
    failed: [...failed, ...explicitlyFailed],
    coverage,
  };
}

function changedActions(interactions) {
  return (interactions?.actions || []).filter((action) => action.changed).length;
}

function interactionAssessment(originalInteractions, cloneInteractions) {
  const hasInteractionEvidence = (evidence) => [
    evidence?.actions,
    evidence?.discovered?.interactive,
    evidence?.discovered?.canvases,
  ].some((records) => Array.isArray(records) && records.length > 0);
  const hasOriginal = hasInteractionEvidence(originalInteractions);
  const hasClone = hasInteractionEvidence(cloneInteractions);
  if (!hasOriginal && !hasClone) {
    return { status: "not-run" };
  }
  const originalChanged = changedActions(originalInteractions);
  const cloneChanged = changedActions(cloneInteractions);
  const originalCanvas = originalInteractions?.discovered?.canvases?.length || 0;
  const cloneCanvas = cloneInteractions?.discovered?.canvases?.length || 0;
  const originalInteractive = originalInteractions?.discovered?.interactive?.length || 0;
  const cloneInteractive = cloneInteractions?.discovered?.interactive?.length || 0;
  if (!hasOriginal || !hasClone) {
    return {
      status: "fail",
      reason: "Incomplete interaction baseline: meaningful evidence is required for both original and clone.",
      originalChanged,
      cloneChanged,
      originalCanvas,
      cloneCanvas,
      originalInteractive,
      cloneInteractive,
    };
  }
  return {
    status: originalChanged === cloneChanged
      && originalCanvas === cloneCanvas
      && originalInteractive === cloneInteractive ? "pass" : "fail",
    originalChanged,
    cloneChanged,
    originalCanvas,
    cloneCanvas,
    originalInteractive,
    cloneInteractive,
  };
}

function reconAssessment(original, clone) {
  if (!original?.captures?.length || !clone?.captures?.length) return { status: "not-run" };
  return { status: "pass", originalCaptures: original.captures?.length || 0, cloneCaptures: clone.captures?.length || 0 };
}

function skippedChecks(evidence) {
  return [
    ...(evidence.originalRoutes?.skipped || []).map((item) => `original route: ${item.url || "unknown"} (${item.reason || "skipped"})`),
    ...(evidence.cloneRoutes?.skipped || []).map((item) => `clone route: ${item.url || "unknown"} (${item.reason || "skipped"})`),
  ];
}

function overallStatus({ visual, routes, interactions }) {
  const gates = [visual, routes, interactions];
  if (gates.some((assessment) => assessment.status === "fail")) return "fail";
  if (gates.every((assessment) => assessment.status === "pass")) return "pass";
  return "not-run";
}

function reportFiles(files = {}) {
  return Object.entries(files).filter(([, file]) => file).map(([name, file]) => `- ${name}: ${file}`).join("\n") || "- no source files provided";
}

export function buildAcceptanceReport({ mode = "unspecified", original = null, clone = null, visualDiff = null, originalRoutes = null, cloneRoutes = null, originalInteractions = null, cloneInteractions = null, files = {} }) {
  const visual = visualAssessment(visualDiff);
  const routes = routeAssessment(originalRoutes, cloneRoutes);
  const interactions = interactionAssessment(originalInteractions, cloneInteractions);
  const recon = reconAssessment(original, clone);
  const content = { status: "manual-review" };
  const legal = { status: "manual-review" };
  const brand = { status: mode === "faithful-migration" ? "not-applicable" : "manual-review" };
  const assessments = [visual, routes, interactions, recon, content, legal, brand];
  const skipped = skippedChecks({ originalRoutes, cloneRoutes });
  const routeCoverage = routes.coverage === "n/a" ? "not-run" : `${routes.coverage}%`;

  for (const assessment of assessments) {
    if (!VALID_STATUSES.has(assessment.status)) throw new Error(`Unknown acceptance status: ${assessment.status}`);
  }

  const visualRows = visual.entries.length
    ? visual.entries.map((entry) => {
      const viewport = dimensions(entry);
      const label = viewport ? `${viewport.width}x${viewport.height}` : "unspecified";
      return `| ${label} | ${entry.changedPixels ?? "n/a"}/${entry.totalPixels ?? "n/a"} | ${formatNumber(entry.diffPixelRatio)} | ${formatNumber(entry.ssim)} |`;
    }).join("\n")
    : "| not-run | n/a | n/a | n/a |";

  return `# Acceptance Report

- Status: ${overallStatus({ visual, routes, interactions })}
- Mode: ${mode}

## Evidence Status
| Area | Status | Basis |
|---|---|---|
| Recon capture | ${recon.status} | ${recon.status === "not-run" ? "Original and clone recon evidence was not both provided." : `${recon.originalCaptures} original / ${recon.cloneCaptures} clone captures`} |
| Visual comparison | ${visual.status} | ${visual.reason || "Visual comparison was not run."} |
| Route coverage | ${routes.status} | ${routes.status === "not-run" ? "Route evidence was not both provided." : routes.reason || `${routeCoverage} required-route coverage`} |
| Interaction evidence | ${interactions.status} | ${interactions.status === "not-run" ? "Interaction evidence was not both provided." : interactions.reason || `${interactions.cloneChanged}/${interactions.originalChanged} changed actions`} |
| Content replacement | ${content.status} | Subjective content checks require review. |
| Legal and asset rights | ${legal.status} | Subjective legal and licensing checks require review. |
| Brand replacement | ${brand.status} | ${brand.status === "not-applicable" ? "Faithful migration does not require brand replacement." : "Brand changes require review."} |

## Measured evidence
| Viewport | Changed pixels | Pixel ratio | SSIM |
|---|---:|---:|---:|
${visualRows}

## Route coverage
- Original routes: ${routes.original.length}
- Clone routes: ${routes.clone.length}
- Required-route coverage: ${routeCoverage}
- Missing required routes: ${routes.missing.map((route) => routePath(route.url)).join(", ") || "none"}
- Failed required routes: ${routes.failed.map((route) => routePath(route.url)).join(", ") || "none"}

## Interaction evidence
- Original changed actions: ${interactions.originalChanged ?? "n/a"}
- Clone changed actions: ${interactions.cloneChanged ?? "n/a"}
- Original canvas targets: ${interactions.originalCanvas ?? "n/a"}
- Clone canvas targets: ${interactions.cloneCanvas ?? "n/a"}
- Original visible interactive targets: ${interactions.originalInteractive ?? "n/a"}
- Clone visible interactive targets: ${interactions.cloneInteractive ?? "n/a"}

## Skipped checks
${skipped.length ? skipped.map((item) => `- ${item}`).join("\n") : "- none recorded"}

## Source files
${reportFiles(files)}
`;
}

function defaultOutput(args) {
  if (args.out) return path.resolve(args.out);
  return artifactPaths(args.project).acceptanceReport;
}

function assertMode(mode) {
  if (!MODES.includes(mode)) {
    throw new Error(`Unsupported mode: ${mode || "(missing)"}. Allowed modes: ${MODES.join(", ")}.`);
  }
  return mode;
}

function resolvedMode(args) {
  if (args.mode) return assertMode(args.mode);
  if (!args.project) throw new Error("--mode is required when --project is not provided.");
  const project = artifactPaths(args.project).project;
  if (!fs.existsSync(project)) throw new Error(`--mode is required because project metadata is missing: ${project}`);
  return assertMode(readJson(project).mode);
}

export function runCompareRecon(args) {
  if (!args.project && !args.out) throw new Error("--project is required when using the default acceptance report output.");
  const mode = resolvedMode(args);
  const original = readOptionalJson(args.original);
  const clone = readOptionalJson(args.clone);
  const visualDiff = readOptionalJson(args.visualDiff);
  const originalRoutes = readOptionalJson(args.originalRoutes);
  const cloneRoutes = readOptionalJson(args.cloneRoutes);
  const originalInteractions = readOptionalJson(args.originalInteractions);
  const cloneInteractions = readOptionalJson(args.cloneInteractions);
  const output = defaultOutput(args);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, buildAcceptanceReport({
    mode, original, clone, visualDiff, originalRoutes, cloneRoutes, originalInteractions, cloneInteractions,
    files: {
      original: args.original, clone: args.clone, visualDiff: args.visualDiff, originalRoutes: args.originalRoutes,
      cloneRoutes: args.cloneRoutes, originalInteractions: args.originalInteractions, cloneInteractions: args.cloneInteractions,
    },
  }));
  return output;
}

if (isMain(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      usage();
      process.exit(0);
    }
    console.log(runCompareRecon(args));
  } catch (error) {
    console.error(`compare-recon failed: ${error.message}`);
    process.exit(1);
  }
}
