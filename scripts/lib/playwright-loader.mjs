import path from "node:path";
import { createRequire } from "node:module";
import { skillRoot } from "./runtime.mjs";

const skillRequire = createRequire(import.meta.url);

function projectRequire(projectDir) {
  return createRequire(path.join(path.resolve(projectDir), "package.json"));
}

export function findPlaywright({ projectDir = process.cwd() } = {}) {
  const candidates = [];
  if (process.env.WEB_CLONE_PLAYWRIGHT_PATH) {
    candidates.push({
      require: skillRequire,
      request: process.env.WEB_CLONE_PLAYWRIGHT_PATH,
      source: "environment",
    });
  }
  candidates.push({ require: projectRequire(projectDir), request: "playwright", source: "project" });
  candidates.push({ require: skillRequire, request: "playwright", source: "skill" });

  for (const candidate of candidates) {
    try {
      return { playwright: candidate.require(candidate.request), source: candidate.source };
    } catch {
      // Try the next supported source.
    }
  }

  throw new Error(
    `Playwright not found. Set WEB_CLONE_PLAYWRIGHT_PATH, install it in ${path.resolve(projectDir)}, or run npm install in ${skillRoot}.`,
  );
}

export function loadPlaywright(options) {
  return findPlaywright(options).playwright;
}

export async function launchChromium(chromium) {
  try {
    return await chromium.launch({ headless: true });
  } catch (firstError) {
    try {
      return await chromium.launch({ headless: true, channel: "chrome" });
    } catch {
      throw firstError;
    }
  }
}
