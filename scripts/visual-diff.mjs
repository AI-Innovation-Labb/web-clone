#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { comparePngFiles } from "./lib/visual-metrics.mjs";
import { isMain } from "./lib/runtime.mjs";

function usage() {
  console.log(`Usage:
  node scripts/visual-diff.mjs --original <png> --clone <png> --out visual-diff.json [--diff visual-diff.png] [--threshold 0.08]

Compares same-sized PNG screenshots with deterministic pixel and SSIM metrics.
`);
}

export function parseArgs(argv) {
  const out = { original: "", clone: "", out: "visual-diff.json", diff: "", threshold: 0.08 };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") out.help = true;
    else if (arg === "--original") out.original = argv[++index] || "";
    else if (arg === "--clone") out.clone = argv[++index] || "";
    else if (arg === "--out") out.out = argv[++index] || "visual-diff.json";
    else if (arg === "--diff") out.diff = argv[++index] || "";
    else if (arg === "--threshold") out.threshold = Number(argv[++index] || "0.08");
    else throw new Error(`Unexpected argument: ${arg}`);
  }
  return out;
}

export function scoreFromDiff(diffRatio, meanAbsDiff) {
  if (diffRatio <= 0.01 && meanAbsDiff <= 0.01) return 5;
  if (diffRatio <= 0.04 && meanAbsDiff <= 0.025) return 4.5;
  if (diffRatio <= 0.08 && meanAbsDiff <= 0.05) return 4;
  if (diffRatio <= 0.16 && meanAbsDiff <= 0.08) return 3;
  if (diffRatio <= 0.3 && meanAbsDiff <= 0.14) return 2;
  return 1;
}

export async function runVisualDiff(args) {
  const result = await comparePngFiles({
    original: args.original,
    clone: args.clone,
    threshold: args.threshold,
    diffOut: args.diff,
  });
  result.visualScore = scoreFromDiff(result.diffPixelRatio, result.meanAbsDiff);
  const output = path.resolve(args.out);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  return output;
}

if (isMain(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help || !args.original || !args.clone) {
      usage();
      process.exit(args.help ? 0 : 1);
    }
    console.log(await runVisualDiff(args));
  } catch (error) {
    console.error(`visual-diff failed: ${error.message}`);
    process.exit(1);
  }
}
