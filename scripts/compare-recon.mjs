#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { artifactPaths, MODES } from "./lib/artifacts.mjs";
import { isMain } from "./lib/runtime.mjs";

const VALID_STATUSES = new Set(["pass", "fail", "manual-review", "not-applicable", "not-run"]);

function usage() {
  console.log(`Usage:
  node scripts/compare-recon.mjs --project <dir> --mode <mode> [--original original-recon.json] [--clone clone-recon.json] [--visual-diff visual-diff.json] [--original-routes route-map.json] [--clone-routes route-map.json] [--original-interactions interactions.json] [--clone-interactions interactions.json] [--out automated-evidence.md]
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

function viewportKey(viewport) {
  return `${viewport?.width || "?"}x${viewport?.height || "?"}`;
}

function captureIdentity(capture) {
  return JSON.stringify(stableValue({
    route: capture?.route || routePath(capture?.path || capture?.signals?.href || ""),
    viewport: capture?.viewport || {},
    scroll: capture?.scroll || null,
    state: capture?.state || "",
    motionPhase: capture?.motionPhase || "",
    mediaTime: capture?.mediaTime ?? null,
    deviceScaleFactor: capture?.deviceScaleFactor ?? null,
  }));
}

function isExactViewportCapture(capture) {
  return (capture?.captureType === "exact-viewport" || capture?.exactViewport === true)
    && capture?.fullPage !== true && capture?.structuralEvidence !== true;
}

function inMetricDomain(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function visualAssessment(visualDiff, requiredCaptureIdentities = []) {
  const entries = visualEntries(visualDiff);
  if (!entries.length) return { status: "not-run", entries: [] };
  if (entries.some(dimensionMismatch)) return { status: "fail", entries, reason: "PNG dimensions must match." };
  const complete = entries.every((entry) => Number.isFinite(entry.diffPixelRatio) && Number.isFinite(entry.ssim));
  if (!complete) return { status: "fail", entries, reason: "Visual metrics are incomplete." };
  if (!entries.every((entry) => inMetricDomain(entry.diffPixelRatio) && inMetricDomain(entry.ssim))) {
    return { status: "fail", entries, reason: "Visual metrics must stay within the 0..1 metric domains." };
  }
  const tolerance = visualDiff?.tolerances;
  const domainsValid = Number.isFinite(tolerance?.maxDiffPixelRatio)
    && tolerance.maxDiffPixelRatio >= 0 && tolerance.maxDiffPixelRatio <= 1
    && Number.isFinite(tolerance?.minSsim) && tolerance.minSsim >= 0 && tolerance.minSsim <= 1;
  if (tolerance && !domainsValid) {
    return { status: "fail", entries, reason: "Visual tolerance values must stay within the 0..1 metric domains." };
  }
  const source = tolerance?.source;
  const samples = Array.isArray(source?.samples) ? source.samples : [];
  const sampleDomainsValid = samples.every((sample) =>
    Boolean(String(sample?.id || "").trim())
    && isExactViewportCapture(sample.capture)
    && inMetricDomain(sample?.diffPixelRatio)
    && inMetricDomain(sample?.ssim));
  const sourceValid = source?.type === "source-repeat"
    && Number.isInteger(source.sampleCount) && source.sampleCount >= 2
    && source.sampleCount === samples.length
    && new Set(samples.map((sample) => sample.id)).size === samples.length
    && sampleDomainsValid
    && Boolean(String(source.derivation || "").trim());
  if (!domainsValid || !sourceValid) {
    return {
      status: "manual-review",
      entries,
      reason: "Metrics were measured, but structured source-repeat tolerance evidence was not supplied.",
    };
  }
  const observedMaxDiff = Math.max(...samples.map((sample) => sample.diffPixelRatio));
  const observedMinSsim = Math.min(...samples.map((sample) => sample.ssim));
  if (Math.abs(tolerance.maxDiffPixelRatio - observedMaxDiff) > Number.EPSILON
      || Math.abs(tolerance.minSsim - observedMinSsim) > Number.EPSILON) {
    return { status: "fail", entries, reason: "Visual tolerances do not match the supplied source-repeat measurements." };
  }
  if (!requiredCaptureIdentities.length) {
    return { status: "manual-review", entries, reason: "Exact recon capture identities are required before visual coverage can pass." };
  }
  const repeatCounts = new Map();
  for (const sample of samples) {
    const identity = captureIdentity(sample.capture);
    repeatCounts.set(identity, (repeatCounts.get(identity) || 0) + 1);
  }
  if (requiredCaptureIdentities.some((identity) => (repeatCounts.get(identity) || 0) < 2)) {
    return { status: "fail", entries, reason: "Source-repeat evidence is missing repeated samples for a required capture-state identity." };
  }
  const visualIdentities = entries.map((entry) => entry.captureIdentity || captureIdentity(entry.capture || entry));
  if (new Set(visualIdentities).size !== visualIdentities.length) {
    return { status: "fail", entries, reason: "Visual evidence contains duplicate capture-state identities." };
  }
  const visualIdentitySet = new Set(visualIdentities);
  const missing = requiredCaptureIdentities.filter((identity) => !visualIdentitySet.has(identity));
  if (missing.length || visualIdentities.length !== requiredCaptureIdentities.length) {
    return { status: "fail", entries, reason: "Visual evidence does not cover every required exact capture state." };
  }
  const pass = entries.every((entry) => entry.diffPixelRatio <= tolerance.maxDiffPixelRatio
    && entry.ssim >= tolerance.minSsim);
  return {
    status: pass ? "pass" : "fail",
    entries,
    reason: pass
      ? `All measured viewports met source-derived tolerances (${source.derivation}).`
      : `At least one viewport missed source-derived tolerances (${source.derivation}).`,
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
  const originalRecords = originalRoutes?.routes || [];
  const cloneRecords = cloneRoutes?.routes || [];
  const original = originalRecords.filter(isUsableRoute);
  const clone = cloneRecords.filter(isUsableRoute);
  const inScopeRequired = (route) => route?.inScope !== false && route?.required !== false;
  const requiredSkipped = inScopeRequired;
  const sourceFailures = [
    ...(originalRoutes?.failed || []).filter(inScopeRequired),
    ...(originalRoutes?.skipped || []).filter(requiredSkipped),
  ];
  const cloneFailures = [
    ...(cloneRoutes?.failed || []).filter(inScopeRequired),
    ...(cloneRoutes?.skipped || []).filter(requiredSkipped),
  ];
  const failureContext = [...sourceFailures, ...cloneFailures];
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
  const requiredByPath = new Map();
  for (const route of [...originalRecords.filter(inScopeRequired), ...sourceFailures]) {
    const key = routePath(route.url);
    const unresolved = !isUsableRoute(route) || route.captureStatus === "failed" || sourceFailures.includes(route);
    const previous = requiredByPath.get(key);
    if (!previous || unresolved) requiredByPath.set(key, { ...route, unresolved });
  }
  const requiredSource = [...requiredByPath.values()];
  const failedSource = requiredSource.filter((route) => route.unresolved);
  if (!original.length || !clone.length) {
    return {
      status: "fail",
      reason: "Incomplete route baseline: successful comparable routes are required for both original and clone.",
      original,
      clone,
      missing: [],
      failed: [...failedSource, ...failureContext],
      coverage: "n/a",
    };
  }
  const cloneByPath = new Map();
  for (const route of [...cloneRecords, ...cloneFailures]) {
    const key = routePath(route.url);
    const unresolved = !isUsableRoute(route) || route.captureStatus === "failed" || cloneFailures.includes(route);
    const previous = cloneByPath.get(key);
    if (!previous || unresolved) cloneByPath.set(key, { ...route, unresolved });
  }
  const required = requiredSource;
  const missing = required.filter((route) => !cloneByPath.has(routePath(route.url)));
  const failed = required.filter((route) => {
    const candidate = cloneByPath.get(routePath(route.url));
    return candidate && candidate.unresolved;
  });
  const explicitlyFailed = [
    ...cloneFailures,
  ];
  const matched = required.length - missing.length;
  const coverage = required.length ? Math.round((matched / required.length) * 100) : 100;
  return {
    status: missing.length || failed.length || failedSource.length || explicitlyFailed.length ? "fail" : "pass",
    original,
    clone,
    missing,
    failed: [...failedSource, ...failed, ...explicitlyFailed],
    coverage,
  };
}

function changedActions(interactions) {
  return (interactions?.actions || []).filter((action) => action.changed).length;
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
}

function actionIdentity(action, evidence) {
  const route = action.route || routePath(action.before?.url || evidence?.url || "");
  return JSON.stringify(stableValue({
    route,
    type: action.type || "",
    selector: action.selector || "",
    target: action.selector ? "" : (action.target || ""),
    state: action.state || action.meta?.state || "",
  }));
}

function countDelta(before, after) {
  const countKeys = new Set([...Object.keys(before.counts || {}), ...Object.keys(after.counts || {})]);
  return Object.fromEntries([...countKeys].sort().map((key) => [
    key,
    Number(after.counts?.[key] || 0) - Number(before.counts?.[key] || 0),
  ]));
}

function normalizedOutcome(candidate, action) {
  const before = action.before || {};
  const after = action.after || {};
  const outcome = candidate && typeof candidate === "object" ? candidate : {};
  const suppliedDelta = outcome.countDelta && typeof outcome.countDelta === "object" ? outcome.countDelta : null;
  return {
    changed: outcome.changed ?? Boolean(action.changed),
    url: routePath(outcome.url ?? after.url ?? ""),
    state: outcome.state ?? action.state ?? action.meta?.state ?? "",
    activeElement: outcome.activeElement ?? after.activeElement ?? "",
    scrollDelta: Number.isFinite(outcome.scrollDelta) ? outcome.scrollDelta
      : (Number.isFinite(after.scrollY) && Number.isFinite(before.scrollY) ? after.scrollY - before.scrollY : null),
    resultingHash: String(outcome.semanticHash ?? outcome.resultingHash ?? outcome.htmlHash ?? outcome.domHash ?? after.htmlHash ?? ""),
    countDelta: suppliedDelta ? stableValue(suppliedDelta) : countDelta(before, after),
  };
}

function observableOutcome(action) {
  return normalizedOutcome(action.expected ?? action.outcome ?? action.observable, action);
}

function indexedActions(evidence) {
  const actions = new Map();
  const duplicates = [];
  const errors = [];
  for (const action of evidence?.actions || []) {
    if (action.required !== false && action.error) errors.push(action);
    const outcome = action.expected ?? action.outcome ?? action.observable;
    if (action.required !== false && !action.error && !String(outcome?.semanticHash || "").trim()) {
      errors.push({ ...action, error: "Required observable evidence lacks a semantic hash." });
    }
    if (action.required !== false && action.observable?.ambiguous) {
      errors.push({ ...action, error: action.observable.ambiguityReason || "Probe observable evidence is ambiguous." });
    }
    const identity = actionIdentity(action, evidence);
    if (actions.has(identity)) duplicates.push(identity);
    else actions.set(identity, JSON.stringify(stableValue(observableOutcome(action))));
  }
  return { actions, duplicates, errors };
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
  const originalIndex = indexedActions(originalInteractions);
  const cloneIndex = indexedActions(cloneInteractions);
  if (originalIndex.duplicates.length || cloneIndex.duplicates.length) {
    return { status: "fail", reason: "Duplicate stable action identities make interaction evidence ambiguous." };
  }
  if (originalIndex.errors.length || cloneIndex.errors.length) {
    const errors = [...originalIndex.errors, ...cloneIndex.errors];
    const missingSemanticHash = errors.some((action) => /semantic hash/i.test(action.error || ""));
    return {
      status: "fail",
      reason: missingSemanticHash
        ? "Required interaction actions lack an observable semantic hash."
        : "Required interaction actions contain recorded errors.",
    };
  }
  const originalActions = originalIndex.actions;
  const cloneActions = cloneIndex.actions;
  const actionMismatch = originalActions.size !== cloneActions.size
    || [...originalActions].some(([identity, outcome]) => cloneActions.get(identity) !== outcome);
  const countMismatch = originalCanvas !== cloneCanvas || originalInteractive !== cloneInteractive;
  return {
    status: actionMismatch || countMismatch ? "fail" : "pass",
    reason: actionMismatch ? "Stable action identities or observable outcomes differ." : "",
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
  const originalRequired = original.requiredViewports;
  const cloneRequired = clone.requiredViewports;
  if (!Array.isArray(originalRequired) || !originalRequired.length || !Array.isArray(cloneRequired) || !cloneRequired.length) {
    return { status: "manual-review", reason: "Required exact viewports were not explicitly declared." };
  }
  const validViewport = (viewport) => Number.isFinite(viewport?.width) && viewport.width > 0
    && Number.isFinite(viewport?.height) && viewport.height > 0;
  if (![...originalRequired, ...cloneRequired].every(validViewport)) {
    return { status: "fail", reason: "Required viewport declarations are invalid." };
  }
  const originalRequiredKeys = [...new Set(originalRequired.map(viewportKey))].sort();
  const cloneRequiredKeys = [...new Set(cloneRequired.map(viewportKey))].sort();
  if (JSON.stringify(originalRequiredKeys) !== JSON.stringify(cloneRequiredKeys)) {
    return { status: "fail", reason: "Original and clone required viewport declarations do not match." };
  }
  const requiredKeys = new Set(originalRequiredKeys);
  const exactCaptures = (evidence) => evidence.captures.filter(isExactViewportCapture);
  const hasRequired = (evidence) => {
    const captured = new Set(exactCaptures(evidence).map((capture) => viewportKey(capture.viewport)));
    return [...requiredKeys].every((key) => captured.has(key));
  };
  if (!hasRequired(original) || !hasRequired(clone)) {
    return { status: "fail", reason: "At least one required viewport lacks exact browser evidence." };
  }
  const originalKeys = exactCaptures(original).map(captureIdentity).sort();
  const cloneKeys = exactCaptures(clone).map(captureIdentity).sort();
  if (JSON.stringify(originalKeys) !== JSON.stringify(cloneKeys)) {
    return { status: "fail", reason: "Original and clone capture-state identities do not match." };
  }
  return {
    status: "pass",
    originalCaptures: originalKeys.length,
    cloneCaptures: cloneKeys.length,
    requiredCaptureIdentities: originalKeys,
  };
}

function skippedChecks(evidence) {
  return [
    ...(evidence.originalRoutes?.skipped || []).map((item) => `original route: ${item.url || "unknown"} (${item.reason || "skipped"})`),
    ...(evidence.cloneRoutes?.skipped || []).map((item) => `clone route: ${item.url || "unknown"} (${item.reason || "skipped"})`),
  ];
}

function overallStatus(assessments) {
  const gates = assessments;
  if (gates.some((assessment) => assessment.status === "fail")) return "fail";
  if (gates.some((assessment) => assessment.status === "not-run")) return "not-run";
  if (gates.some((assessment) => assessment.status === "manual-review")) return "manual-review";
  if (gates.every((assessment) => ["pass", "not-applicable"].includes(assessment.status))) return "pass";
  return "not-run";
}

function reportFiles(files = {}) {
  return Object.entries(files).filter(([, file]) => file).map(([name, file]) => `- ${name}: ${file}`).join("\n") || "- no source files provided";
}

export function buildAcceptanceReport({ mode = "unspecified", original = null, clone = null, visualDiff = null, originalRoutes = null, cloneRoutes = null, originalInteractions = null, cloneInteractions = null, files = {} }) {
  const recon = reconAssessment(original, clone);
  const visual = visualAssessment(visualDiff, recon.requiredCaptureIdentities || []);
  const routes = routeAssessment(originalRoutes, cloneRoutes);
  const interactions = interactionAssessment(originalInteractions, cloneInteractions);
  const content = { status: "manual-review" };
  const legal = { status: "manual-review" };
  const brand = { status: mode === "faithful-migration" ? "not-applicable" : "manual-review" };
  const build = { status: "manual-review" };
  const network = { status: "manual-review" };
  const accessibility = { status: "manual-review" };
  const responsive = { status: "manual-review" };
  const assessments = [visual, routes, interactions, recon, content, legal, brand, build, network, accessibility, responsive];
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

  return `# Automated Evidence

- Automated gate status: ${overallStatus(assessments)}
- Status: ${overallStatus(assessments)}
- Mode: ${mode}
- Final acceptance: not evaluated by this intermediate report

## Evidence Status
| Area | Status | Basis |
|---|---|---|
| Recon capture | ${recon.status} | ${recon.reason || (recon.status === "not-run" ? "Original and clone recon evidence was not both provided." : `${recon.originalCaptures} original / ${recon.cloneCaptures} clone captures`)} |
| Visual comparison | ${visual.status} | ${visual.reason || "Visual comparison was not run."} |
| Route coverage | ${routes.status} | ${routes.status === "not-run" ? "Route evidence was not both provided." : routes.reason || `${routeCoverage} required-route coverage`} |
| Interaction evidence | ${interactions.status} | ${interactions.status === "not-run" ? "Interaction evidence was not both provided." : interactions.reason || `${interactions.cloneChanged}/${interactions.originalChanged} changed actions`} |
| Content replacement | ${content.status} | Subjective content checks require review. |
| Legal and asset rights | ${legal.status} | Subjective legal and licensing checks require review. |
| Brand replacement | ${brand.status} | ${brand.status === "not-applicable" ? "Faithful migration does not require brand replacement." : "Brand changes require review."} |
| Build and tests | ${build.status} | Build and project checks require separate evidence. |
| Network and console | ${network.status} | Browser network and console checks require separate evidence. |
| Accessibility | ${accessibility.status} | Automated and manual accessibility checks require separate evidence. |
| Responsive behavior | ${responsive.status} | Exact viewport and overflow review require separate evidence. |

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
  return path.join(artifactPaths(args.project).root, "automated-evidence.md");
}

function assertIntermediateOutput(output, project) {
  const canonicalPath = (file) => {
    const resolved = path.resolve(file);
    if (fs.existsSync(resolved)) return fs.realpathSync(resolved);
    const parent = path.dirname(resolved);
    return path.join(fs.existsSync(parent) ? fs.realpathSync(parent) : parent, path.basename(resolved));
  };
  const canonicalOutput = canonicalPath(output);
  const reserved = project ? canonicalPath(artifactPaths(project).acceptanceReport) : "";
  if (path.basename(canonicalOutput).toLowerCase() === "acceptance-report.md" || (reserved && canonicalOutput === reserved)) {
    throw new Error(`acceptance-report.md is reserved for final acceptance; write intermediate automated evidence elsewhere.`);
  }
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
  if (!args.project && !args.out) throw new Error("--project is required when using the default automated evidence output.");
  const mode = resolvedMode(args);
  const original = readOptionalJson(args.original);
  const clone = readOptionalJson(args.clone);
  const visualDiff = readOptionalJson(args.visualDiff);
  const originalRoutes = readOptionalJson(args.originalRoutes);
  const cloneRoutes = readOptionalJson(args.cloneRoutes);
  const originalInteractions = readOptionalJson(args.originalInteractions);
  const cloneInteractions = readOptionalJson(args.cloneInteractions);
  const output = defaultOutput(args);
  assertIntermediateOutput(output, args.project);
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
