import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const skill = fs.readFileSync(new URL("../../SKILL.md", import.meta.url), "utf8");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const referenceGuidance = fs
  .readdirSync(path.join(root, "references"))
  .filter((name) => name.endsWith(".md"))
  .sort()
  .map((name) => ({
    name,
    text: fs.readFileSync(path.join(root, "references", name), "utf8"),
  }));
const trackedGuidance = [
  { name: "SKILL.md", text: skill },
  ...referenceGuidance,
];

test("SKILL frontmatter is portable and discoverable", () => {
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---/)?.[1] || "";
  const keys = [...frontmatter.matchAll(/^([a-zA-Z0-9_-]+):/gm)].map(
    (match) => match[1],
  );
  assert.deepEqual(keys, ["name", "description"]);
  assert.match(frontmatter, /企业官网|corporate website/i);
  assert.match(frontmatter, /复刻|rebuild|clone/i);
});

test("SKILL stays concise and references enterprise contracts", () => {
  assert.ok(skill.split("\n").length < 500);
  for (const file of [
    "enterprise-sites.md",
    "content-migration.md",
    "acceptance.md",
  ]) {
    assert.match(skill, new RegExp(file.replace(".", "\\.")));
  }
});

test("tracked skill guidance has no required personal path", () => {
  for (const { name, text } of trackedGuidance) {
    assert.doesNotMatch(text, /\/Users\/[A-Za-z0-9._-]+(?:\/|\b)/, name);
    assert.doesNotMatch(
      text,
      /[A-Za-z]:[\\/]Users[\\/][^\\/\s`]+/,
      name,
    );
    assert.doesNotMatch(
      text,
      /(?:\$HOME|\$\{HOME\})\/(?:Desktop|Documents|projects|workspace|work)(?:\/|\b)/,
      name,
    );

    for (const match of text.matchAll(/~\/[^\s`"')]+/g)) {
      assert.match(
        match[0],
        /^~\/\.(?:agents|claude|codex)\/skills(?:\/|$)/,
        `${name}: only generic skill installation paths may use ~/`,
      );
    }
  }
});

test("acceptance distinguishes structural recon from exact viewport evidence", () => {
  const acceptance = referenceGuidance.find(
    ({ name }) => name === "acceptance.md",
  )?.text;
  assert.match(skill, /recon-site[^\n]*full-page|full-page[^\n]*recon-site/i);
  assert.match(skill, /structural evidence only/i);
  assert.match(acceptance, /structural evidence only/i);
  assert.match(acceptance, /1440x900[\s\S]*768x1024[\s\S]*390x844/);
  assert.match(acceptance, /host browser-control tool|separate Playwright viewport capture/i);
  assert.match(acceptance, /fixed\/sticky/i);
  assert.match(acceptance, /captureType[^\n]*exact-viewport/i);
  assert.match(acceptance, /source-repeat/i);
  assert.match(acceptance, /capture-state identit/i);
});

test("automated comparison writes provisional evidence, not final acceptance", () => {
  const acceptance = referenceGuidance.find(
    ({ name }) => name === "acceptance.md",
  )?.text;
  assert.match(skill, /--out "\$DOCS\/automated-evidence\.md"/);
  assert.match(skill, /never overwrite[^\n]*acceptance-report\.md/i);
  assert.match(acceptance, /automated-evidence\.md/);
  assert.match(acceptance, /fixed-gate statuses[^\n]*provisional/i);
  assert.match(
    acceptance,
    /raw metrics[\s\S]*source-derived tolerances[\s\S]*build[\s\S]*network[\s\S]*accessibility[\s\S]*content rights/i,
  );
});

test("advanced references keep rights and delegation optional", () => {
  const staticMirror = referenceGuidance.find(
    ({ name }) => name === "static-mirror.md",
  )?.text;
  const effectExtraction = referenceGuidance.find(
    ({ name }) => name === "effect-extraction.md",
  )?.text;
  assert.match(staticMirror, /self-hosting rights/i);
  assert.match(staticMirror, /approved hosted kit/i);
  assert.match(staticMirror, /licensed replacement/i);
  assert.match(effectExtraction, /optional acceleration/i);
  assert.match(effectExtraction, /local workflow[^\n]*normative/i);
  assert.doesNotMatch(effectExtraction, /直接把[^\n]*委托/);
});

test("static mirror is marketed only as an authorized asset mirror pending measured acceptance", () => {
  const referenceText = fs.readdirSync(path.join(root, "references"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => fs.readFileSync(path.join(root, "references", name), "utf8"))
    .join("\n");
  const scriptText = fs.readdirSync(path.join(root, "scripts"))
    .filter((name) => name.endsWith(".mjs"))
    .map((name) => fs.readFileSync(path.join(root, "scripts", name), "utf8"))
    .join("\n");
  const combined = `${referenceText}\n${scriptText}`;

  assert.match(combined, /authorized static asset mirror|授权的静态资产镜像/i);
  assert.match(combined, /measured browser acceptance|浏览器验收/i);
  assert.doesNotMatch(combined, /\b1:1\b|逐字节|真代码|exact runtime|runtime equivalence|byte[- ]for[- ]byte/i);
});

test("default npm test command includes unit and integration coverage", () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert.match(packageJson.scripts.test, /test:unit/);
  assert.match(packageJson.scripts.test, /test:integration/);
  assert.ok(packageJson.scripts["test:unit"]);
});

test("complex teardown artifact uses one lowercase path", () => {
  const combined = trackedGuidance.map(({ text }) => text).join("\n");
  assert.doesNotMatch(combined, /TEARDOWN\.md/);
  assert.match(combined, /docs\/web-clone\/teardown\.md/);
});

test("retained guidance uses enterprise handoff and acceptance artifacts", () => {
  const combined = trackedGuidance.map(({ text }) => text).join("\n");
  assert.doesNotMatch(combined, /\bNOTES(?:\.md)?\b/);
  assert.doesNotMatch(combined, /SKILL\.md\s+Step\s+5/i);
});
