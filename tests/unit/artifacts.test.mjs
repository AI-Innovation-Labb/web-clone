import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { artifactPaths, createArtifactSet } from "../../scripts/lib/artifacts.mjs";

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

test("createArtifactSet marks inapplicable faithful-migration artifacts explicitly", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-artifacts-"));
  const result = createArtifactSet({
    projectDir,
    mode: "faithful-migration",
    urls: ["https://example.com"],
    stack: "existing",
  });
  const paths = artifactPaths(projectDir);

  assert.equal(result.root, path.join(projectDir, "docs", "web-clone"));
  assert.equal(JSON.parse(fs.readFileSync(paths.brandProfile, "utf8")).status, "not-applicable");
  assert.equal(JSON.parse(fs.readFileSync(paths.contentReplacementMap, "utf8")).status, "not-applicable");
});

test("createArtifactSet preserves a non-empty contract unless force is enabled", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-artifacts-"));
  const input = {
    projectDir,
    mode: "branded-recreation",
    urls: ["https://example.com"],
    stack: "existing",
  };
  const result = createArtifactSet(input);
  fs.writeFileSync(path.join(result.root, "project.json"), "preserve me");
  fs.mkdirSync(path.join(result.root, "screenshots", "old", "nested"), { recursive: true });
  fs.writeFileSync(path.join(result.root, "screenshots", "old", "nested", "stale.png"), "stale");
  fs.writeFileSync(path.join(result.root, "unknown-stale.json"), "stale");

  assert.throws(() => createArtifactSet(input), /non-empty/i);
  createArtifactSet({ ...input, force: true });
  assert.equal(JSON.parse(fs.readFileSync(path.join(result.root, "project.json"), "utf8")).schemaVersion, 1);
  assert.equal(fs.existsSync(path.join(result.root, "screenshots", "old", "nested", "stale.png")), false);
  assert.equal(fs.existsSync(path.join(result.root, "unknown-stale.json")), false);
});

test("failed forced replacement leaves the existing contract intact", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-artifacts-"));
  const input = {
    projectDir,
    mode: "branded-recreation",
    urls: ["https://example.com"],
    stack: "existing",
  };
  const first = createArtifactSet(input);
  fs.writeFileSync(path.join(first.root, "user-evidence.txt"), "preserve me");

  assert.throws(() => createArtifactSet({
    ...input,
    force: true,
    writeFile: (file, content) => {
      if (file.endsWith("template-map.json")) throw new Error("simulated write failure");
      fs.writeFileSync(file, content);
    },
  }), /simulated write failure/);

  assert.equal(fs.readFileSync(path.join(first.root, "user-evidence.txt"), "utf8"), "preserve me");
  assert.equal(JSON.parse(fs.readFileSync(path.join(first.root, "project.json"), "utf8")).schemaVersion, 1);
});

test("post-swap backup cleanup failure does not report a failed replacement", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-artifacts-"));
  const input = {
    projectDir,
    mode: "branded-recreation",
    urls: ["https://old.example.com"],
    stack: "existing",
  };
  const first = createArtifactSet(input);
  let cleanupAttempted = false;
  const result = createArtifactSet({
    ...input,
    urls: ["https://new.example.com"],
    force: true,
    remove: (target, options) => {
      if (target.includes(".backup-")) {
        cleanupAttempted = true;
        throw new Error("simulated cleanup failure");
      }
      fs.rmSync(target, options);
    },
  });

  assert.equal(result.root, first.root);
  assert.equal(cleanupAttempted, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(first.root, "project.json"), "utf8")).targetUrls, ["https://new.example.com"]);
  for (const name of fs.readdirSync(path.dirname(first.root))) {
    if (name.startsWith(`${path.basename(first.root)}.backup-`)) {
      fs.rmSync(path.join(path.dirname(first.root), name), { recursive: true, force: true });
    }
  }
});

test("createArtifactSet rejects unsupported modes", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-artifacts-"));
  assert.throws(
    () => createArtifactSet({ projectDir, mode: "visual-copy", urls: [], stack: "existing" }),
    /mode/i
  );
});

test("init-clone writes project-local artifacts and prints only their root", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-init-"));
  const result = spawnSync(
    process.execPath,
    ["scripts/init-clone.mjs", "--project", projectDir, "--url", "https://example.com", "--mode", "branded-recreation"],
    { cwd: process.cwd(), encoding: "utf8" }
  );

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), path.join(projectDir, "docs", "web-clone"));
  assert.equal(fs.existsSync(path.join(projectDir, "docs", "web-clone", "project.json")), true);
});
