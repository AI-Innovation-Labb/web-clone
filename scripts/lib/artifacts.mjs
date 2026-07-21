import fs from "node:fs";
import path from "node:path";
import { resolveProjectPath } from "./runtime.mjs";

export const MODES = ["faithful-migration", "branded-recreation"];

const JSON_ARTIFACTS = {
  project: "project.json",
  siteInventory: "site-inventory.json",
  routeMap: "route-map.json",
  templateMap: "template-map.json",
  designTokens: "design-tokens.json",
  brandProfile: "brand-profile.json",
  contentInventory: "content-inventory.json",
  contentReplacementMap: "content-replacement-map.json",
  interactionMatrix: "interaction-matrix.json",
};

const MARKDOWN_ARTIFACTS = {
  authorization: "authorization.md",
  recreationBrief: "recreation-brief.md",
  acceptanceReport: "acceptance-report.md",
  replacementGuide: "replacement-guide.md",
};

export function artifactRoot(projectDir) {
  return path.join(resolveProjectPath(projectDir), "docs", "web-clone");
}

export function artifactPaths(projectDir) {
  const root = artifactRoot(projectDir);
  return {
    root,
    screenshots: path.join(root, "screenshots"),
    ...Object.fromEntries(Object.entries(JSON_ARTIFACTS).map(([key, name]) => [key, path.join(root, name)])),
    ...Object.fromEntries(Object.entries(MARKDOWN_ARTIFACTS).map(([key, name]) => [key, path.join(root, name)])),
  };
}

function artifactStatus(mode, brandedStatus = "pending") {
  return mode === "faithful-migration" ? "not-applicable" : brandedStatus;
}

function createJsonArtifacts({ mode, urls, stack, createdAt }) {
  return {
    project: {
      schemaVersion: 1,
      status: "initialized",
      mode,
      targetUrls: urls,
      outputStack: stack,
      scope: { routes: [], locales: [], included: [], excluded: [] },
      timestamps: { createdAt, updatedAt: createdAt },
      toolVersions: { node: process.version },
    },
    siteInventory: { schemaVersion: 1, status: "pending", sites: [] },
    routeMap: { schemaVersion: 1, status: "pending", routes: [] },
    templateMap: { schemaVersion: 1, status: "pending", sharedShell: {}, templates: [] },
    designTokens: {
      schemaVersion: 1,
      status: "pending",
      typography: [],
      colors: [],
      spacing: [],
      radii: [],
      shadows: [],
      breakpoints: [],
      motion: [],
      mediaRules: [],
    },
    brandProfile: {
      schemaVersion: 1,
      status: artifactStatus(mode),
      identity: {},
      assetSources: [],
    },
    contentInventory: { schemaVersion: 1, status: "pending", items: [] },
    contentReplacementMap: {
      schemaVersion: 1,
      status: artifactStatus(mode, "pending-user-input"),
      replacements: [],
    },
    interactionMatrix: { schemaVersion: 1, status: "pending", interactions: [] },
  };
}

function createMarkdownArtifacts(mode) {
  return {
    authorization: "# Authorization\n\nStatus: pending-user-input\n",
    recreationBrief: `# Recreation Brief\n\nStatus: pending\n\nMode: ${mode}\n`,
    acceptanceReport: "# Acceptance Report\n\nStatus: not-run\n",
    replacementGuide: `# Replacement Guide\n\nStatus: ${artifactStatus(mode, "pending-user-input")}\n`,
  };
}

function assertMode(mode) {
  if (!MODES.includes(mode)) {
    throw new Error(`Unsupported mode: ${mode || "(missing)"}. Allowed modes: ${MODES.join(", ")}.`);
  }
}

function assertUrls(urls) {
  if (!Array.isArray(urls) || urls.length === 0 || urls.some((url) => typeof url !== "string" || !url)) {
    throw new Error("At least one target URL is required.");
  }
}

function hasExistingContract(root) {
  if (!fs.existsSync(root)) return false;
  if (!fs.statSync(root).isDirectory()) throw new Error(`Artifact root is not a directory: ${root}`);
  return fs.readdirSync(root).length > 0;
}

function writeJson(file, value, writeFile) {
  writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

function writeContract({ root, mode, urls, stack, writeFile }) {
  const stagedPaths = artifactPaths(path.join(root, "..", "..", ".."));
  stagedPaths.root = root;
  stagedPaths.screenshots = path.join(root, "screenshots");
  for (const [key, name] of Object.entries(JSON_ARTIFACTS)) stagedPaths[key] = path.join(root, name);
  for (const [key, name] of Object.entries(MARKDOWN_ARTIFACTS)) stagedPaths[key] = path.join(root, name);
  fs.mkdirSync(stagedPaths.root, { recursive: true });
  fs.mkdirSync(stagedPaths.screenshots, { recursive: true });
  const jsonArtifacts = createJsonArtifacts({
    mode,
    urls: [...urls],
    stack,
    createdAt: new Date().toISOString(),
  });
  const markdownArtifacts = createMarkdownArtifacts(mode);
  for (const [key, artifact] of Object.entries(jsonArtifacts)) writeJson(stagedPaths[key], artifact, writeFile);
  for (const [key, artifact] of Object.entries(markdownArtifacts)) writeFile(stagedPaths[key], artifact);
  return { paths: stagedPaths, project: jsonArtifacts.project };
}

function replaceContractAtomically(root, stagedRoot, remove) {
  const backupRoot = `${root}.backup-${process.pid}-${Date.now()}`;
  let backedUp = false;
  try {
    if (fs.existsSync(root)) {
      fs.renameSync(root, backupRoot);
      backedUp = true;
    }
    fs.renameSync(stagedRoot, root);
  } catch (error) {
    if (!fs.existsSync(root) && backedUp && fs.existsSync(backupRoot)) fs.renameSync(backupRoot, root);
    throw error;
  }
  if (backedUp) {
    try {
      remove(backupRoot, { recursive: true, force: true });
    } catch {
      // The new contract is already committed; stale backup cleanup is best-effort.
    }
  }
}

export function createArtifactSet({
  projectDir,
  mode,
  urls,
  stack = "existing",
  force = false,
  writeFile = fs.writeFileSync,
  remove = fs.rmSync,
}) {
  assertMode(mode);
  assertUrls(urls);

  const paths = artifactPaths(projectDir);
  if (hasExistingContract(paths.root) && force !== true) {
    throw new Error(`Refusing to overwrite non-empty artifact contract: ${paths.root}. Use force to replace it.`);
  }

  if (force && fs.existsSync(paths.root)) {
    const stagedRoot = `${paths.root}.staging-${process.pid}-${Date.now()}`;
    try {
      const staged = writeContract({ root: stagedRoot, mode, urls, stack, writeFile });
      replaceContractAtomically(paths.root, stagedRoot, remove);
      return { root: paths.root, project: staged.project, paths };
    } catch (error) {
      fs.rmSync(stagedRoot, { recursive: true, force: true });
      throw error;
    }
  }
  const created = writeContract({ root: paths.root, mode, urls, stack, writeFile });
  return { root: paths.root, project: created.project, paths };
}
