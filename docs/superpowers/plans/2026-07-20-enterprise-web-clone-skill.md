# Enterprise Web Clone Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the forked source-first web-clone methodology into a portable, Codex-first enterprise website reconstruction skill with deterministic artifacts and evidence-backed QA.

**Architecture:** Keep `SKILL.md` as a concise platform-neutral orchestrator, move enterprise/content/acceptance detail into directly linked references, and make every repeatable operation a focused Node CLI. Shared libraries own path resolution, artifact schemas, enterprise route classification, and visual metrics so the CLIs and tests use the same behavior.

**Tech Stack:** Node.js 20+, ES modules, Node test runner, Playwright, PNGJS, pixelmatch, ssim.js, Markdown/YAML skill metadata.

## Global Constraints

- Codex is the primary runtime; Claude Code must remain compatible with the same `SKILL.md` and scripts.
- No required path may contain `/Users/jane`, `~/.codex`, or `~/.claude`.
- Browser automation is mandatory before making fidelity claims.
- Support `faithful-migration` and `branded-recreation` as explicit operating modes.
- Store auditable outputs under `<project>/docs/web-clone/`.
- Keep `SKILL.md` below 500 lines and use only `name` and `description` in its YAML frontmatter.
- Keep L5-L6/WebGL guidance available through progressive references, not in the ordinary L1-L4 context path.
- Multi-agent execution is optional; one agent must be able to complete the workflow.
- New code follows failing-test-first TDD and every completion claim requires fresh command output.

## File Map

- `package.json`: local dependencies and unit/integration commands.
- `scripts/lib/runtime.mjs`: skill-root, project-relative path, Node, CLI-main, and module-loading helpers.
- `scripts/lib/artifacts.mjs`: enterprise artifact names, schemas, and scaffold writer.
- `scripts/lib/enterprise.mjs`: route classification, template grouping, and inventory transforms.
- `scripts/lib/visual-metrics.mjs`: deterministic PNG dimension, pixel, RMSE, and SSIM calculations.
- `scripts/preflight.mjs`: human/JSON environment report without global mutations.
- `scripts/init-clone.mjs`: project-local enterprise artifact initialization.
- `scripts/enterprise-inventory.mjs`: convert recon/route evidence into the enterprise artifact contract.
- `scripts/route-crawl.mjs`: capture enterprise metadata, forms, media, page type, and template family.
- `scripts/visual-diff.mjs`: thin CLI around pure visual metrics; fail on dimension mismatch.
- `scripts/compare-recon.mjs`: produce the evidence-backed acceptance report.
- `SKILL.md`: portable enterprise orchestration and routing.
- `references/enterprise-sites.md`: corporate route/template and shared-shell playbook.
- `references/content-migration.md`: brand, copy, assets, reuse rights, and replacement workflow.
- `references/acceptance.md`: deterministic capture and acceptance contract.
- `agents/openai.yaml`: Codex-facing metadata.
- `evals/evals.json`: forward-test prompts and observable expectations.
- `tests/unit/*.test.mjs`: pure script and skill-contract tests.
- `tests/integration/enterprise-workflow.test.mjs`: local fixture workflow.
- `tests/fixtures/corporate-site/*`: deterministic multi-page enterprise target.
- `README.md`: repository-facing install/use documentation and upstream attribution.
- `follow-wechat-qrcode.jpg`: remove personal-only upstream asset.

---

### Task 1: Portable Runtime and Preflight

**Files:**
- Create: `package.json`
- Create: `scripts/lib/runtime.mjs`
- Create: `scripts/preflight.mjs`
- Create: `tests/unit/runtime.test.mjs`
- Create: `tests/unit/preflight.test.mjs`
- Modify: `scripts/lib/playwright-loader.mjs`
- Generate: `package-lock.json`

**Interfaces:**
- Produces: `skillRoot`, `minimumNodeMajor`, `resolveProjectPath(input, cwd)`, `isMain(metaUrl)`, and `runPreflight(options)`.
- Produces: `loadPlaywright({ projectDir })` that resolves `WEB_CLONE_PLAYWRIGHT_PATH`, project-local Playwright, then skill-local Playwright.
- Consumes: no prior task interfaces.

- [ ] **Step 1: Add the package and failing runtime tests**

```json
{
  "name": "@ai-innovation-labb/web-clone-skill",
  "private": true,
  "type": "module",
  "engines": { "node": ">=20" },
  "scripts": {
    "test": "node --test tests/unit/*.test.mjs",
    "test:integration": "node --test tests/integration/*.test.mjs"
  },
  "dependencies": {
    "pixelmatch": "^7.1.0",
    "playwright": "^1.54.0",
    "pngjs": "^7.0.0",
    "ssim.js": "^3.5.0"
  }
}
```

```javascript
// tests/unit/runtime.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { skillRoot, resolveProjectPath } from "../../scripts/lib/runtime.mjs";

test("skillRoot resolves to the repository root", () => {
  assert.equal(path.basename(skillRoot), "web-clone");
});

test("resolveProjectPath resolves relative values against the supplied project", () => {
  assert.equal(resolveProjectPath("docs/web-clone", "/tmp/acme"), "/tmp/acme/docs/web-clone");
});
```

- [ ] **Step 2: Run the runtime test and verify RED**

Run: `npm install && node --test tests/unit/runtime.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `scripts/lib/runtime.mjs`.

- [ ] **Step 3: Implement the minimal runtime module**

```javascript
// scripts/lib/runtime.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const minimumNodeMajor = 20;
export const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function resolveProjectPath(input, cwd = process.cwd()) {
  return path.resolve(cwd, input || ".");
}

export function isMain(metaUrl) {
  return process.argv[1] ? metaUrl === pathToFileURL(path.resolve(process.argv[1])).href : false;
}

export function writableDirectory(dir) {
  fs.accessSync(dir, fs.constants.W_OK);
  return true;
}
```

- [ ] **Step 4: Add a failing preflight test**

```javascript
// tests/unit/preflight.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { runPreflight } from "../../scripts/preflight.mjs";

test("preflight reports required and optional capabilities without installing them", async () => {
  const result = await runPreflight({
    projectDir: process.cwd(),
    nodeVersion: "20.11.0",
    resolvePlaywright: () => ({ available: false, source: "" }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.checks.node.ok, true);
  assert.equal(result.checks.playwright.ok, false);
  assert.match(result.actions[0], /npm install/);
});
```

- [ ] **Step 5: Run the preflight test and verify RED**

Run: `node --test tests/unit/preflight.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `scripts/preflight.mjs`.

- [ ] **Step 6: Implement preflight and portable Playwright lookup**

Implement `runPreflight({ projectDir, nodeVersion, resolvePlaywright })` as a pure function returning:

```javascript
{
  ok: false,
  projectDir: "/absolute/project",
  skillRoot: "/absolute/skill",
  checks: {
    node: { ok: true, version: "20.11.0", minimumMajor: 20 },
    project: { ok: true, writable: true },
    playwright: { ok: false, source: "" }
  },
  actions: ["Run `npm install` in the web-clone skill directory, then `npx playwright install chromium`."]
}
```

Make `scripts/preflight.mjs --project <dir> [--json]` print this structure and exit 1 when a required check fails. Refactor `scripts/lib/playwright-loader.mjs` to use only the environment override, project-local resolution, and skill-local resolution.

- [ ] **Step 7: Run unit tests and verify GREEN**

Run: `npm test`

Expected: all runtime and preflight tests PASS.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json scripts/lib/runtime.mjs scripts/lib/playwright-loader.mjs scripts/preflight.mjs tests/unit/runtime.test.mjs tests/unit/preflight.test.mjs
git commit -m "feat: add portable runtime preflight"
```

---

### Task 2: Enterprise Artifact Scaffold

**Files:**
- Create: `scripts/lib/artifacts.mjs`
- Create: `tests/unit/artifacts.test.mjs`
- Modify: `scripts/init-clone.mjs`

**Interfaces:**
- Consumes: `resolveProjectPath` from Task 1.
- Produces: `MODES`, `artifactRoot(projectDir)`, `createArtifactSet({ projectDir, mode, urls, stack, force })`, and `artifactPaths(projectDir)`.
- Produces files under `<project>/docs/web-clone/` without creating a separate project in the user's home directory.

- [ ] **Step 1: Write the failing artifact test**

```javascript
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createArtifactSet } from "../../scripts/lib/artifacts.mjs";

test("createArtifactSet writes the complete enterprise contract", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-artifacts-"));
  const result = createArtifactSet({
    projectDir,
    mode: "branded-recreation",
    urls: ["https://example.com"],
    stack: "existing",
  });
  assert.equal(result.project.mode, "branded-recreation");
  for (const name of [
    "project.json", "authorization.md", "site-inventory.json", "route-map.json",
    "template-map.json", "design-tokens.json", "brand-profile.json",
    "content-inventory.json", "content-replacement-map.json",
    "interaction-matrix.json", "recreation-brief.md", "acceptance-report.md",
    "replacement-guide.md"
  ]) assert.equal(fs.existsSync(path.join(result.root, name)), true, name);
});
```

- [ ] **Step 2: Run the artifact test and verify RED**

Run: `node --test tests/unit/artifacts.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `scripts/lib/artifacts.mjs`.

- [ ] **Step 3: Implement artifact schemas and non-destructive writes**

Implement two allowed modes and initialize JSON artifacts with `schemaVersion: 1`, explicit empty arrays/objects, and status values. `brand-profile.json` is `not-applicable` in faithful migration until the user requests rebranding; faithful migration keeps `content-replacement-map.json` with `status: "not-applicable"`. Refuse to overwrite a non-empty contract unless `force === true`.

- [ ] **Step 4: Replace the personal-home initializer**

Change the CLI to:

```text
node scripts/init-clone.mjs --project <dir> --url <url> \
  --mode faithful-migration|branded-recreation [--stack existing] [--force]
```

The CLI must validate the URL and mode, call `createArtifactSet`, print only the artifact root on success, and contain no `os.homedir()` or `~/projects/website-clones` behavior.

- [ ] **Step 5: Run tests and manual CLI smoke**

Run:

```bash
npm test
tmpdir="$(mktemp -d)"
node scripts/init-clone.mjs --project "$tmpdir" --url https://example.com --mode branded-recreation
test -f "$tmpdir/docs/web-clone/project.json"
```

Expected: tests PASS and the final `test` exits 0.

- [ ] **Step 6: Commit**

```bash
git add scripts/lib/artifacts.mjs scripts/init-clone.mjs tests/unit/artifacts.test.mjs
git commit -m "feat: scaffold enterprise clone artifacts"
```

---

### Task 3: Enterprise Route and Content Inventory

**Files:**
- Create: `scripts/lib/enterprise.mjs`
- Create: `scripts/enterprise-inventory.mjs`
- Create: `tests/unit/enterprise.test.mjs`
- Modify: `scripts/route-crawl.mjs`
- Modify: `scripts/recon-site.mjs`

**Interfaces:**
- Consumes: artifact paths from Task 2 and browser loading from Task 1.
- Produces: `classifyPageType(route)`, `templateFamily(pageType)`, `buildTemplateMap(routes)`, and `buildContentInventory(routes)`.
- Extends each route with `canonical`, `locale`, `pageType`, `templateFamily`, `inScope`, `robots`, `openGraph`, `structuredDataTypes`, `forms`, `images`, and `downloads`.

- [ ] **Step 1: Write failing classification tests**

```javascript
import test from "node:test";
import assert from "node:assert/strict";
import { classifyPageType, templateFamily, buildTemplateMap } from "../../scripts/lib/enterprise.mjs";

test("classifies common corporate routes", () => {
  assert.equal(classifyPageType({ pathname: "/", title: "Acme" }), "home");
  assert.equal(classifyPageType({ pathname: "/products/widget", title: "Widget" }), "product-detail");
  assert.equal(classifyPageType({ pathname: "/news/launch", title: "Launch" }), "article-detail");
  assert.equal(classifyPageType({ pathname: "/careers", title: "Careers" }), "careers");
  assert.equal(classifyPageType({ pathname: "/contact", title: "Contact" }), "contact");
});

test("groups detail routes into reusable template families", () => {
  assert.equal(templateFamily("product-detail"), "product-detail");
  const map = buildTemplateMap([
    { url: "https://x.test/products/a", pageType: "product-detail", templateFamily: "product-detail" },
    { url: "https://x.test/products/b", pageType: "product-detail", templateFamily: "product-detail" }
  ]);
  assert.equal(map.templates[0].routes.length, 2);
});
```

- [ ] **Step 2: Run the enterprise test and verify RED**

Run: `node --test tests/unit/enterprise.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `scripts/lib/enterprise.mjs`.

- [ ] **Step 3: Implement deterministic classification and grouping**

Use path segments first, then title/H1 keywords, with an `unknown` fallback. Keep the matcher data in one exported constant so Chinese and English terms are auditable. Map detail/listing routes separately and never infer a backend entity beyond observable content.

- [ ] **Step 4: Extend browser collection**

Update `route-crawl.mjs` and `recon-site.mjs` to collect:

```javascript
{
  canonical: document.querySelector("link[rel='canonical']")?.href || "",
  robots: document.querySelector("meta[name='robots']")?.content || "",
  openGraph: Object.fromEntries([...document.querySelectorAll("meta[property^='og:']")]
    .map((node) => [node.getAttribute("property"), node.content])),
  structuredDataTypes: [...document.querySelectorAll("script[type='application/ld+json']")]
    .flatMap((node) => { try { const value = JSON.parse(node.textContent); return [value["@type"]].flat().filter(Boolean); } catch { return []; } }),
  forms: [...document.forms].map((form) => ({
    action: form.action, method: form.method,
    fields: [...form.elements].map((field) => ({ name: field.name, type: field.type, required: field.required }))
  })),
  images: [...document.images].map((image) => ({ src: image.currentSrc || image.src, alt: image.alt })),
  downloads: [...document.querySelectorAll("a[download],a[href$='.pdf'],a[href$='.doc'],a[href$='.docx']")].map((a) => a.href)
}
```

- [ ] **Step 5: Implement the inventory CLI**

`enterprise-inventory.mjs --project <dir> --routes <route-map.json> [--recon <recon.json>]` must update `site-inventory.json`, `route-map.json`, `template-map.json`, and `content-inventory.json` atomically through temporary files plus rename. It must preserve a failed/skipped route record instead of dropping it.

- [ ] **Step 6: Run tests**

Run: `npm test`

Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add scripts/lib/enterprise.mjs scripts/enterprise-inventory.mjs scripts/route-crawl.mjs scripts/recon-site.mjs tests/unit/enterprise.test.mjs
git commit -m "feat: capture enterprise route inventory"
```

---

### Task 4: Deterministic Visual Metrics and Acceptance Report

**Files:**
- Create: `scripts/lib/visual-metrics.mjs`
- Create: `tests/unit/visual-metrics.test.mjs`
- Create: `tests/unit/acceptance-report.test.mjs`
- Modify: `scripts/visual-diff.mjs`
- Modify: `scripts/compare-recon.mjs`

**Interfaces:**
- Consumes: PNG screenshots and optional recon, route, and interaction evidence.
- Produces: `comparePngFiles({ original, clone, threshold, diffOut })` returning exact dimensions, changed pixels, diff ratio, mean absolute difference, RMSE, SSIM, and output paths.
- Produces: an acceptance report that marks each evidence area `pass`, `fail`, `manual-review`, `not-applicable`, or `not-run`.

- [ ] **Step 1: Write failing image tests**

Create PNG fixtures in the test with `PNG.sync.write` and assert:

```javascript
test("identical PNGs report zero diff and SSIM 1", async () => {
  const result = await comparePngFiles({ original: left, clone: right, threshold: 0.08 });
  assert.equal(result.diffPixelRatio, 0);
  assert.ok(result.ssim >= 0.999);
});

test("dimension mismatch is rejected", async () => {
  await assert.rejects(
    comparePngFiles({ original: left16, clone: right8, threshold: 0.08 }),
    /dimensions must match/i
  );
});
```

- [ ] **Step 2: Run visual tests and verify RED**

Run: `node --test tests/unit/visual-metrics.test.mjs`

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `scripts/lib/visual-metrics.mjs`.

- [ ] **Step 3: Implement pure PNG comparison**

Decode with PNGJS, reject width/height mismatch before comparison, calculate changed pixels with pixelmatch, calculate SSIM with ssim.js, and write a diff PNG only when requested. Do not resize or pad either source image.

- [ ] **Step 4: Replace the browser-canvas visual CLI**

Keep the current CLI flags and JSON field names where compatible, add `ssim`, and remove Playwright from `visual-diff.mjs`. Export its argument parser for tests and guard CLI execution with `isMain(import.meta.url)`.

- [ ] **Step 5: Write a failing acceptance-report test**

Assert the generated Markdown includes mode, per-viewport pixel/SSIM metrics, route coverage, interaction evidence, skipped checks, and the phrase `Measured evidence` while never asserting `pixel-perfect` without a passing gate.

- [ ] **Step 6: Update `compare-recon.mjs`**

Add `--project <dir>` and `--mode <mode>` inputs, read all provided evidence, and write `<project>/docs/web-clone/acceptance-report.md` by default. Missing optional evidence must be `not-run`; a dimension mismatch or failed required route must be `fail`; subjective content/legal checks remain `manual-review`.

- [ ] **Step 7: Run tests and a CLI smoke**

Run: `npm test`

Expected: all tests PASS.

- [ ] **Step 8: Commit**

```bash
git add scripts/lib/visual-metrics.mjs scripts/visual-diff.mjs scripts/compare-recon.mjs tests/unit/visual-metrics.test.mjs tests/unit/acceptance-report.test.mjs
git commit -m "feat: add measured visual acceptance"
```

---

### Task 5: Enterprise Skill Workflow and Progressive References

**Files:**
- Create: `references/enterprise-sites.md`
- Create: `references/content-migration.md`
- Create: `references/acceptance.md`
- Create: `evals/evals.json`
- Create: `tests/unit/skill-contract.test.mjs`
- Modify: `SKILL.md`
- Modify: `references/assessment.md`
- Modify: `references/complex-playbooks.md`
- Modify: `references/deliverables.md`
- Modify: `references/design-dna.md`
- Modify: `references/effect-extraction.md`
- Modify: `references/marbles-case.md`
- Modify: `references/reverse-engineering.md`
- Modify: `references/static-mirror.md`

**Interfaces:**
- Consumes: every CLI and artifact contract from Tasks 1-4.
- Produces: one platform-neutral `web-clone` skill with direct links to every conditional reference.
- Produces: three forward-test scenarios describing observable outputs, not implementation wording.

- [ ] **Step 1: Write the failing skill-contract test**

```javascript
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const skill = fs.readFileSync(new URL("../../SKILL.md", import.meta.url), "utf8");

test("SKILL frontmatter is portable and discoverable", () => {
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---/)?.[1] || "";
  const keys = [...frontmatter.matchAll(/^([a-zA-Z0-9_-]+):/gm)].map((match) => match[1]);
  assert.deepEqual(keys, ["name", "description"]);
  assert.match(frontmatter, /企业官网|corporate website/i);
  assert.match(frontmatter, /复刻|rebuild|clone/i);
});

test("SKILL stays concise and references enterprise contracts", () => {
  assert.ok(skill.split("\n").length < 500);
  for (const file of ["enterprise-sites.md", "content-migration.md", "acceptance.md"])
    assert.match(skill, new RegExp(file.replace(".", "\\.")));
});

test("tracked skill guidance has no required personal path", () => {
  assert.doesNotMatch(skill, /\/Users\/jane|~\/projects\/website-clones/);
});
```

- [ ] **Step 2: Run the contract test and verify RED**

Run: `node --test tests/unit/skill-contract.test.mjs`

Expected: FAIL because the current frontmatter has extra metadata and the body contains personal paths.

- [ ] **Step 3: Rewrite `SKILL.md` around the approved eight-phase workflow**

Use only:

```yaml
---
name: web-clone
description: Use when Codex needs to migrate, reconstruct, clone, rebrand, or study a public-facing corporate website or enterprise marketing site from one or more URLs, including requests such as 企业官网复刻、官网迁移、仿站、品牌化重建、clone website, rebuild corporate site, or pixel-faithful recreation. Covers authorized faithful migration and clean branded recreation, multi-page route/template discovery, content replacement, browser evidence, responsive and interaction QA, and advanced video/Canvas/WebGL paths.
---
```

The body must route the agent through authority/mode, preflight, recon, classification, artifacts/specification, build, acceptance, and handoff. Commands must compute `SKILL_DIR` from the installed `SKILL.md` location or invoke scripts by paths relative to that file; examples may use `<skill-dir>` and `<project>` placeholders but no user home.

- [ ] **Step 4: Write the three direct references**

Each new reference must start with a table of contents because it exceeds 100 lines:

- `enterprise-sites.md`: route taxonomy, shared shell, representative-template-first build, localization, SEO/schema, forms/downloads, responsive and accessibility checks.
- `content-migration.md`: authority matrix, source asset classification, brand profile schema, content replacement statuses, content tone, CMS-shaped content, and residual external-service handling.
- `acceptance.md`: stable capture contract, cold/warm motion, dynamic-region masks, route and interaction matrices, pixel/SSIM interpretation, build/network/a11y gates, report statuses.

- [ ] **Step 5: Remove personal paths from retained references**

Replace executable examples with paths relative to `<skill-dir>` and `<project>`. Replace private local case-file claims with repository-contained evidence or clearly labeled historical examples. Preserve SOURCE/PARTIAL/GUESS and the static mirror decision path.

- [ ] **Step 6: Add forward-test evals**

`evals/evals.json` must contain the three prompts from the design and expected observations: selected mode, required artifacts, relevant conditional references, browser evidence before fidelity claims, and explicit exact/approximate status.

- [ ] **Step 7: Run contract and unit tests**

Run: `npm test`

Expected: all tests PASS.

- [ ] **Step 8: Commit**

```bash
git add SKILL.md references evals/evals.json tests/unit/skill-contract.test.mjs
git commit -m "feat: specialize skill for enterprise websites"
```

---

### Task 6: Codex Metadata and Repository Cleanup

**Files:**
- Create: `agents/openai.yaml`
- Modify: `README.md`
- Modify: `.gitignore`
- Delete: `follow-wechat-qrcode.jpg`
- Modify: `LICENSE` only if needed to retain original MIT attribution verbatim; do not replace it with a new license holder.

**Interfaces:**
- Consumes: final `SKILL.md` from Task 5.
- Produces: Codex UI metadata and platform-neutral installation documentation.

- [ ] **Step 1: Generate Codex metadata from the skill**

Run:

```bash
python3 /Users/mikey/.codex/skills/.system/skill-creator/scripts/generate_openai_yaml.py . \
  --interface 'display_name=Enterprise Web Clone' \
  --interface 'short_description=Rebuild corporate websites with measured fidelity' \
  --interface 'default_prompt=Use $web-clone to reconstruct this corporate website with browser evidence and an acceptance report.'
```

Expected `agents/openai.yaml`:

```yaml
interface:
  display_name: "Enterprise Web Clone"
  short_description: "Rebuild corporate websites with measured fidelity"
  default_prompt: "Use $web-clone to reconstruct this corporate website with browser evidence and an acceptance report."
```

- [ ] **Step 2: Rewrite repository-facing installation and usage guidance**

Document Codex first (`~/.codex/skills/web-clone`), then Claude Code (`~/.claude/skills/web-clone`), local `npm install` plus `npx playwright install chromium`, the two operating modes, artifact outputs, supported/unsupported scope, and upstream attribution. Remove personal social links, personal workspace directions, and unmeasured `1:1` marketing claims.

- [ ] **Step 3: Remove the personal QR asset and ignore generated evidence**

Delete `follow-wechat-qrcode.jpg`. Add only transient test/browser output to `.gitignore`; do not ignore `docs/web-clone/` globally because users may choose to retain audit artifacts.

- [ ] **Step 4: Validate metadata and docs**

Run:

```bash
python3 /Users/mikey/.codex/skills/.system/skill-creator/scripts/quick_validate.py .
! rg -n '/Users/jane|~/projects/website-clones' SKILL.md references scripts README.md agents
! rg -n 'wechat|微信二维码' SKILL.md references scripts README.md agents
npm test
```

Expected: validator exits 0, both negated `rg` checks exit 0, upstream MIT attribution remains in README/LICENSE, and tests PASS.

- [ ] **Step 5: Commit**

```bash
git add agents/openai.yaml README.md .gitignore LICENSE
git rm follow-wechat-qrcode.jpg
git commit -m "docs: add Codex metadata and portable setup"
```

---

### Task 7: Deterministic Corporate Fixture Integration

**Files:**
- Create: `tests/fixtures/corporate-site/index.html`
- Create: `tests/fixtures/corporate-site/about/index.html`
- Create: `tests/fixtures/corporate-site/products/index.html`
- Create: `tests/fixtures/corporate-site/products/widget/index.html`
- Create: `tests/fixtures/corporate-site/contact/index.html`
- Create: `tests/fixtures/corporate-site/assets/site.css`
- Create: `tests/fixtures/corporate-site/assets/site.js`
- Create: `tests/integration/enterprise-workflow.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Consumes: preflight, initializer, recon, route crawl, interaction probe, enterprise inventory, visual diff, compare report, and audit CLIs.
- Produces: one external-network-free integration proof with at least five routes, two page-template families, a mobile menu, accordion, form, local media, metadata, JSON-LD, and scroll-driven state.

- [ ] **Step 1: Build the fixture and failing integration assertion**

The test must start a local `node:http` server on port 0, run the CLIs with `execFile`, and assert these observable outputs:

```javascript
assert.equal(routeMap.routes.length, 5);
assert.ok(routeMap.routes.some((route) => route.pageType === "product-detail"));
assert.ok(templateMap.templates.some((template) => template.id === "product-detail"));
assert.ok(interactions.actions.some((action) => action.type === "click" && action.changed));
assert.equal(visual.diffPixelRatio, 0);
assert.ok(visual.ssim >= 0.999);
assert.match(report, /Measured evidence/);
```

- [ ] **Step 2: Run integration and verify RED**

Run: `npm run test:integration`

Expected: FAIL before the fixture/workflow is complete, with the first missing artifact or incorrect route classification clearly identified.

- [ ] **Step 3: Complete fixture behavior and workflow wiring**

Use local CSS/JS/assets only. Ensure all navigation links are same-origin and each page has a canonical tag, description, Open Graph fields, and page-appropriate JSON-LD. The contact form must submit nowhere and visibly change state without a network request.

- [ ] **Step 4: Run full automated verification**

Run:

```bash
npm test
npm run test:integration
```

Expected: both commands PASS with no skipped tests.

- [ ] **Step 5: Commit**

```bash
git add tests/fixtures tests/integration package.json package-lock.json
git commit -m "test: add enterprise workflow fixture"
```

---

### Task 8: Skill Forward Tests and Final Verification

**Files:**
- Modify only files required by failures discovered in this task.

**Interfaces:**
- Consumes: the complete skill and all tests.
- Produces: validation evidence, clean repository state, and an implementation-ready branch.

- [ ] **Step 1: Run the complete fresh verification suite**

Run:

```bash
npm ci
npx playwright install chromium
npm test
npm run test:integration
python3 /Users/mikey/.codex/skills/.system/skill-creator/scripts/quick_validate.py .
git diff --check
rg -n '/Users/jane|~/projects/website-clones' --glob '!docs/superpowers/**' . || true
```

Expected: installs succeed; all tests and validation pass; diff check is empty; path scan has no required runtime references.

- [ ] **Step 2: Run three fresh-context skill evaluations**

Use the prompts in `evals/evals.json` without supplying the intended internal implementation. For each run, verify the agent selects the correct mode, requires browser evidence before a fidelity claim, writes the enterprise artifact contract, loads only relevant advanced references, and reports exact/approximate gaps. Record raw outputs under `/tmp/web-clone-evals/`, not in the repository.

- [ ] **Step 3: Fix only observed contract failures and rerun affected checks**

Every script bug gets a failing automated regression test before the fix. Every skill wording failure gets the same prompt rerun after the smallest wording change. Do not add speculative process text.

- [ ] **Step 4: Re-run complete verification after fixes**

Run the exact command set from Step 1 again and inspect the full output.

- [ ] **Step 5: Commit final validation fixes**

```bash
git add -A
git commit -m "test: validate enterprise web clone skill"
```

- [ ] **Step 6: Review branch diff and push**

Run:

```bash
git status --short --branch
git diff upstream/main...HEAD --stat
git log --oneline upstream/main..HEAD
git push -u origin codex/enterprise-web-clone
```

Expected: clean worktree, scoped diff, task-sized commits, and successful push to `AI-Innovation-Labb/web-clone`.
