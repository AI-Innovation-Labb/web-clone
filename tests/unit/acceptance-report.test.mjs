import test from "node:test";
import assert from "node:assert/strict";
import { buildAcceptanceReport } from "../../scripts/compare-recon.mjs";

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
    originalInteractions: { actions: [{ changed: true }], discovered: { interactive: [{}], canvases: [] } },
    cloneInteractions: { actions: [{ changed: true }], discovered: { interactive: [{}], canvases: [] } },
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
    cloneRoutes: { routes: [] },
  });

  assert.match(markdown, /- Status: fail/);
  assert.match(markdown, /\| Visual comparison \| fail \| PNG dimensions must match\./);
  assert.match(markdown, /\| Route coverage \| fail \| 0% required-route coverage/);
  assert.match(markdown, /Missing required routes: \/contact/);
});
