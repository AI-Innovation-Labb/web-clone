import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { skillRoot, resolveProjectPath } from "../../scripts/lib/runtime.mjs";
import { findPlaywright, loadPlaywright } from "../../scripts/lib/playwright-loader.mjs";

test("skillRoot resolves to the repository root", () => {
  assert.equal(path.basename(skillRoot), "web-clone");
});

test("resolveProjectPath resolves relative values against the supplied project", () => {
  assert.equal(resolveProjectPath("docs/web-clone", "/tmp/acme"), "/tmp/acme/docs/web-clone");
});

test("loadPlaywright prefers the explicit environment override", () => {
  const moduleDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-playwright-"));
  const modulePath = path.join(moduleDir, "playwright.cjs");
  const originalOverride = process.env.WEB_CLONE_PLAYWRIGHT_PATH;
  fs.writeFileSync(modulePath, "module.exports = { source: 'environment' };\n");
  process.env.WEB_CLONE_PLAYWRIGHT_PATH = modulePath;

  try {
    assert.equal(loadPlaywright({ projectDir: moduleDir }).source, "environment");
  } finally {
    if (originalOverride === undefined) delete process.env.WEB_CLONE_PLAYWRIGHT_PATH;
    else process.env.WEB_CLONE_PLAYWRIGHT_PATH = originalOverride;
    fs.rmSync(moduleDir, { recursive: true, force: true });
  }
});

test("loadPlaywright resolves a project-local installation before the skill fallback", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-project-"));
  const moduleDir = path.join(projectDir, "node_modules", "playwright");
  const originalOverride = process.env.WEB_CLONE_PLAYWRIGHT_PATH;
  fs.mkdirSync(moduleDir, { recursive: true });
  fs.writeFileSync(path.join(moduleDir, "package.json"), '{"main":"index.cjs"}\n');
  fs.writeFileSync(path.join(moduleDir, "index.cjs"), "module.exports = { source: 'project' };\n");
  delete process.env.WEB_CLONE_PLAYWRIGHT_PATH;

  try {
    assert.equal(loadPlaywright({ projectDir }).source, "project");
  } finally {
    if (originalOverride === undefined) delete process.env.WEB_CLONE_PLAYWRIGHT_PATH;
    else process.env.WEB_CLONE_PLAYWRIGHT_PATH = originalOverride;
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("findPlaywright falls back to the skill-local installation", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-empty-project-"));
  const originalOverride = process.env.WEB_CLONE_PLAYWRIGHT_PATH;
  delete process.env.WEB_CLONE_PLAYWRIGHT_PATH;

  try {
    assert.equal(findPlaywright({ projectDir }).source, "skill");
  } finally {
    if (originalOverride === undefined) delete process.env.WEB_CLONE_PLAYWRIGHT_PATH;
    else process.env.WEB_CLONE_PLAYWRIGHT_PATH = originalOverride;
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});
