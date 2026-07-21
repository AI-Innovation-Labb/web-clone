# Enterprise Deliverables

Store all auditable reconstruction artifacts under `<project>/docs/web-clone/`. Use project-relative paths in commands and handoff text.

## Required Contract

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

Keep every file. Use `not-applicable` with a reason for artifacts that do not apply to the selected mode.

## Artifact Responsibilities

- `project.json`: mode, source URLs, route/locale scope, destination stack, timestamps, and tool versions.
- `authorization.md`: ownership, authorization, reuse rights, prohibited material, and unresolved approvals.
- `site-inventory.json`: crawl/capture summary, including failed and skipped entries.
- `route-map.json`: URL, status, canonical, page type, template family, locale, scope, and capture status.
- `template-map.json`: shared shell, representative route, family routes, optional sections, and required states.
- `design-tokens.json`: measured typography, color, spacing, radius, shadow, breakpoint, media, and motion values with evidence.
- `brand-profile.json`: destination identity, voice, claims, licensed sources, and approvals; `not-applicable` until needed in faithful migration.
- `content-inventory.json`: route content, metadata, forms, legal text, media, downloads, and ownership class.
- `content-replacement-map.json`: `reuse`, `rewrite`, `replace`, `omit`, or `pending-user-input` per content item.
- `interaction-matrix.json`: route, trigger, state, viewport, expected result, evidence, status, and acceptance result.
- `recreation-brief.md`: approved strategy, boundaries, exact/approximate decisions, and build sequence.
- `acceptance-report.md`: measured results, gates, failures, skipped checks, and residual risks.
- `replacement-guide.md`: content/service ownership and maintenance instructions.

## Optional Evidence

Keep optional evidence under `docs/web-clone/` without replacing required artifacts:

```text
recon/
routes-original/
routes-clone/
interactions-original/
interactions-clone/
network/
sourcemaps/
baseline/
screenshots/
visual-diff.json
automated-evidence.md
design-dna.json
audit-report.md
teardown.md
```

Use `docs/web-clone/teardown.md` for complex source analysis. Every advanced finding must be labeled `SOURCE`, `PARTIAL`, or `GUESS`. Use `baseline/` for a minimal raw replay and frame evidence before projectizing a WebGL/Canvas effect. Keep `automated-evidence.md` as provisional tool output; never substitute it for the final `acceptance-report.md`.

## Acceptance Report Template

```markdown
# Website reconstruction acceptance

## Scope and verdict
- Target:
- Mode: faithful-migration / branded-recreation
- In-scope routes/locales:
- Verdict:
- Status counts: exact / approximate / mocked / out-of-scope / blocked

## Capture contract
- Browser/version:
- Viewports/device scale:
- Cold/warm state:
- Source variability and tolerances:
- Dynamic masks and coverage:

## Route results
| Route | Template | Viewports | Visual | Metadata | Overall | Evidence |
|---|---|---|---|---|---|---|

## Interaction results
| Route/component | Trigger/state | Expected | Result | Status | Evidence |
|---|---|---|---|---|---|

## Gates
| Gate | Command/check | Result | Evidence or gap |
|---|---|---|---|
| Build |  |  |  |
| Tests |  |  |  |
| Console/network |  |  |  |
| Responsive |  |  |  |
| Accessibility |  |  |  |

## Known gaps and skipped checks
- None recorded / list each gap

## Rights and external services
- None recorded / list each residual

## Reproduce
- Run:
- Test:
- Build:
```

Exact claims require matched browser captures and measured results. A skipped check is not a pass.

## Replacement Guide Template

```markdown
# Replacement guide

## Content ownership
| Route/field | Source | Destination | Status | Owner/input needed |
|---|---|---|---|---|

## Brand assets
| Asset | Project path | License/source | Replacement procedure |
|---|---|---|---|

## External services
| Service | Current behavior | Configuration owner | Offline/failure behavior |
|---|---|---|---|

## Common updates
- Navigation/footer:
- SEO/schema:
- Products/services:
- Articles/case studies:
- Forms/downloads:
- Locales:

## Verification after replacement
- Commands:
- Routes/states to recapture:
- Expected network behavior:
```

## Handoff Checklist

- Include portable run, test, build, and deployment commands.
- Link each exact claim to source and clone evidence.
- Keep failed routes, skipped checks, pending content, and blocked services visible.
- State who owns form, search, CMS, analytics, map, video, ATS, and other integration configuration.
- Record source licenses and destination asset rights.
- Remove source credentials, analytics identifiers, production API calls, and unapproved brand content.
- Preserve original evidence separately from implementation output.
- Stop local servers started for verification.
