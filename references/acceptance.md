# Evidence-Backed Acceptance

## Table of Contents

- [Hard gates](#hard-gates)
- [Stable capture contract](#stable-capture-contract)
- [Cold and warm motion](#cold-and-warm-motion)
- [Dynamic-region masks](#dynamic-region-masks)
- [Route matrix](#route-matrix)
- [Interaction matrix](#interaction-matrix)
- [Visual metrics](#visual-metrics)
- [Automated evidence is intermediate](#automated-evidence-is-intermediate)
- [Build, network, and console gates](#build-network-and-console-gates)
- [Accessibility and responsive gates](#accessibility-and-responsive-gates)
- [Report statuses](#report-statuses)
- [Acceptance report shape](#acceptance-report-shape)
- [Completion checklist](#completion-checklist)

Use this contract before making any fidelity, parity, completeness, or production-readiness claim. Acceptance compares observable behavior under controlled conditions; code inspection alone is not acceptance.

## Hard Gates

Stop or downgrade the claim when:

- no browser is available for the original or reconstruction;
- capture dimensions differ;
- font readiness, device scale, motion phase, scroll position, or interaction state is uncontrolled;
- an in-scope route or required state has no source baseline;
- source rights or authorization are unresolved;
- production build, required tests, or critical assets fail;
- original-host requests, credentials, or analytics identifiers remain unexpectedly;
- an advanced effect has no exact/approximate decision and evidence.

A failed hard gate remains in `acceptance-report.md`. Do not hide it by averaging passing checks. Fixed-gate statuses emitted by automated tools are provisional until the complete acceptance contract is evaluated.

## Stable Capture Contract

For each comparable capture, record:

```json
{
  "captureType": "exact-viewport",
  "route": "/products/widget",
  "viewport": { "width": 1440, "height": 900 },
  "deviceScaleFactor": 1,
  "scroll": { "x": 0, "y": 0 },
  "state": "menu-closed",
  "motionPhase": "warm",
  "mediaTime": null,
  "fontsReady": true,
  "reducedMotion": false,
  "colorScheme": "light",
  "capturedAt": "",
  "maskId": "source-dynamic-v1",
  "image": "screenshots/original/home-1440-warm.png"
}
```

The original and clone capture-state identities must match. Exact evidence must opt in with `captureType: "exact-viewport"`; missing provenance is not exact. Use the same browser engine when possible. Never resize one image to make mismatched dimensions comparable; fail the comparison and recapture.

Default exact viewport set:

- desktop: `1440x900`;
- tablet: `768x1024`;
- mobile: `390x844`.

Add breakpoint-adjacent widths when layout behavior changes. The full-page width screenshots from `recon-site.mjs` are structural evidence only. They do not satisfy exact visual acceptance because their image height expands with document content and fixed/sticky UI may be represented differently. Use the host browser-control tool or a separate Playwright viewport capture for exact `1440x900`, `768x1024`, and `390x844` viewport/state evidence, including fixed/sticky UI and motion states.

Wait for:

1. navigation response and required API fixtures;
2. `document.fonts.ready`;
3. known image/video readiness;
4. layout stabilization;
5. the selected cold or warm motion phase.

Record timeouts and partial readiness. Do not silently extend waits until a preferred frame happens to appear.

## Cold and Warm Motion

Capture motion in two contracts:

- `cold`: first visit with the intended cache/session state; includes loader, entrance, autoplay, and first-scroll choreography.
- `warm`: settled repeatable state after entrance motion and font/media readiness.

For time-based media or animation, record a deterministic media time, animation progress, scroll trigger, or frame condition. If deterministic control is impossible, collect repeated samples and report the variability.

Test `prefers-reduced-motion` separately when the source exposes motion. Reduced-motion behavior is an interaction/accessibility state, not a dynamic mask.

## Dynamic-Region Masks

Mask only regions proven nondeterministic, such as:

- timestamps and live counters;
- randomized or rotating content;
- ads and third-party embeds;
- live maps, video frames, or streams without deterministic seeking;
- consent UI that cannot share controlled state;
- approved personalized content.

For every mask, record selector or coordinates, route, reason, evidence of variability, and version. Apply equivalent geometry to original and clone. Report masked-area ratio so a large mask cannot create a misleading pass.

Do not mask stable mismatches in layout, typography, color, source content, or implemented effects. Do not treat an entire hero as dynamic because one small media region changes.

## Route Matrix

Acceptance is route-based and template-aware:

| Route | Family | Desktop | Tablet | Mobile | Metadata | Status |
|---|---|---|---|---|---|---|
| `/` | home | required | required | required | required | pending |
| `/products/widget` | product-detail | required | representative | required | required | pending |

Verify every in-scope route for:

- HTTP/navigation success and intended canonical;
- shell and template-family membership;
- route-specific content and media;
- metadata, headings, links, and schema;
- required responsive states;
- failed/skipped capture visibility.

A representative route may cover family-level visual checks, but every route still needs navigation, content, metadata, asset, and link checks. Route exceptions receive their own captures.

## Interaction Matrix

Use `interaction-matrix.json` as an executable acceptance list:

```json
{
  "route": "/contact",
  "component": "contact form",
  "trigger": "submit empty form",
  "viewport": "mobile",
  "expected": "required errors are visible and associated with fields",
  "sourceEvidence": "interactions-original/contact-empty.png",
  "cloneEvidence": "interactions-clone/contact-empty.png",
  "implementationStatus": "exact",
  "result": "pass"
}
```

Include observed states for:

- navigation, mega menus, mobile menus, and locale selection;
- hover, focus, active, disabled, loading, and error states;
- tabs, accordions, disclosures, dialogs, and carousels;
- filters, search, pagination, and empty results;
- form validation, safe submission mock, success, and failure;
- scroll-triggered sections, sticky transitions, and route transitions;
- video/media controls and deterministic playback states;
- pointer/touch interactions for Canvas/WebGL;
- keyboard and reduced-motion alternatives.

Never submit a destructive production action during probing. If browser automation cannot produce a trusted event required by the target, record the limitation and use an approved manual witness rather than claiming a pass.

## Visual Metrics

Use pixel difference and SSIM as complementary evidence:

- Pixel-difference ratio answers how many pixels exceed the configured threshold.
- RMSE summarizes channel-distance magnitude.
- SSIM estimates structural similarity and is more tolerant of small rendering noise.
- Screenshots and diff images remain necessary to locate and interpret failures.

Establish tolerance from repeated original-source captures under the same contract. A universal threshold is invalid across sites, browsers, font stacks, animation, and media.

Record the derivation in the visual evidence rather than supplying an unbounded label:

```json
{
  "tolerances": {
    "maxDiffPixelRatio": 0.012,
    "minSsim": 0.982,
    "source": {
      "type": "source-repeat",
      "sampleCount": 2,
      "derivation": "maximum observed source-to-source variability",
      "samples": [
        { "id": "repeat-a-b", "capture": { "captureType": "exact-viewport", "route": "/", "viewport": { "width": 1440, "height": 900 }, "state": "default" }, "diffPixelRatio": 0.012, "ssim": 0.982 },
        { "id": "repeat-a-c", "capture": { "captureType": "exact-viewport", "route": "/", "viewport": { "width": 1440, "height": 900 }, "state": "default" }, "diffPixelRatio": 0.009, "ssim": 0.988 }
      ]
    }
  },
  "viewports": [
    {
      "capture": { "captureType": "exact-viewport", "route": "/", "viewport": { "width": 1440, "height": 900 }, "state": "default" },
      "diffPixelRatio": 0.008,
      "ssim": 0.991
    }
  ]
}
```

Every required exact capture-state identity needs one visual result. Ratios and SSIM bounds must remain in `0..1`; missing states, duplicate identities, or invalid bounds fail the automated visual gate.

Interpretation rules:

1. Compare source-to-source variability before source-to-clone.
2. Require equal dimensions; never rescale for a score.
3. Report mask coverage and threshold settings.
4. Review diff regions visually; a high aggregate score can hide a critical logo, CTA, or layout failure.
5. Report per route, viewport, and state before any aggregate.
6. Treat an aggregate as a summary, not evidence that every route passed.

An `exact` visual status requires measurements within the documented tolerance plus review of the diff. An unmeasured similarity can only be `approximate` or `blocked`.

## Automated Evidence Is Intermediate

Always direct `compare-recon.mjs` to `<project>/docs/web-clone/automated-evidence.md` with `--out`. Never write its output over `acceptance-report.md`. Its fixed-gate statuses are provisional because the command aggregates only the evidence supplied to it.

The final `acceptance-report.md` must combine raw metrics with source-derived tolerances, then add build, network, accessibility, content rights, responsive, interaction, licensing, and external-service checks. A passing `automated-evidence.md` is one input to that report, not a final acceptance verdict.

## Build, Network, and Console Gates

Run available destination commands and record command, exit code, and timestamp:

- formatting/lint;
- typecheck;
- unit/integration/end-to-end tests;
- production build;
- static export or route generation when applicable.

During browser acceptance, fail or explain:

- console errors and unhandled page errors;
- failed first-party assets or API requests;
- mixed content and CSP failures;
- unexpected requests to the original host;
- source analytics, pixels, CRM IDs, or consent configuration;
- credentials, tokens, private URLs, or source maps not intended for deployment;
- online-only dependencies that the handoff calls offline-capable.

Approved embeds and destination services remain visible in the network inventory with owner and purpose.

## Accessibility and Responsive Gates

Check at least one representative route per family and each unique interactive component:

- headings, landmarks, document title, and language;
- keyboard order, visible focus, escape/close behavior, and focus return;
- accessible names, labels, descriptions, validation, and status announcements;
- image alternatives, captions/transcripts, and autoplay controls;
- contrast, zoom/reflow, text spacing, and non-color cues;
- mobile navigation, touch targets, text wrapping, media crop, and horizontal overflow;
- reduced-motion behavior and non-motion access to content.

Run automated tooling when available, then record manual keyboard and responsive checks. An automated zero-violation result is not a complete accessibility pass.

## Report Statuses

Assign one status per route, interaction, external service, and advanced subsystem:

| Status | Meaning | Evidence required |
|---|---|---|
| `exact` | Observable contract matches within measured tolerance | Matched browser evidence and passing gates |
| `approximate` | Intent is implemented with a known visible/behavioral difference | Original/clone evidence and gap description |
| `mocked` | UI state exists without production backend behavior | Interaction evidence and mock boundary |
| `out-of-scope` | Explicitly excluded before build | Scope record and rationale |
| `blocked` | Required evidence/input/capability is unavailable | Blocker, attempts, and next action |
| `not-applicable` | Contract item does not apply | Brief reason |

Do not use “done,” “parity,” or a percentage as a substitute for these statuses. Percentages are summaries only and must not erase blocked or mocked behavior.

## Acceptance Report Shape

`acceptance-report.md` should contain, in order:

1. Target, mode, scope, tool/browser versions, and acceptance timestamp.
2. Executive verdict with exact/approximate/mocked/out-of-scope/blocked counts.
3. Capture contract, source variability, thresholds, and masks.
4. Route matrix with per-viewport results.
5. Interaction matrix with evidence links.
6. Visual metrics and reviewed diff findings.
7. Build, test, console, network, responsive, and accessibility gates.
8. Content, rights, external-service, and security residuals.
9. Known gaps and skipped checks.
10. Reproduction commands using `<skill-dir>` and `<project>`-relative paths.

Each failure includes expected behavior, actual behavior, evidence, severity, owner if known, and next action. A skipped check is not a pass.

## Completion Checklist

- Original and clone captures share dimensions and state keys.
- Cold/warm motion and dynamic masks are explicit.
- Every in-scope route and required interaction has a result.
- Pixel/SSIM results use source-derived tolerance and reviewed diffs.
- Build, test, console, network, responsive, and accessibility gates are recorded.
- Exact claims cite matched browser and metric evidence.
- Approximate, mocked, blocked, skipped, and out-of-scope work remains visible.
- The replacement guide documents every residual service and user-owned input.
