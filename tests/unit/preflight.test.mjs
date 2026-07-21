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
    launchBrowser: async () => { throw new Error("must not launch"); },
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

test("preflight distinguishes package availability from successful Chromium launch and close", async () => {
  let closed = false;
  const result = await runPreflight({
    projectDir: process.cwd(),
    nodeVersion: "20.11.0",
    resolvePlaywright: () => ({ available: true, source: "test", chromium: { name: "chromium" } }),
    launchBrowser: async () => ({ close: async () => { closed = true; } }),
  });

  assert.equal(result.checks.playwright.ok, true);
  assert.equal(result.checks.browser.ok, true);
  assert.equal(closed, true);
  assert.equal(result.ok, true);
});

test("preflight fails with browser install guidance when Chromium cannot launch", async () => {
  const result = await runPreflight({
    projectDir: process.cwd(),
    nodeVersion: "20.11.0",
    resolvePlaywright: () => ({ available: true, source: "test", chromium: {} }),
    launchBrowser: async () => { throw new Error("executable missing"); },
  });

  assert.equal(result.checks.playwright.ok, true);
  assert.equal(result.checks.browser.ok, false);
  assert.match(result.checks.browser.error, /executable missing/);
  assert.match(result.actions.join("\n"), /playwright install chromium/i);
  assert.equal(result.ok, false);
});

test("preflight bounds a hung Chromium launch with a timeout", async () => {
  const result = await runPreflight({
    projectDir: process.cwd(),
    nodeVersion: "20.11.0",
    resolvePlaywright: () => ({ available: true, source: "test", chromium: {} }),
    launchBrowser: async () => new Promise(() => {}),
    browserTimeoutMs: 10,
  });

  assert.equal(result.checks.browser.ok, false);
  assert.match(result.checks.browser.error, /timed out/i);
});

test("preflight closes a browser that resolves after the launch timeout", async () => {
  let resolveLaunch;
  let closed = false;
  const launch = new Promise((resolve) => { resolveLaunch = resolve; });
  const result = await runPreflight({
    projectDir: process.cwd(),
    resolvePlaywright: () => ({ available: true, source: "test", chromium: {} }),
    launchBrowser: () => launch,
    browserTimeoutMs: 10,
  });
  resolveLaunch({ close: async () => { closed = true; } });
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(result.checks.browser.ok, false);
  assert.equal(closed, true);
});

test("preflight returns when browser close hangs", async () => {
  const started = Date.now();
  const result = await runPreflight({
    projectDir: process.cwd(),
    resolvePlaywright: () => ({ available: true, source: "test", chromium: {} }),
    launchBrowser: async () => ({ close: async () => new Promise(() => {}) }),
    browserTimeoutMs: 10,
  });

  assert.equal(result.checks.browser.ok, false);
  assert.match(result.checks.browser.error, /timed out/i);
  assert.ok(Date.now() - started < 200);
});

test("preflight --help succeeds", () => {
  const result = spawnSync(process.execPath, ["scripts/preflight.mjs", "--help"], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Usage:/);
});
