---
name: web-clone
description: Use when Codex needs to migrate, reconstruct, clone, rebrand, or study a public-facing corporate website or enterprise marketing site from one or more URLs, including requests such as 企业官网复刻、官网迁移、仿站、品牌化重建、clone website, rebuild corporate site, or pixel-faithful recreation. Covers authorized faithful migration and clean branded recreation, multi-page route/template discovery, content replacement, browser evidence, responsive and interaction QA, and advanced video/Canvas/WebGL paths.
---

# Web Clone

Reconstruct enterprise websites from observable evidence. Preserve the destination project's conventions, keep rights and scope explicit, and never claim fidelity without browser evidence.

## Core Rules

1. Select and record one operating mode before acquiring assets or writing implementation:
   - `faithful-migration`: the user owns the target or has explicit authorization; preserve approved routes, content, assets, metadata, and behavior.
   - `branded-recreation`: the target is a public reference; preserve only approved structure, rhythm, interaction patterns, and design principles while replacing identity and content.
2. Treat public visibility as access, not permission. Do not bypass authentication, robots restrictions, payment, access control, or anti-bot measures. Do not copy private APIs, credentials, user data, analytics IDs, proprietary backend logic, or unlicensed assets.
3. Work source-first. Prefer, in order, user-supplied authorized source, public source with a compatible license, authorized deployed static assets, source maps or runtime capture, and finally measured visual inference. Label advanced implementation findings `SOURCE`, `PARTIAL`, or `GUESS`; unlabeled findings are `GUESS`.
4. Do not make an exact, parity, pixel-faithful, or complete claim until the original and reconstruction have browser captures at matched dimensions and states. Without browser access, stop fidelity assessment and report the setup gap.
5. Preserve an existing stack unless replacement is part of the request. Otherwise choose the smallest maintainable stack that reproduces observed behavior.

## Response Contract

In every implementation plan, blocked response, and final handoff, state the selected mode, authority basis, scope, and reuse rights; name the routed references read and why any conditional reference was not read; enumerate the complete Required Artifacts set with `not-applicable` entries retained; and partition planned or delivered work into `exact`, `approximate`, `mocked`, `out-of-scope`, `blocked`, or `not-applicable`. Read [acceptance.md](references/acceptance.md) while planning evidence gates, not only during final QA. Do not read [static-mirror.md](references/static-mirror.md) merely because a site is described as static: first confirm that the deployed build is fully downloadable and that authorization includes mirroring. For a multi-page build, state the shared-shell, one-verified-representative-route-per-template-family, then structured-route-expansion order. For advanced effects, also expose `SOURCE`, `PARTIAL`, and `GUESS` findings and the visible or evidentiary gaps behind every approximation.

## Portable Invocation

Locate this installed `SKILL.md`, then set its containing directory explicitly. Never assume the current working directory is the skill directory.

```bash
SKILL_DIR="<skill-dir>"
PROJECT="<project>"

node "$SKILL_DIR/scripts/preflight.mjs" --project "$PROJECT"
node "$SKILL_DIR/scripts/init-clone.mjs" \
  --project "$PROJECT" \
  --url "<target-url>" \
  --mode faithful-migration \
  --stack existing
```

Use `branded-recreation` for public-reference rebuilding. Pass all script inputs and outputs as explicit paths under `<project>`; do not introduce a required home-directory layout. Run a script with `--help` before using optional flags.

## Required Artifacts

Keep the auditable contract under `<project>/docs/web-clone/`:

```text
project.json                 authorization.md
site-inventory.json          route-map.json
template-map.json            design-tokens.json
brand-profile.json           content-inventory.json
content-replacement-map.json interaction-matrix.json
recreation-brief.md          acceptance-report.md
replacement-guide.md         screenshots/
```

Retain every contract file. Mark an irrelevant artifact `not-applicable`; never silently omit it. Keep failed or skipped routes and captures with URL, reason, status, and retry result.

## Eight-Phase Workflow

### 1. Establish Authority, Mode, and Scope

Record target URLs, ownership or authorization, selected mode, route and locale scope, destination project, desired stack, backend expectations, deployment target, and content/asset reuse rights in `project.json` and `authorization.md`.

Stop acquisition when authority is unclear. In `branded-recreation`, identify replacement brand inputs and forbidden source assets immediately. Read [content-migration.md](references/content-migration.md) whenever content, identity, media, localization, CMS data, or external services must be preserved or replaced.

### 2. Run Preflight and Preserve a Baseline

Inspect repository instructions, framework, package manager, and existing build/test commands. Run the existing build or test baseline before editing. Then run:

```bash
node "$SKILL_DIR/scripts/preflight.mjs" --project "$PROJECT"
node "$SKILL_DIR/scripts/init-clone.mjs" \
  --project "$PROJECT" --url "<target-url>" --mode "<mode>" --stack existing
```

Preflight must not install global tools or alter user-wide configuration. Follow its local install action if Playwright is absent. Browser unavailability is a hard stop only for capture and fidelity claims; it may still produce setup guidance.

### 3. Reconnoiter the Source

Use `recon-site.mjs` for full-page width captures and inventory; those screenshots are structural evidence only, not exact viewport evidence. Separately capture the original at exact `1440x900`, `768x1024`, and `390x844` viewports with the host browser-control tool or a separate Playwright viewport capture. Record fixed/sticky UI and cold-load motion separately from warm steady state. Crawl same-site routes, navigation and footer links, locales, canonical URLs, metadata, schema, forms, downloads, embeds, fonts, CSS backgrounds, images, video, Canvas, and WebGL.

```bash
DOCS="$PROJECT/docs/web-clone"

node "$SKILL_DIR/scripts/recon-site.mjs" \
  --url "<target-url>" --out "$DOCS/recon" --label original
node "$SKILL_DIR/scripts/route-crawl.mjs" \
  --url "<target-url>" --out "$DOCS/routes-original" \
  --label original --max-pages 50 --max-depth 3
node "$SKILL_DIR/scripts/interaction-probe.mjs" \
  --url "<target-url>" --out "$DOCS/interactions-original" --label original
```

Use `network-capture.mjs` for public data-driven pages, `asset-harvest.mjs` only for authorized/reusable assets, and `sourcemap-hunt.mjs` for source analysis. Network bodies are omitted by default; any opted-in fixture path must be same-origin, public, bounded, structured, and redacted. Store evidence paths and rights classification in the inventories.

### 4. Classify Routes and Choose a Strategy

Generate enterprise inventories from captured evidence:

```bash
node "$SKILL_DIR/scripts/enterprise-inventory.mjs" \
  --project "$PROJECT" \
  --routes "$DOCS/routes-original/original-route-map.json" \
  --recon "$DOCS/recon/original-recon.json"
```

Read [assessment.md](references/assessment.md) to assign L1-L6 complexity and report the expected exact, approximate, mocked, out-of-scope, and blocked regions before implementation.

- For any multi-page corporate or marketing site, read [enterprise-sites.md](references/enterprise-sites.md).
- For an authorized, fully downloadable static build where mirroring is appropriate, read [static-mirror.md](references/static-mirror.md). Never use mirroring for branded recreation.
- For L4-L6, SaaS-shaped, motion-heavy, video, Canvas, or WebGL targets, read [complex-playbooks.md](references/complex-playbooks.md).
- For Canvas, WebGL, WebGPU, Three.js, shader, source-map, or frame-capture work, read both [reverse-engineering.md](references/reverse-engineering.md) and [effect-extraction.md](references/effect-extraction.md). Read the repository-contained [marbles-case.md](references/marbles-case.md) only when displacement-map/SVG-filter architecture or AI-generated source analysis is relevant.

### 5. Specify Before Building

Model three levels: shared shell, template family, and route instance. Complete `route-map.json`, `template-map.json`, `design-tokens.json`, `content-inventory.json`, `content-replacement-map.json`, `interaction-matrix.json`, and `recreation-brief.md` from evidence.

For `branded-recreation`, finish `brand-profile.json` and every visible source-to-destination content status before implementation. Read [design-dna.md](references/design-dna.md) only when a branded recreation needs a structured style model; it must not replace measured source evidence. Define responsive behavior, SEO/schema, interaction states, external-service substitutes, and representative routes here.

### 6. Build Representative Templates First

Build shared foundations first: local licensed fonts, tokens, layout containers, header, navigation, footer, icons, metadata helpers, content types, and asset paths. Then:

1. Build one complete representative route per template family.
2. Verify that route at all required viewports and states.
3. Instantiate remaining routes from structured, CMS-shaped content.
4. Keep forms and write operations inert, mocked, or connected only to user-supplied services; label the choice.
5. Implement advanced effects only after their observable contract and exact/approximate status are recorded.

Do not improve away target behavior during faithful migration. Do not leak source identity or organization-specific claims into branded recreation.

### 7. Run Measured Acceptance

Read [acceptance.md](references/acceptance.md) before any final QA or fidelity statement. Compare original and reconstruction at identical viewport, scroll position, interaction state, media time, font readiness, device scale, and motion phase. Establish tolerances from repeated source captures; mask dynamic regions explicitly. `recon-site.mjs` full-page width captures remain structural evidence only. Capture exact `1440x900`, `768x1024`, and `390x844` viewport/state pairs, including fixed/sticky UI, with the host browser-control tool or a separate Playwright viewport capture. Mark exact records with `captureType: "exact-viewport"`; pair visual results to every required capture-state identity and store structured `source-repeat` tolerance provenance.

Capture clone recon, routes, and interactions with the same configuration as the source:

```bash
node "$SKILL_DIR/scripts/recon-site.mjs" \
  --url "<clone-url>" --out "$DOCS/recon" --label clone
node "$SKILL_DIR/scripts/route-crawl.mjs" \
  --url "<clone-url>" --out "$DOCS/routes-clone" \
  --label clone --max-pages 50 --max-depth 3
node "$SKILL_DIR/scripts/interaction-probe.mjs" \
  --url "<clone-url>" --out "$DOCS/interactions-clone" --label clone
```

Then run visual metrics and aggregate evidence:

```bash
node "$SKILL_DIR/scripts/visual-diff.mjs" \
  --original "$DOCS/screenshots/original/home-1440x900-warm.png" \
  --clone "$DOCS/screenshots/clone/home-1440x900-warm.png" \
  --out "$DOCS/visual-diff.json" \
  --diff "$DOCS/screenshots/diff.png"

node "$SKILL_DIR/scripts/compare-recon.mjs" \
  --project "$PROJECT" --mode "<mode>" \
  --original "$DOCS/recon/original-recon.json" \
  --clone "$DOCS/recon/clone-recon.json" \
  --visual-diff "$DOCS/visual-diff.json" \
  --original-routes "$DOCS/routes-original/original-route-map.json" \
  --clone-routes "$DOCS/routes-clone/clone-route-map.json" \
  --original-interactions "$DOCS/interactions-original/original-interactions.json" \
  --clone-interactions "$DOCS/interactions-clone/clone-interactions.json" \
  --out "$DOCS/automated-evidence.md"
```

The `compare-recon.mjs` output is intermediate automated evidence; it must never overwrite `acceptance-report.md`, and its fixed-gate statuses are provisional. Complete the final report by combining raw metrics with source-derived tolerances and the build, network, accessibility, and content-rights checks in [acceptance.md](references/acceptance.md). Also run project lint, typecheck, tests, and production build when available; check route and interaction matrices, keyboard access, reduced motion, headings, landmarks, focus, alt text, labels, contrast, overflow, console/page errors, failed assets, unexpected original-host requests, credentials, and analytics identifiers.

### 8. Handoff Explicit Status

Read [deliverables.md](references/deliverables.md) when preparing the final artifact set and handoff. Complete `acceptance-report.md` and `replacement-guide.md` with local run/test/build/deploy commands using portable paths.

For each route, template, interaction, form, media item, external dependency, and advanced subsystem, report one status: `exact`, `approximate`, `mocked`, `out-of-scope`, `blocked`, or `not-applicable`. Cite browser captures and measured results for exact claims; describe visible gaps and missing evidence for all other states.

## Completion Gate

Do not call the work complete until:

- authority, mode, scope, and rights are recorded;
- every in-scope route belongs to a verified template family;
- required content has `reuse`, `rewrite`, `replace`, `omit`, or `pending-user-input` status;
- original and clone browser evidence exists for every fidelity claim;
- route, interaction, build, network, responsive, and accessibility gates have explicit results;
- failures and skipped checks remain visible in `acceptance-report.md`;
- the handoff distinguishes exact work from approximations and mocks.
