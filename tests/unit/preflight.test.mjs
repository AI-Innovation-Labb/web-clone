import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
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

test("preflight CLI emits JSON and exits nonzero when the project directory is unavailable", () => {
  const missingProject = path.join(os.tmpdir(), `web-clone-missing-${Date.now()}`);
  const result = spawnSync(process.execPath, ["scripts/preflight.mjs", "--project", missingProject, "--json"], {
    cwd: process.cwd(),
    encoding: "utf8",
  });

  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.projectDir, missingProject);
  assert.equal(report.checks.project.ok, false);
});

test("preflight CLI rejects an option token as the --project value", () => {
  const result = spawnSync(process.execPath, ["scripts/preflight.mjs", "--project", "--json"], {
    cwd: process.cwd(),
    encoding: "utf8",
  });

  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /--project requires a directory/i);
});
