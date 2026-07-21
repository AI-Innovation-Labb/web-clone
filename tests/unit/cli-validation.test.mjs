import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";

const scripts = path.resolve("scripts");

test("acquisition CLIs reject invalid numeric values with actionable errors", () => {
  const cases = [
    ["route-crawl.mjs", ["--url", "https://example.test", "--max-pages", "0"], /max-pages.*positive/i],
    ["route-crawl.mjs", ["--url", "https://example.test", "--max-depth", "-1"], /max-depth.*non-negative/i],
    ["route-crawl.mjs", ["--url", "https://example.test", "--width", "NaN"], /width.*positive/i],
    ["recon-site.mjs", ["--url", "https://example.test", "--widths", "390,nope"], /widths.*positive/i],
    ["recon-site.mjs", ["--url", "https://example.test", "--wait", "-1"], /wait.*non-negative/i],
    ["interaction-probe.mjs", ["--url", "https://example.test", "--max-clicks", "-1"], /max-clicks.*non-negative/i],
    ["interaction-probe.mjs", ["--url", "https://example.test", "--width", "0"], /width.*positive/i],
  ];

  for (const [name, args, expected] of cases) {
    const result = spawnSync(process.execPath, [path.join(scripts, name), ...args], { encoding: "utf8" });
    assert.notEqual(result.status, 0, `${name} unexpectedly succeeded`);
    assert.match(result.stderr, expected, `${name}: ${result.stderr}`);
  }
});
