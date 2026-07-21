import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const skill = fs.readFileSync(new URL("../../SKILL.md", import.meta.url), "utf8");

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
  assert.doesNotMatch(skill, /\/Users\/jane|~\/projects\/website-clones/);
});
