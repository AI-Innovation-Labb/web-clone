import { findPlaywright } from "./lib/playwright-loader.mjs";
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
    const { source } = findPlaywright({ projectDir });
    return { available: true, source };
  } catch {
    return { available: false, source: "" };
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
  const checks = { node, project, playwright };
  const actions = [];

  if (!playwright.ok) {
    actions.push("Run `npm install` in the web-clone skill directory, then `npx playwright install chromium`.");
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

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--project") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--project requires a directory.");
      projectDir = value;
      index += 1;
    } else if (args[index] === "--json") {
      json = true;
    } else {
      throw new Error(`Unknown argument: ${args[index]}`);
    }
  }

  if (!projectDir) throw new Error("--project requires a directory.");
  return { projectDir, json };
}

if (isMain(import.meta.url)) {
  try {
    const { projectDir, json } = parseArguments(process.argv.slice(2));
    const result = await runPreflight({ projectDir });
    console.log(json ? JSON.stringify(result) : JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
