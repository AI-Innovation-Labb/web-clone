import { findPlaywright } from "./lib/playwright-loader.mjs";
import { launchChromium } from "./lib/playwright-loader.mjs";
import {
  isMain,
  minimumNodeMajor,
  resolveProjectPath,
  skillRoot,
  writableDirectory,
} from "./lib/runtime.mjs";

function nodeMajor(version) {
  return Number.parseInt(String(version).replace(/^v/, "").split(".")[0], 10);
}

function resolveInstalledPlaywright({ projectDir }) {
  try {
    const { source, playwright } = findPlaywright({ projectDir });
    return { available: true, source, chromium: playwright.chromium };
  } catch {
    return { available: false, source: "" };
  }
}

function withTimeout(promise, ms, operation) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Chromium ${operation} timed out after ${ms}ms.`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function closeWithin(browser, timeoutMs) {
  await withTimeout(Promise.resolve().then(() => browser.close()), timeoutMs, "close");
}

async function probeBrowser({ capability, launchBrowser, timeoutMs }) {
  if (!capability?.available) return { ok: false, attempted: false, error: "Playwright package is unavailable." };
  if (!capability.chromium) return { ok: false, attempted: false, error: "Playwright did not expose Chromium." };
  const launchPromise = Promise.resolve().then(() => launchBrowser(capability.chromium));
  let browser = null;
  try {
    browser = await withTimeout(launchPromise, timeoutMs, "launch");
    await closeWithin(browser, timeoutMs);
    return { ok: true, attempted: true, error: "" };
  } catch (error) {
    if (!browser) {
      launchPromise.then((lateBrowser) => closeWithin(lateBrowser, timeoutMs).catch(() => {})).catch(() => {});
    }
    return { ok: false, attempted: true, error: error.message };
  }
}

function checkProject(projectDir) {
  try {
    return { ok: writableDirectory(projectDir), writable: true };
  } catch {
    return { ok: false, writable: false };
  }
}

export async function runPreflight({
  projectDir = process.cwd(),
  nodeVersion = process.version,
  resolvePlaywright = resolveInstalledPlaywright,
  launchBrowser = launchChromium,
  browserTimeoutMs = 5000,
} = {}) {
  const resolvedProjectDir = resolveProjectPath(projectDir);
  const major = nodeMajor(nodeVersion);
  const node = {
    ok: Number.isInteger(major) && major >= minimumNodeMajor,
    version: nodeVersion,
    minimumMajor: minimumNodeMajor,
  };
  const project = checkProject(resolvedProjectDir);
  let capability;
  try {
    capability = await resolvePlaywright({ projectDir: resolvedProjectDir });
  } catch {
    capability = { available: false, source: "" };
  }
  const playwright = {
    ok: Boolean(capability?.available),
    source: capability?.source || "",
  };
  const browser = await probeBrowser({ capability, launchBrowser, timeoutMs: browserTimeoutMs });
  const checks = { node, project, playwright, browser };
  const actions = [];

  if (!playwright.ok) {
    actions.push("Run `npm install` in the web-clone skill directory, then `npx playwright install chromium`.");
  } else if (!browser.ok) {
    actions.push("Run `npx playwright install chromium`, then repeat preflight and confirm Chromium launches.");
  }
  if (!project.ok) {
    actions.push(`Create a writable project directory at ${resolvedProjectDir}.`);
  }
  if (!node.ok) {
    actions.push(`Install Node.js ${minimumNodeMajor} or newer.`);
  }

  return {
    ok: Object.values(checks).every((check) => check.ok),
    projectDir: resolvedProjectDir,
    skillRoot,
    checks,
    actions,
  };
}

function parseArguments(args) {
  let projectDir = process.cwd();
  let json = false;
  let help = false;

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--project") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--project requires a directory.");
      projectDir = value;
      index += 1;
    } else if (args[index] === "--json") {
      json = true;
    } else if (args[index] === "--help" || args[index] === "-h") {
      help = true;
    } else {
      throw new Error(`Unknown argument: ${args[index]}`);
    }
  }

  if (!projectDir) throw new Error("--project requires a directory.");
  return { projectDir, json, help };
}

function usage() {
  console.log("Usage: node scripts/preflight.mjs [--project <dir>] [--json]");
}

if (isMain(import.meta.url)) {
  try {
    const { projectDir, json, help } = parseArguments(process.argv.slice(2));
    if (help) {
      usage();
      process.exit(0);
    }
    const result = await runPreflight({ projectDir });
    console.log(json ? JSON.stringify(result) : JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
