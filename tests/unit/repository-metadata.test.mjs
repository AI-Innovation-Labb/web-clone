import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("Codex metadata exposes the enterprise web clone skill", () => {
  assert.equal(
    read("agents/openai.yaml"),
    [
      "interface:",
      '  display_name: "Enterprise Web Clone"',
      '  short_description: "Rebuild corporate websites with measured fidelity"',
      '  default_prompt: "Use $web-clone to reconstruct this corporate website with browser evidence and an acceptance report."',
      "",
    ].join("\n"),
  );
});

test("repository guidance is portable and keeps upstream attribution", () => {
  const readme = read("README.md");

  assert.match(readme, /~\/\.codex\/skills\/web-clone/);
  assert.match(readme, /~\/\.claude\/skills\/web-clone/);
  assert.match(readme, /npm install/);
  assert.match(readme, /npx playwright install chromium/);
  assert.match(readme, /two operating modes|operating modes/i);
  assert.match(readme, /docs\/web-clone\//);
  assert.match(readme, /supported scope|what it supports/i);
  assert.match(readme, /does not support|not supported|unsupported/i);
  assert.match(readme, /Jane \(@xiaoerzhan \/ 小耳\)/);
  assert.doesNotMatch(readme, /\/Users\/jane|~\/projects\/website-clones/i);
  assert.doesNotMatch(readme, /wechat|微信二维码|follow-wechat-qrcode/i);
  assert.doesNotMatch(readme, /\b1:1\b/i);
});

test("personal QR asset is removed and generated evidence stays local", () => {
  assert.equal(fs.existsSync(path.join(root, "follow-wechat-qrcode.jpg")), false);

  const ignore = read(".gitignore");
  assert.match(ignore, /^playwright-report\/$/m);
  assert.match(ignore, /^test-results\/$/m);
  assert.doesNotMatch(ignore, /^docs\/web-clone\/$/m);
});
