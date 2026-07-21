# Enterprise Web Clone

`web-clone` is an evidence-led skill for reconstructing public-facing corporate and enterprise marketing websites. It records authorization, source evidence, route and template decisions, content treatment, browser captures, and acceptance results before making fidelity claims.

## Install

### Codex

Install this repository where Codex discovers skills:

```bash
git clone https://github.com/AI-Innovation-Labb/web-clone.git ~/.codex/skills/web-clone
cd ~/.codex/skills/web-clone
npm install
npx playwright install chromium
```

Then invoke it in Codex with a request such as:

```text
Use $web-clone to reconstruct https://example.com with browser evidence and an acceptance report.
```

### Claude Code

Claude Code uses the same skill files and local dependencies:

```bash
git clone https://github.com/AI-Innovation-Labb/web-clone.git ~/.claude/skills/web-clone
cd ~/.claude/skills/web-clone
npm install
npx playwright install chromium
```

Start Claude Code with the skill available, then ask it to use `web-clone` for the target site. The operational instructions live in [SKILL.md](SKILL.md).

## Operating Modes

Choose and record one mode before collecting assets or writing implementation:

- `faithful-migration`: Use only when the user owns the target or has explicit authorization. Preserve approved routes, content, assets, metadata, and observable behavior.
- `branded-recreation`: Use a public reference only for approved structure, rhythm, interaction patterns, and design principles. Replace the identity, content, and source assets.

Public access is not permission. Do not bypass access controls or copy private APIs, credentials, analytics identifiers, proprietary backend logic, personal data, or unlicensed assets. Browser evidence is required for any fidelity claim.

## Workflow And Outputs

The skill preflights the destination project, initializes an auditable contract, captures source and reconstruction evidence, maps routes and template families, and produces a measured handoff. Run the bundled scripts with explicit paths:

```bash
SKILL_DIR="<installed-web-clone-directory>"
PROJECT="<destination-project>"

node "$SKILL_DIR/scripts/preflight.mjs" --project "$PROJECT"
node "$SKILL_DIR/scripts/init-clone.mjs" \
  --project "$PROJECT" \
  --url "<target-url>" \
  --mode faithful-migration \
  --stack existing
```

Artifacts are written under `<destination-project>/docs/web-clone/`, including:

- authorization and mode records;
- site, route, template, token, content, and interaction inventories;
- original and reconstruction browser evidence;
- `acceptance-report.md` and `replacement-guide.md` for handoff.

The contract keeps failures, skipped checks, approximations, mocks, and unresolved rights visible. See [references/deliverables.md](references/deliverables.md) for the complete artifact layout and [references/acceptance.md](references/acceptance.md) for the acceptance method.

## Supported Scope

This skill supports authorized corporate, product, service, newsroom, careers, investor, and enterprise marketing websites. It includes multi-page route discovery, responsive and interaction evidence, metadata and schema checks, content replacement, and measured visual comparison. It also provides disciplined paths for motion-heavy, video, Canvas, and WebGL surfaces when evidence and rights permit.

It does not support bypassing authentication, robots restrictions, payment or anti-bot controls. It does not clone backend business systems, accounts, payments, private APIs, production forms, CMS administration, analytics, or unlicensed media. Those capabilities must be supplied, approved, mocked, or recorded as out of scope.

## Development

```bash
npm test                  # complete unit + integration verification
npm run test:unit         # focused unit suite
npm run test:integration  # deterministic browser workflow
```

The repository's own browser and test byproducts are ignored. Project audit artifacts under `docs/web-clone/` are intentionally not ignored so each destination project can retain the evidence it needs.

## Upstream Attribution And License

This repository builds on the original `claude-skill-web-clone` work by Jane (@xiaoerzhan / 小耳). The upstream project is available at <https://github.com/Jane-xiaoer/claude-skill-web-clone>.

The upstream MIT copyright and license notice are preserved verbatim in [LICENSE](LICENSE). Keep that notice with copies or substantial portions of this repository.
