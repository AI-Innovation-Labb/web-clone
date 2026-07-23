import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildAcceptanceReport } from "../../scripts/compare-recon.mjs";

const compareRecon = path.resolve("scripts/compare-recon.mjs");

function temporaryProject(t) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-acceptance-"));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  return project;
}

test("acceptance report presents measured evidence and explicit evidence statuses", () => {
  const markdown = buildAcceptanceReport({
    mode: "faithful-migration",
    original: {
      label: "original",
      url: "https://original.test",
      captures: [{ viewport: { width: 1440, height: 900 }, screenshot: "original-1440.png" }],
    },
    clone: {
      label: "clone",
      url: "https://clone.test",
      captures: [{ viewport: { width: 1440, height: 900 }, screenshot: "clone-1440.png" }],
    },
    visualDiff: {
      viewports: [
        { viewport: { width: 1440, height: 900 }, diffPixelRatio: 0.01, ssim: 0.998, changedPixels: 20, totalPixels: 1000 },
        { viewport: { width: 390, height: 844 }, diffPixelRatio: 0.02, ssim: 0.996, changedPixels: 10, totalPixels: 500 },
      ],
    },
    originalRoutes: { routes: [{ url: "https://original.test/products", status: 200 }], skipped: [{ url: "https://original.test/private", reason: "403" }] },
    cloneRoutes: { routes: [{ url: "https://clone.test/products", status: 200 }], skipped: [] },
    originalInteractions: { actions: [{ changed: true, observable: { semanticHash: "same" } }], discovered: { interactive: [{}], canvases: [] } },
    cloneInteractions: { actions: [{ changed: true, observable: { semanticHash: "same" } }], discovered: { interactive: [{}], canvases: [] } },
  });

  assert.match(markdown, /Mode: faithful-migration/);
  assert.match(markdown, /Measured evidence/);
  assert.match(markdown, /1440x900/);
  assert.match(markdown, /SSIM/);
  assert.match(markdown, /Route coverage/);
  assert.match(markdown, /Interaction evidence/);
  assert.match(markdown, /Skipped checks/);
  assert.match(markdown, /not-applicable/);
  assert.match(markdown, /manual-review/);
  assert.doesNotMatch(markdown, /pixel-perfect/i);
});

test("acceptance report fails dimension mismatches and missing required routes", () => {
  const markdown = buildAcceptanceReport({
    mode: "branded-recreation",
    visualDiff: {
      original: { width: 1440, height: 900 },
      clone: { width: 390, height: 844 },
      error: "PNG dimensions must match",
    },
    originalRoutes: { routes: [{ url: "https://original.test/contact", status: 200 }] },
    cloneRoutes: { routes: [{ url: "https://clone.test/other", status: 200 }] },
  });

  assert.match(markdown, /- Status: fail/);
  assert.match(markdown, /\| Visual comparison \| fail \| PNG dimensions must match\./);
  assert.match(markdown, /\| Route coverage \| fail \| 0% required-route coverage/);
  assert.match(markdown, /Missing required routes: \/contact/);
});

test("compare-recon CLI requires a project for its default output", (t) => {
  const cwd = temporaryProject(t);
  const result = spawnSync(process.execPath, [compareRecon, "--mode", "faithful-migration"], { cwd, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--project/i);
  assert.equal(fs.existsSync(path.join(cwd, "CLONE_REPORT.md")), false);
});

test("compare-recon CLI validates explicit modes and only infers a valid project mode", (t) => {
  const project = temporaryProject(t);
  const invalid = spawnSync(process.execPath, [compareRecon, "--project", project, "--mode", "unspecified"], { encoding: "utf8" });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /mode/i);

  const artifactDir = path.join(project, "docs", "web-clone");
  fs.mkdirSync(artifactDir, { recursive: true });
  fs.writeFileSync(path.join(artifactDir, "project.json"), JSON.stringify({ mode: "unspecified" }));
  const invalidInference = spawnSync(process.execPath, [compareRecon, "--project", project], { encoding: "utf8" });
  assert.notEqual(invalidInference.status, 0);
  assert.match(invalidInference.stderr, /mode/i);

  fs.writeFileSync(path.join(artifactDir, "project.json"), JSON.stringify({ mode: "branded-recreation" }));
  const inferred = spawnSync(process.execPath, [compareRecon, "--project", project], { encoding: "utf8" });

  assert.equal(inferred.status, 0, inferred.stderr);
  assert.equal(fs.existsSync(path.join(artifactDir, "automated-evidence.md")), true);
  assert.equal(fs.existsSync(path.join(artifactDir, "acceptance-report.md")), false);
});

test("interaction evidence fails when the visible target count diverges", () => {
  const markdown = buildAcceptanceReport({
    mode: "branded-recreation",
    originalInteractions: { actions: [{ changed: true }], discovered: { interactive: [{}, {}], canvases: [] } },
    cloneInteractions: { actions: [{ changed: true }], discovered: { interactive: [{}], canvases: [] } },
  });

  assert.match(markdown, /\| Interaction evidence \| fail \|/);
});

test("empty recon captures and incomplete gates cannot produce a passing report", () => {
  const emptyRecon = buildAcceptanceReport({
    mode: "faithful-migration",
    original: { captures: [] },
    clone: { captures: [] },
  });
  const visualOnly = buildAcceptanceReport({
    mode: "faithful-migration",
    visualDiff: { diffPixelRatio: 0, ssim: 1, changedPixels: 0, totalPixels: 1 },
  });

  assert.match(emptyRecon, /- Status: not-run/);
  assert.match(emptyRecon, /\| Recon capture \| not-run \|/);
  assert.match(visualOnly, /- Status: not-run/);
});

test("empty route placeholders are not-run and cannot complete the acceptance gates", () => {
  const markdown = buildAcceptanceReport({
    mode: "faithful-migration",
    visualDiff: { diffPixelRatio: 0, ssim: 1, changedPixels: 0, totalPixels: 1 },
    originalRoutes: { routes: [] },
    cloneRoutes: { routes: [] },
  });

  assert.match(markdown, /- Status: not-run/);
  assert.match(markdown, /\| Route coverage \| not-run \|/);
});

test("empty interaction placeholders are not-run and cannot complete the acceptance gates", () => {
  const markdown = buildAcceptanceReport({
    mode: "faithful-migration",
    visualDiff: { diffPixelRatio: 0, ssim: 1, changedPixels: 0, totalPixels: 1 },
    originalInteractions: {},
    cloneInteractions: {},
  });

  assert.match(markdown, /- Status: not-run/);
  assert.match(markdown, /\| Interaction evidence \| not-run \|/);
});

test("asymmetric route evidence fails with an explicit incomplete baseline", () => {
  const routeEvidence = { routes: [{ url: "https://example.test/products", status: 200 }] };
  const cases = [
    { cloneRoutes: routeEvidence },
    { originalRoutes: { routes: [] }, cloneRoutes: routeEvidence },
    { originalRoutes: routeEvidence },
    { originalRoutes: routeEvidence, cloneRoutes: { routes: [] } },
  ];

  for (const evidence of cases) {
    const markdown = buildAcceptanceReport({
      mode: "faithful-migration",
      visualDiff: { diffPixelRatio: 0, ssim: 1, changedPixels: 0, totalPixels: 1 },
      ...evidence,
    });

    assert.match(markdown, /- Status: fail/);
    assert.match(markdown, /\| Route coverage \| fail \| Incomplete route baseline:/);
  }
});

test("asymmetric interaction evidence fails with an explicit incomplete baseline", () => {
  const interactionEvidence = { actions: [{ changed: false }] };
  const cases = [
    { cloneInteractions: interactionEvidence },
    { originalInteractions: {}, cloneInteractions: interactionEvidence },
    { originalInteractions: interactionEvidence },
    { originalInteractions: interactionEvidence, cloneInteractions: {} },
  ];

  for (const evidence of cases) {
    const markdown = buildAcceptanceReport({
      mode: "faithful-migration",
      visualDiff: { diffPixelRatio: 0, ssim: 1, changedPixels: 0, totalPixels: 1 },
      ...evidence,
    });

    assert.match(markdown, /- Status: fail/);
    assert.match(markdown, /\| Interaction evidence \| fail \| Incomplete interaction baseline:/);
  }
});

test("attempted routes without successful comparable baselines fail acceptance", () => {
  const cases = [
    {
      originalRoutes: { skipped: [{ url: "https://original.test/private", reason: "403" }] },
      cloneRoutes: { failed: [{ url: "https://clone.test/private", status: 403 }] },
    },
    {
      originalRoutes: { routes: [{ url: "https://original.test/products", status: 500 }] },
      cloneRoutes: { routes: [{ url: "https://clone.test/products", status: 404 }] },
    },
  ];

  for (const evidence of cases) {
    const markdown = buildAcceptanceReport({
      mode: "faithful-migration",
      visualDiff: { diffPixelRatio: 0, ssim: 1, changedPixels: 0, totalPixels: 1 },
      ...evidence,
    });

    assert.match(markdown, /- Status: fail/);
    assert.match(markdown, /\| Route coverage \| fail \| No successful route baseline:/);
  }
});

test("reviewer composite case cannot pass with absent recon, a failed source route, and different actions", () => {
  const markdown = buildAcceptanceReport({
    mode: "faithful-migration",
    visualDiff: {
      tolerances: { maxDiffPixelRatio: 0.02, minSsim: 0.98 },
      viewports: [{ viewport: { width: 1440, height: 900 }, diffPixelRatio: 0, ssim: 1 }],
    },
    originalRoutes: { routes: [{ url: "https://original.test/private", status: 500, inScope: true, captureStatus: "failed" }] },
    cloneRoutes: { routes: [{ url: "https://clone.test/private", status: 200, inScope: true, captureStatus: "captured" }] },
    originalInteractions: {
      actions: [{ route: "/", type: "click", selector: "#menu", target: "Menu", changed: true, outcome: { state: "open" } }],
    },
    cloneInteractions: {
      actions: [{ route: "/", type: "click", selector: "#search", target: "Search", changed: true, outcome: { state: "closed" } }],
    },
  });

  assert.match(markdown, /Automated gate status: fail/);
  assert.match(markdown, /Recon capture \| not-run/);
  assert.match(markdown, /Route coverage \| fail/);
  assert.match(markdown, /Interaction evidence \| fail/);
});

test("recon pairs stable capture identities and requires every declared viewport", () => {
  const base = {
    captureType: "exact-viewport",
    route: "/products/widget",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    scroll: { x: 0, y: 0 },
    state: "menu-closed",
    motionPhase: "warm",
    mediaTime: null,
  };
  const mismatch = buildAcceptanceReport({
    mode: "faithful-migration",
    original: { requiredViewports: [{ width: 1440, height: 900 }], captures: [base] },
    clone: { requiredViewports: [{ width: 1440, height: 900 }], captures: [{ ...base, state: "menu-open" }] },
  });
  const missingRequired = buildAcceptanceReport({
    mode: "faithful-migration",
    original: { requiredViewports: [{ width: 1440, height: 900 }, { width: 390, height: 844 }], captures: [base] },
    clone: { requiredViewports: [{ width: 1440, height: 900 }, { width: 390, height: 844 }], captures: [base] },
  });

  assert.match(mismatch, /Recon capture \| fail \|.*capture-state identities/i);
  assert.match(missingRequired, /Recon capture \| fail \|.*required viewport/i);
});

test("visual metrics require source-derived tolerances before receiving a verdict", () => {
  const capture = {
    captureType: "exact-viewport",
    route: "/",
    viewport: { width: 1440, height: 900 },
    state: "default",
    deviceScaleFactor: 1,
  };
  const recon = { requiredViewports: [capture.viewport], captures: [capture] };
  const withoutTolerance = buildAcceptanceReport({
    mode: "faithful-migration",
    original: recon,
    clone: recon,
    visualDiff: { diffPixelRatio: 0, ssim: 1 },
  });
  const withTolerance = buildAcceptanceReport({
    mode: "faithful-migration",
    original: recon,
    clone: recon,
    visualDiff: {
      capture,
      diffPixelRatio: 0.01,
      ssim: 0.99,
      tolerances: {
        maxDiffPixelRatio: 0.02,
        minSsim: 0.98,
        source: {
          type: "source-repeat",
          sampleCount: 2,
          derivation: "max-observed-variance",
          samples: [
            { id: "repeat-a-b", capture, diffPixelRatio: 0.02, ssim: 0.98 },
            { id: "repeat-a-c", capture, diffPixelRatio: 0.01, ssim: 0.99 },
          ],
        },
      },
    },
  });
  const withoutSamples = buildAcceptanceReport({
    mode: "faithful-migration",
    original: recon,
    clone: recon,
    visualDiff: {
      capture,
      diffPixelRatio: 0,
      ssim: 1,
      tolerances: {
        maxDiffPixelRatio: 1,
        minSsim: 0,
        source: { type: "source-repeat", sampleCount: 2, derivation: "claimed-only" },
      },
    },
  });

  assert.match(withoutTolerance, /Visual comparison \| manual-review \|.*tolerance/i);
  assert.match(withTolerance, /Visual comparison \| pass \|/);
  assert.match(withoutSamples, /Visual comparison \| manual-review \|.*source-repeat/i);
});

test("compare-recon refuses to overwrite the final acceptance report", (t) => {
  const project = temporaryProject(t);
  const finalReport = path.join(project, "docs", "web-clone", "acceptance-report.md");
  const result = spawnSync(process.execPath, [
    compareRecon,
    "--project", project,
    "--mode", "faithful-migration",
    "--out", finalReport,
  ], { encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /acceptance-report\.md.*reserved/i);
  assert.equal(fs.existsSync(finalReport), false);
});

test("intermediate automated evidence never reports final pass while manual hard gates remain", () => {
  const capture = {
    captureType: "exact-viewport",
    route: "/",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    scroll: { x: 0, y: 0 },
    state: "default",
    motionPhase: "warm",
  };
  const action = { route: "/", type: "click", selector: "#menu", target: "Menu", outcome: { state: "open", semanticHash: "menu-open" }, changed: true };
  const markdown = buildAcceptanceReport({
    mode: "faithful-migration",
    original: { requiredViewports: [{ width: 1440, height: 900 }], captures: [capture] },
    clone: { requiredViewports: [{ width: 1440, height: 900 }], captures: [capture] },
    visualDiff: {
      capture,
      diffPixelRatio: 0,
      ssim: 1,
      tolerances: {
        maxDiffPixelRatio: 0,
        minSsim: 1,
        source: {
          type: "source-repeat",
          sampleCount: 2,
          derivation: "deterministic-fixture",
          samples: [
            { id: "repeat-a-b", capture, diffPixelRatio: 0, ssim: 1 },
            { id: "repeat-a-c", capture, diffPixelRatio: 0, ssim: 1 },
          ],
        },
      },
    },
    originalRoutes: { routes: [{ url: "https://original.test/", status: 200, inScope: true }] },
    cloneRoutes: { routes: [{ url: "https://clone.test/", status: 200, inScope: true }] },
    originalInteractions: { actions: [action] },
    cloneInteractions: { actions: [action] },
  });

  assert.match(markdown, /^# Automated Evidence/m);
  assert.match(markdown, /Automated gate status: manual-review/);
  assert.doesNotMatch(markdown, /- Status: pass/);
});

test("compare-recon cannot overwrite a final report without --project or through a symlink", (t) => {
  const project = temporaryProject(t);
  const docs = path.join(project, "docs", "web-clone");
  const finalReport = path.join(docs, "acceptance-report.md");
  const alias = path.join(project, "evidence.md");
  fs.mkdirSync(docs, { recursive: true });
  fs.writeFileSync(finalReport, "# Human acceptance\n");
  fs.symlinkSync(finalReport, alias);

  for (const output of [finalReport, alias]) {
    const result = spawnSync(process.execPath, [
      compareRecon,
      "--mode", "faithful-migration",
      "--out", output,
    ], { encoding: "utf8" });
    assert.notEqual(result.status, 0, output);
    assert.match(result.stderr, /acceptance-report|project|reserved/i);
    assert.equal(fs.readFileSync(finalReport, "utf8"), "# Human acceptance\n");
  }
});

test("source failures fail route coverage regardless of their evidence container", () => {
  const successfulSource = { url: "https://original.test/", status: 200, inScope: true, required: true };
  const successfulClone = { url: "https://clone.test/", status: 200, inScope: true, required: true };
  const failedSource = {
    url: "https://original.test/products/widget",
    status: 500,
    inScope: true,
    required: true,
    captureStatus: "failed",
    reason: "HTTP 500",
  };
  const skippedSource = {
    url: "https://original.test/contact",
    inScope: true,
    required: true,
    captureStatus: "skipped",
    reason: "capture timeout",
  };
  const cloneRoutes = { routes: [
    successfulClone,
    { url: "https://clone.test/products/widget", status: 200, inScope: true, required: true },
    { url: "https://clone.test/contact", status: 200, inScope: true, required: true },
  ] };

  for (const originalRoutes of [
    { routes: [successfulSource], failed: [failedSource] },
    { routes: [successfulSource], skipped: [skippedSource] },
  ]) {
    const markdown = buildAcceptanceReport({ mode: "faithful-migration", originalRoutes, cloneRoutes });
    assert.match(markdown, /Route coverage \| fail/);
  }
});

test("structural captures and asymmetric viewport declarations cannot satisfy exact recon", () => {
  const structural = {
    route: "/",
    viewport: { width: 1440, height: 900 },
    fullPage: true,
    structuralEvidence: true,
  };
  const exact = { ...structural, fullPage: false, structuralEvidence: false, captureType: "exact-viewport" };
  const structuralReport = buildAcceptanceReport({
    mode: "faithful-migration",
    original: { requiredViewports: [{ width: 1440, height: 900 }], captures: [structural] },
    clone: { requiredViewports: [{ width: 1440, height: 900 }], captures: [structural] },
  });
  const asymmetricReport = buildAcceptanceReport({
    mode: "faithful-migration",
    original: { requiredViewports: [{ width: 1440, height: 900 }], captures: [exact] },
    clone: { requiredViewports: [{ width: 390, height: 844 }], captures: [exact] },
  });

  assert.match(structuralReport, /Recon capture \| fail \|.*exact/i);
  assert.match(asymmetricReport, /Recon capture \| fail \|.*viewport/i);
});

test("visual gates reject invalid tolerances and missing required capture states", () => {
  const desktop = {
    captureType: "exact-viewport",
    route: "/",
    viewport: { width: 1440, height: 900 },
    state: "default",
    deviceScaleFactor: 1,
  };
  const mobile = { ...desktop, viewport: { width: 390, height: 844 } };
  const recon = { requiredViewports: [desktop.viewport, mobile.viewport], captures: [desktop, mobile] };
  const source = {
    type: "source-repeat",
    sampleCount: 2,
    derivation: "max-observed-variance",
    samples: [
      { id: "repeat-a-b", capture: desktop, diffPixelRatio: 0, ssim: 1 },
      { id: "repeat-a-c", capture: desktop, diffPixelRatio: 0, ssim: 1 },
    ],
  };
  const invalid = buildAcceptanceReport({
    mode: "faithful-migration",
    original: recon,
    clone: recon,
    visualDiff: { capture: desktop, diffPixelRatio: 1, ssim: 0, tolerances: { maxDiffPixelRatio: 100, minSsim: -100, source } },
  });
  const incomplete = buildAcceptanceReport({
    mode: "faithful-migration",
    original: recon,
    clone: recon,
    visualDiff: { capture: desktop, diffPixelRatio: 0, ssim: 1, tolerances: { maxDiffPixelRatio: 0, minSsim: 1, source } },
  });

  assert.match(invalid, /Visual comparison \| fail \|.*tolerance/i);
  assert.match(incomplete, /Visual comparison \| fail \|.*capture|state/i);
});

test("interaction gates reject duplicate and errored actions but ignore branded copy-only differences", () => {
  const base = {
    route: "/",
    type: "click",
    selector: "#menu",
    target: "Menu",
    changed: true,
    observable: { semanticHash: "menu-open" },
    before: { url: "https://source.test/", htmlHash: "before" },
    after: { url: "https://source.test/", htmlHash: "after", title: "Source title", bodyTextStart: "Source copy" },
  };
  const duplicate = buildAcceptanceReport({
    mode: "faithful-migration",
    originalInteractions: { actions: [base, { ...base, after: { ...base.after, htmlHash: "other" } }] },
    cloneInteractions: { actions: [base] },
  });
  const errored = buildAcceptanceReport({
    mode: "faithful-migration",
    originalInteractions: { actions: [{ ...base, error: "click failed", changed: false }] },
    cloneInteractions: { actions: [{ ...base, error: "click failed", changed: false }] },
  });
  const branded = buildAcceptanceReport({
    mode: "branded-recreation",
    originalInteractions: { actions: [base] },
    cloneInteractions: { actions: [{
      ...base,
      target: "Navigation",
      before: { ...base.before, url: "https://clone.test/" },
      after: { ...base.after, url: "https://clone.test/", title: "Destination title", bodyTextStart: "Destination copy" },
    }] },
  });

  assert.match(duplicate, /Interaction evidence \| fail \|.*duplicate/i);
  assert.match(errored, /Interaction evidence \| fail \|.*error/i);
  assert.match(branded, /Interaction evidence \| pass \|/);
});

test("visual gates reject out-of-domain measurements and structural source-repeat samples", () => {
  const capture = {
    captureType: "exact-viewport", route: "/", viewport: { width: 1440, height: 900 }, state: "default", deviceScaleFactor: 1,
  };
  const recon = { requiredViewports: [capture.viewport], captures: [capture] };
  const source = {
    type: "source-repeat", sampleCount: 2, derivation: "source repeat", samples: [
      { id: "one", capture, diffPixelRatio: 0, ssim: 1 },
      { id: "two", capture, diffPixelRatio: 0, ssim: 1 },
    ],
  };
  const invalidMetric = buildAcceptanceReport({
    mode: "faithful-migration", original: recon, clone: recon,
    visualDiff: { capture, diffPixelRatio: 1.1, ssim: 1, tolerances: { maxDiffPixelRatio: 0, minSsim: 1, source } },
  });
  const structuralRepeat = buildAcceptanceReport({
    mode: "faithful-migration", original: recon, clone: recon,
    visualDiff: {
      capture, diffPixelRatio: 0, ssim: 1,
      tolerances: {
        maxDiffPixelRatio: 0, minSsim: 1,
        source: { ...source, samples: source.samples.map((sample) => ({ ...sample, capture: { ...capture, fullPage: true, structuralEvidence: true } })) },
      },
    },
  });

  assert.match(invalidMetric, /Visual comparison \| fail \|.*0\.\.1/i);
  assert.match(structuralRepeat, /Visual comparison \| manual-review \|.*source-repeat/i);
});

test("default-required skipped source routes fail after normalized deduplication", () => {
  const originalRoutes = {
    routes: [{ url: "https://original.test/", status: 200 }],
    skipped: [{ url: "https://original.test/private", captureStatus: "skipped", reason: "timeout" }],
  };
  const cloneRoutes = { routes: [
    { url: "https://clone.test/", status: 200 },
    { url: "https://clone.test/private", status: 200 },
  ] };
  const markdown = buildAcceptanceReport({ mode: "faithful-migration", originalRoutes, cloneRoutes });

  assert.match(markdown, /Route coverage \| fail/);
});

test("normalizes explicit and captured interaction outcomes without losing DOM result hashes", () => {
  const base = {
    route: "/", type: "click", selector: "#menu", state: "open", changed: true,
    before: { url: "https://source.test/", htmlHash: "before", scrollY: 0, counts: { dialogs: 0 } },
  };
  const explicit = {
    ...base,
    expected: {
      state: "open", semanticHash: "menu-open", resultingHash: "source-raw", url: "/", activeElement: "", scrollDelta: 0, countDelta: { dialogs: 1 },
      title: "Source navigation", bodyTextStart: "Source copy",
    },
  };
  const captured = {
    ...base,
    before: { ...base.before, url: "https://clone.test/" },
    after: { url: "https://clone.test/", htmlHash: "menu-open", scrollY: 0, counts: { dialogs: 1 }, title: "Clone navigation", bodyTextStart: "Clone copy" },
    observable: { semanticHash: "menu-open", state: "open", url: "/", activeElement: "", scrollDelta: 0, countDelta: { dialogs: 1 } },
  };
  const sameResult = buildAcceptanceReport({
    mode: "branded-recreation", originalInteractions: { actions: [explicit] }, cloneInteractions: { actions: [captured] },
  });
  const differentDom = buildAcceptanceReport({
    mode: "branded-recreation",
    originalInteractions: { actions: [{ ...base, observable: { ...captured.observable, semanticHash: "source-open" }, after: { ...captured.after, htmlHash: "source-open" } }] },
    cloneInteractions: { actions: [captured] },
  });

  assert.match(sameResult, /Interaction evidence \| pass/);
  assert.match(differentDom, /Interaction evidence \| fail/);
});

test("probe-shaped interaction evidence compares semantic state instead of raw page hashes", () => {
  const base = {
    route: "/", type: "click", selector: "#menu", changed: true,
    observable: { url: "/", state: "open", activeElement: "button", scrollDelta: 0, countDelta: { dialogs: 1 } },
  };
  const sameSemantic = buildAcceptanceReport({
    mode: "branded-recreation",
    originalInteractions: { actions: [{ ...base, observable: { ...base.observable, semanticHash: "menu-open", resultingHash: "source-raw" } }] },
    cloneInteractions: { actions: [{ ...base, observable: { ...base.observable, semanticHash: "menu-open", resultingHash: "clone-raw" } }] },
  });
  const differentSemantic = buildAcceptanceReport({
    mode: "branded-recreation",
    originalInteractions: { actions: [{ ...base, observable: { ...base.observable, semanticHash: "menu-open", resultingHash: "same-raw" } }] },
    cloneInteractions: { actions: [{ ...base, observable: { ...base.observable, semanticHash: "menu-closed", resultingHash: "same-raw" } }] },
  });

  assert.match(sameSemantic, /Interaction evidence \| pass/);
  assert.match(differentSemantic, /Interaction evidence \| fail/);
});

test("ambiguous required overlay evidence cannot pass an interaction gate", () => {
  const action = {
    route: "/", type: "click", selector: "#open", changed: true,
    observable: { semanticHash: "same", ambiguous: true, ambiguityReason: "Multiple unbound dialog overlays changed." },
  };
  const report = buildAcceptanceReport({
    mode: "branded-recreation", originalInteractions: { actions: [action] }, cloneInteractions: { actions: [action] },
  });
  assert.match(report, /Interaction evidence \| fail/);
});

test("required interaction actions without an observable semantic hash fail closed", () => {
  const action = {
    route: "/", type: "click", selector: "#menu", changed: true,
    before: { url: "https://source.test/", htmlHash: "before" },
    after: { url: "https://source.test/", htmlHash: "same-result" },
  };
  const report = buildAcceptanceReport({
    mode: "branded-recreation",
    originalInteractions: { actions: [action] },
    cloneInteractions: { actions: [action] },
  });

  assert.match(report, /Interaction evidence \| fail \|.*semantic hash/i);
});
