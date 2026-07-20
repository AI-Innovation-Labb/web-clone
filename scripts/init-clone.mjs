#!/usr/bin/env node
import { createArtifactSet, MODES } from "./lib/artifacts.mjs";

function usage() {
  console.log("Usage: node scripts/init-clone.mjs --project <dir> --url <url> --mode faithful-migration|branded-recreation [--stack existing] [--force]");
}

function parseArgs(argv) {
  const args = { project: "", url: "", mode: "", stack: "existing", force: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") args.help = true;
    else if (argument === "--force") args.force = true;
    else if (["--project", "--url", "--mode", "--stack"].includes(argument)) {
      const key = argument.slice(2);
      const value = argv[++index];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${argument}.`);
      args[key] = value;
    } else {
      throw new Error(`Unexpected argument: ${argument}`);
    }
  }
  return args;
}

function validateUrl(input) {
  try {
    const url = new URL(input);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Unsupported protocol");
    return url.href;
  } catch {
    throw new Error(`Invalid URL: ${input || "(missing)"}`);
  }
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    process.exit(0);
  }
  if (!args.project) throw new Error("Missing required --project.");
  if (!MODES.includes(args.mode)) throw new Error(`Invalid mode. Allowed modes: ${MODES.join(", ")}.`);

  const result = createArtifactSet({
    projectDir: args.project,
    mode: args.mode,
    urls: [validateUrl(args.url)],
    stack: args.stack,
    force: args.force,
  });
  console.log(result.root);
} catch (error) {
  console.error(`init-clone failed: ${error.message}`);
  process.exit(1);
}
