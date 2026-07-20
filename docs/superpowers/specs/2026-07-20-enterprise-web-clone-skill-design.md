# Enterprise Web Clone Skill Design

## Status

Approved direction: Codex-first, Claude Code compatible. This document defines
the first implementation scope for adapting `Jane-xiaoer/claude-skill-web-clone`
into a portable enterprise website reconstruction skill.

## Objective

Turn the existing source-first website cloning methodology into a reusable skill
for reconstructing public-facing corporate websites. The skill must inspect a
live site, classify its routes and templates, capture its design and interaction
system, rebuild the requested scope with maintainable code, replace brand/content
when required, and produce evidence-backed acceptance results.

The skill must work end to end in Codex without relying on Claude-specific slash
commands, agent teams, or absolute paths. Claude Code remains supported through
the same `SKILL.md` and scripts.

## Primary Use Cases

1. Migrate a company-owned static or CMS website into a modern codebase while
   preserving its visible design, content, routes, and interactions.
2. Recreate the information architecture and visual language of a public
   reference site using the user's own brand, copy, and licensed assets.
3. Rebuild a multi-page corporate site whose original repository is missing or
   whose current stack must be replaced.
4. Reproduce a premium marketing site with scroll, video, Canvas, or WebGL
   effects after the ordinary corporate workflow has classified it as advanced.

## Non-Goals

- Bypassing authentication, payment, access control, robots restrictions, or
  anti-bot measures.
- Copying proprietary backend logic, private APIs, credentials, analytics IDs,
  user data, or unlicensed brand assets.
- Claiming functional parity for payments, account systems, search, CMS editing,
  or business workflows unless the user explicitly scopes and supplies them.
- Requiring a specific frontend framework. Preserve an existing project stack;
  otherwise choose the smallest stack that can reproduce the observed behavior.
- Making multi-agent execution mandatory. Parallel builders may accelerate large
  sites, but one agent must be able to complete the full workflow.

## Operating Modes

### Faithful Migration

Use only when the user owns the site or has explicit authorization. Preserve
routes, content, public assets, metadata, and observable behavior. Static mirror
is allowed when licensing and deployment architecture permit it. Remove trackers,
secrets, and original production API dependencies unless explicitly retained.

### Branded Recreation

Use for public reference sites when the user wants a new corporate site inspired
by the reference. Preserve only the approved information architecture, layout
rhythm, interaction model, and design principles. Replace logos, copy, imagery,
fonts without a reuse license, tracking identifiers, and organization-specific
claims. Implement behavior as clean source instead of redistributing compiled
bundles.

The selected mode must be recorded before asset acquisition or implementation.

## Skill Architecture

### Core Skill

Keep `SKILL.md` under 500 lines and focused on the decision path:

1. Confirm authority, mode, scope, output project, and target URLs.
2. Run preflight checks and establish a clean baseline.
3. Capture routes, viewports, assets, content, interactions, and technical signals.
4. Classify the site and select mirror, conventional rebuild, or advanced path.
5. Create route, template, design, content, and interaction specifications.
6. Build shared foundations, page templates, pages, and advanced effects.
7. Run route-level visual, behavioral, build, accessibility, and network checks.
8. Produce an acceptance report, residual-gap list, and replacement guide.

Put trigger conditions entirely in the YAML `description`. Include Chinese and
English phrases for corporate website migration, reconstruction, cloning,
rebranding, and pixel-faithful reproduction.

### Progressive References

Retain useful upstream references and reorganize them so the core skill loads
only what the current target requires:

- `references/enterprise-sites.md`: corporate route taxonomy, shared shell,
  page-template detection, localization, SEO, forms, CMS-shaped content, and
  common enterprise acceptance checks.
- `references/content-migration.md`: brand profile, content inventory,
  replacement mapping, asset rights, and branded-recreation rules.
- `references/acceptance.md`: viewport/state capture contract, visual metrics,
  interaction checks, network checks, and report schema.
- `references/static-mirror.md`: load only for authorized static migration.
- `references/complex-playbooks.md`: load only for L4-L6 sites.
- `references/effect-extraction.md` and `references/reverse-engineering.md`: load
  only for video, Canvas, WebGL, Three.js, or source-analysis work.
- `references/design-dna.md`: load only in branded recreation mode.
- `references/assessment.md`: keep as the complexity and fidelity rubric.

Remove personal workflow assumptions and references to private local case files.
Keep legally required upstream attribution in `LICENSE` and repository-facing
documentation.

### Executable Tools

Preserve the existing probes, then make them portable and testable:

- Resolve the skill root from each script's own location. Never require
  `/Users/jane`, `~/.codex`, or `~/.claude` paths.
- Accept explicit `--project`, `--out`, and input paths. Resolve relative paths
  against the caller's current project.
- Add a preflight command that reports Node compatibility, browser/Playwright
  availability, writable output paths, and missing optional capabilities.
- Keep `recon-site`, `route-crawl`, `interaction-probe`, `network-capture`,
  `asset-harvest`, `mirror-site`, `sourcemap-hunt`, `dna-scaffold`,
  `compare-recon`, `visual-diff`, and `audit-clone` as single-purpose commands.
- Extend or add deterministic generation for the enterprise artifact contract
  rather than asking the model to repeatedly invent JSON shapes.
- Do not auto-install global dependencies or modify user-wide configuration.
  Print an exact local installation command when a required dependency is absent.

### Codex and Claude Compatibility

- Add `agents/openai.yaml` with Codex-facing display name, description, and
  default prompt generated from the final skill.
- Install the repository at `~/.codex/skills/web-clone` for Codex or
  `~/.claude/skills/web-clone` for Claude Code.
- Keep all runtime commands platform-neutral. Refer to available browser-control
  tools by capability, then fall back to local Playwright.
- Treat subagents and worktrees as optional acceleration. Define page ownership
  and merge gates when they are available; use the same page sequence locally
  when they are not.
- Avoid Claude-only Workflow APIs, slash commands, preview APIs, and credential
  stores in the core path.

## Enterprise Artifact Contract

Store auditable reconstruction artifacts under `<project>/docs/web-clone/`:

```text
docs/web-clone/
  project.json
  authorization.md
  site-inventory.json
  route-map.json
  template-map.json
  design-tokens.json
  brand-profile.json
  content-inventory.json
  content-replacement-map.json
  interaction-matrix.json
  recreation-brief.md
  acceptance-report.md
  replacement-guide.md
  screenshots/
```

Required meanings:

- `project.json`: mode, target URLs, output stack, scope, timestamps, and tool
  versions.
- `route-map.json`: discovered routes, status, canonical route, page type,
  template family, locale, and in-scope decision.
- `template-map.json`: shared shell and reusable page families such as product
  detail, case study, article, job, legal, and contact.
- `design-tokens.json`: observed typography, color, spacing, radius, shadow,
  breakpoints, motion, and media rules with evidence.
- `brand-profile.json`: replacement brand identity and licensed asset sources.
- `content-inventory.json`: source copy, media, metadata, forms, legal text, and
  ownership/reuse classification by route.
- `content-replacement-map.json`: source-to-destination mapping with statuses
  `reuse`, `rewrite`, `replace`, `omit`, or `pending-user-input`.
- `interaction-matrix.json`: trigger, state, viewport, expected result, and
  implementation status for navigation, menus, tabs, accordions, forms,
  carousels, scroll effects, and media.
- `acceptance-report.md`: measured results, known gaps, skipped checks, and
  licensing or external-service constraints.

Artifacts not relevant to the chosen mode may be present with an explicit
`not-applicable` status; they must not be silently omitted.

## Enterprise Workflow

### 1. Authority and Scope

Record the operating mode, target ownership/authorization, route scope, locales,
desired stack, backend expectations, and whether content/assets should be
preserved or replaced. Stop before acquisition when authorization or reuse rights
are unclear.

### 2. Preflight and Baseline

Inspect the destination project and preserve its conventions. Verify the existing
build before editing. Detect browser-control capability and local Playwright.
Create the artifact directories and record tool versions.

### 3. Reconnaissance

Capture at 1440 x 900, 768 x 1024, and 390 x 844 by default. Crawl same-site
routes within a configurable page/depth limit. Detect routes hidden behind
navigation, page-template families, locales, canonical URLs, metadata, structured
data, forms, downloads, embeds, fonts, images, video, CSS backgrounds, Canvas,
and WebGL.

Perform scroll, hover, click, focus, menu, accordion, carousel, and safe form
interaction probes. Record cold-load motion separately from warm steady state.

### 4. Classification and Strategy

Classify complexity before promising fidelity:

- L1-L2: static or conventional content site; use mirror only for authorized
  migration, otherwise clean rebuild.
- L3-L4: component-driven SPA, CMS-shaped multi-page site, or motion-heavy
  marketing site; rebuild with route and template specifications.
- L5-L6: Canvas, WebGL, Three.js, complex video timelines, physics, or proprietary
  runtime assets; load advanced references and record exact/approximate decisions
  per subsystem.

### 5. Specification

Model the site at three levels: shared shell, page-template family, and route
instance. Extract exact computed values and content for visible states. Define
responsive behavior and interaction triggers before implementation. In branded
recreation mode, complete the brand profile and replacement map before building.

### 6. Build

Build shared foundations first: fonts, tokens, layout containers, header,
navigation, footer, icons, metadata helpers, content types, and asset paths.
Build one complete representative route per template family, verify it, then
instantiate remaining routes from structured content. Preserve project conventions
and do not introduce a new framework without a demonstrated need.

### 7. Acceptance

Run acceptance per in-scope route and required interaction state:

- Compare original and reconstruction at identical viewport, scroll position,
  interaction state, media time, font readiness, and device scale.
- Report pixel-difference ratio and SSIM for stable captures. Establish tolerance
  from repeated captures of the original; do not use one universal magic number.
- Mask or separately report dynamic timestamps, ads, third-party embeds, and
  nondeterministic media.
- Exercise navigation, menus, links, forms, tabs, accordions, carousels, scroll
  choreography, keyboard access, and reduced-motion behavior where present.
- Verify no unexpected requests to the original host, no failed assets, no
  console errors, and no credentials or analytics identifiers in emitted files.
- Run the project's lint, typecheck, tests, and production build when available.
- Check headings, landmarks, focus visibility, alt text, form labels, contrast,
  and mobile text/layout overflow.

### 8. Handoff

Produce the acceptance report and replacement guide. State what is exact,
approximate, mocked, out of scope, or blocked by rights/external services. Include
local run, test, build, and deployment instructions without machine-specific
paths.

## Error Handling

- A failed route or asset capture must be recorded with URL, status, reason, and
  retry result; it must not disappear from the inventory.
- Browser unavailability is a hard stop for fidelity claims. Preflight may still
  produce setup guidance.
- Authentication or access-control requirements are a hard stop unless the user
  owns the target, explicitly authorizes access, and provides the session through
  the host's supported secure mechanism.
- Visual comparison with mismatched dimensions must fail that comparison instead
  of resizing one image and presenting the result as accurate.
- Unsupported advanced effects must fall back only after the report records the
  observed behavior, evidence, chosen approximation, and visible gap.

## Testing Strategy

### Script Tests

Use Node's built-in test runner for path resolution, argument validation, artifact
schemas, URL/path rewriting, route classification, report aggregation, and visual
metric edge cases. Test new behavior before implementing it.

### Local Fixture Integration Test

Create a deterministic local corporate fixture with shared navigation, two page
templates, responsive states, a menu, an accordion, a form, local assets, and one
scroll-triggered effect. Run preflight, recon, route crawl, interaction probe, and
report generation against it. The test must avoid external network dependencies.

### Skill Validation

Run the Codex skill validator and verify `agents/openai.yaml` matches the final
`SKILL.md`. Forward-test at least these prompts:

1. Migrate an authorized five-page static company site without changing branding.
2. Recreate a public SaaS reference using a supplied replacement brand and copy.
3. Rebuild a motion-heavy corporate homepage while marking one WebGL effect as an
   approved approximation.

Evaluate whether the agent selects the correct mode, produces the required
artifacts, avoids machine-specific paths, and does not claim unmeasured fidelity.

## Delivery Sequence

1. Add tests that expose hardcoded paths, missing portability, and missing skill
   metadata.
2. Introduce portable path/preflight infrastructure and make existing scripts use
   it.
3. Rewrite the core `SKILL.md` around the enterprise workflow and progressive
   references.
4. Add enterprise, content-migration, and acceptance references plus deterministic
   artifact scaffolding.
5. Add `agents/openai.yaml` and update repository-facing installation guidance.
6. Add the local fixture integration test and run representative existing scripts.
7. Remove personal-only assets and references while preserving MIT attribution.
8. Run full validation and publish measured limitations in the final handoff.

## Acceptance Criteria

- The skill triggers for Chinese and English enterprise website reconstruction
  requests in Codex.
- The same skill body remains usable in Claude Code.
- No tracked file contains a required absolute user-home path.
- The ordinary L1-L4 corporate path does not load WebGL guidance unless needed.
- Both operating modes produce the complete enterprise artifact contract.
- Existing probes remain runnable with explicit project/output paths.
- New deterministic scripts have failing-first automated tests and all tests pass.
- A local multi-page fixture completes recon, route crawl, interaction capture,
  comparison/report generation, and audit without external dependencies.
- Final validation reports actual commands, measured outcomes, skipped checks, and
  residual risks rather than an unsupported "pixel-perfect" claim.
