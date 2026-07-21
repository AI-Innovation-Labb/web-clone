import fs from "node:fs";
import path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { ssim } from "ssim.js";

function readPng(file) {
  return PNG.sync.read(fs.readFileSync(file));
}

function normalizedError(left, right) {
  let absolute = 0;
  let squared = 0;
  for (let index = 0; index < left.length; index += 1) {
    const delta = Math.abs(left[index] - right[index]) / 255;
    absolute += delta;
    squared += delta * delta;
  }
  const samples = left.length;
  return {
    meanAbsDiff: samples ? absolute / samples : 0,
    rmse: samples ? Math.sqrt(squared / samples) : 0,
  };
}

function assertThreshold(threshold) {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new Error(`threshold must be a number between 0 and 1; received ${threshold}`);
  }
}

export async function comparePngFiles({ original, clone, threshold = 0.08, diffOut = "" }) {
  if (!original || !clone) throw new Error("original and clone PNG paths are required");
  assertThreshold(threshold);

  const left = readPng(original);
  const right = readPng(clone);
  if (left.width !== right.width || left.height !== right.height) {
    throw new Error(`PNG dimensions must match: original is ${left.width}x${left.height}, clone is ${right.width}x${right.height}`);
  }

  const diff = diffOut ? new PNG({ width: left.width, height: left.height }) : undefined;
  const changedPixels = pixelmatch(left.data, right.data, diff?.data, left.width, left.height, { threshold });
  const totalPixels = left.width * left.height;
  const { meanAbsDiff, rmse } = normalizedError(left.data, right.data);
  const outputDiff = diffOut ? path.resolve(diffOut) : "";

  if (diff) {
    fs.mkdirSync(path.dirname(outputDiff), { recursive: true });
    fs.writeFileSync(outputDiff, PNG.sync.write(diff));
  }

  return {
    original: { width: left.width, height: left.height },
    clone: { width: right.width, height: right.height },
    comparedCanvas: { width: left.width, height: left.height },
    threshold,
    changedPixels,
    totalPixels,
    diffPixelRatio: totalPixels ? changedPixels / totalPixels : 0,
    meanAbsDiff,
    rmse,
    ssim: ssim(left, right).mssim,
    files: {
      original: path.resolve(original),
      clone: path.resolve(clone),
      diff: outputDiff,
    },
  };
}
