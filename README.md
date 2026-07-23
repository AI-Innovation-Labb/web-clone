# Enterprise Web Clone | 企业官网复刻

`web-clone` is an evidence-led skill for reconstructing public-facing corporate and enterprise marketing websites. It records authorization, source evidence, route and template decisions, content treatment, browser captures, and acceptance results before making fidelity claims.

`web-clone` 是一个以证据为基础的企业官网复刻 Skill，面向公开的企业官网和营销网站。它会在做出还原度声明前，记录授权信息、来源证据、路由与模板决策、内容处理方式、浏览器截图以及验收结果。

## Install | 安装

### Codex | Codex 安装

Install this repository where Codex discovers skills:

将本仓库安装到 Codex 能够发现 Skill 的目录：

```bash
git clone https://github.com/AI-Innovation-Labb/web-clone.git ~/.codex/skills/web-clone
cd ~/.codex/skills/web-clone
npm install
npx playwright install chromium
```

Then invoke it in Codex with a request such as:

然后在 Codex 中使用类似下面的请求调用：

```text
Use $web-clone to reconstruct https://example.com with browser evidence and an acceptance report.
```

### Claude Code | Claude Code 安装

Claude Code uses the same skill files and local dependencies:

Claude Code 使用相同的 Skill 文件和本地依赖：

```bash
git clone https://github.com/AI-Innovation-Labb/web-clone.git ~/.claude/skills/web-clone
cd ~/.claude/skills/web-clone
npm install
npx playwright install chromium
```

Start Claude Code with the skill available, then ask it to use `web-clone` for the target site. The operational instructions live in [SKILL.md](SKILL.md).

确认 Skill 可用后启动 Claude Code，再让它使用 `web-clone` 处理目标网站。具体操作说明请见 [SKILL.md](SKILL.md)。

## Operating Modes | 工作模式

Choose and record one mode before collecting assets or writing implementation:

在采集资源或编写实现前，必须选择并记录一种模式：

- `faithful-migration`: Use only when the user owns the target or has explicit authorization. Preserve approved routes, content, assets, metadata, and observable behavior. 中文：忠实迁移模式，仅在用户拥有目标站点或获得明确授权时使用，保留已批准的路由、内容、资产、元数据和可观察行为。
- `branded-recreation`: Use a public reference only for approved structure, rhythm, interaction patterns, and design principles. Replace the identity, content, and source assets. 中文：品牌化重建模式，只借鉴公开参考站的结构、节奏、交互模式和设计原则，必须替换品牌身份、正文内容和来源资产。

Public access is not permission. Do not bypass access controls or copy private APIs, credentials, analytics identifiers, proprietary backend logic, personal data, or unlicensed assets. Browser evidence is required for any fidelity claim.

公开可访问不等于获得授权。不得绕过访问控制，也不得复制私有 API、凭据、分析标识符、专有后端逻辑、个人数据或未授权资源。任何还原度声明都必须有浏览器证据支持。

## Workflow And Outputs | 工作流与产物

The skill preflights the destination project, initializes an auditable contract, captures source and reconstruction evidence, maps routes and template families, and produces a measured handoff. Run the bundled scripts with explicit paths:

该 Skill 会预检目标项目、初始化可审计契约、采集原站与复刻站证据、映射路由和模板族，并生成可度量的交接资料。请使用明确路径运行内置脚本：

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

产物会写入 `<destination-project>/docs/web-clone/`，包括：

- authorization and mode records; 中文：授权与模式记录；
- site, route, template, token, content, and interaction inventories; 中文：站点、路由、模板、Token、内容和交互清单；
- original and reconstruction browser evidence; 中文：原站与复刻站的浏览器证据；
- `acceptance-report.md` and `replacement-guide.md` for handoff; 中文：用于交接的验收报告和替换指南。

The contract keeps failures, skipped checks, approximations, mocks, and unresolved rights visible. See [references/deliverables.md](references/deliverables.md) for the complete artifact layout and [references/acceptance.md](references/acceptance.md) for the acceptance method.

契约会保留失败项、跳过的检查、近似实现、Mock 以及未解决的版权状态，不会隐藏这些信息。完整产物结构请见 [references/deliverables.md](references/deliverables.md)，验收方法请见 [references/acceptance.md](references/acceptance.md)。

## Supported Scope | 支持范围

This skill supports authorized corporate, product, service, newsroom, careers, investor, and enterprise marketing websites. It includes multi-page route discovery, responsive and interaction evidence, metadata and schema checks, content replacement, and measured visual comparison. It also provides disciplined paths for motion-heavy, video, Canvas, and WebGL surfaces when evidence and rights permit.

本 Skill 支持已授权的企业官网、产品站、服务站、新闻中心、招聘页、投资者关系页面和企业营销网站。它包含多页面路由发现、响应式和交互证据、元数据与结构化数据检查、内容替换以及可度量的视觉比较；在证据和版权允许时，也支持动效、视频、Canvas 和 WebGL 页面。

It does not support bypassing authentication, robots restrictions, payment or anti-bot controls. It does not clone backend business systems, accounts, payments, private APIs, production forms, CMS administration, analytics, or unlicensed media. Those capabilities must be supplied, approved, mocked, or recorded as out of scope.

本 Skill 不支持绕过身份验证、robots 限制、支付限制或反爬控制；也不会复刻后端业务系统、账号、支付、私有 API、生产表单、CMS 管理后台、分析系统或未授权媒体。此类能力必须由用户提供、明确批准、使用 Mock，或记录为范围外事项。

## Development | 开发与验证

```bash
npm test                  # complete unit + integration verification
npm run test:unit         # focused unit suite
npm run test:integration  # deterministic browser workflow
```

The repository's own browser and test byproducts are ignored. Project audit artifacts under `docs/web-clone/` are intentionally not ignored so each destination project can retain the evidence it needs.

仓库自身的浏览器和测试临时产物会被忽略。`docs/web-clone/` 下的项目审计产物会被保留，确保每个目标项目都能留存所需证据。

## Upstream Attribution And License | 上游致谢与许可证

This repository builds on the original `claude-skill-web-clone` work by Jane (@xiaoerzhan / 小耳). The upstream project is available at <https://github.com/Jane-xiaoer/claude-skill-web-clone>.

The upstream MIT copyright and license notice are preserved verbatim in [LICENSE](LICENSE). Keep that notice with copies or substantial portions of this repository.

上游 MIT 版权和许可证声明已原样保存在 [LICENSE](LICENSE) 中。复制本仓库或其中重要部分时，请一并保留该声明。
