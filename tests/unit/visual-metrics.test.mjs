import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { comparePngFiles } from "../../scripts/lib/visual-metrics.mjs";

function writePng(file, width, height, color) {
  const png = new PNG({ width, height });
  for (let index = 0; index < png.data.length; index += 4) {
    png.data[index] = color[0];
    png.data[index + 1] = color[1];
    png.data[index + 2] = color[2];
    png.data[index + 3] = color[3];
  }
  fs.writeFileSync(file, PNG.sync.write(png));
}

function fixtureDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-visual-metrics-"));
}

test("identical PNGs report zero diff and SSIM 1", async (t) => {
  const dir = fixtureDirectory();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const left = path.join(dir, "left.png");
  const right = path.join(dir, "right.png");
  writePng(left, 16, 16, [20, 40, 60, 255]);
  writePng(right, 16, 16, [20, 40, 60, 255]);

  const result = await comparePngFiles({ original: left, clone: right, threshold: 0.08 });

  assert.equal(result.diffPixelRatio, 0);
  assert.equal(result.changedPixels, 0);
  assert.ok(result.ssim >= 0.999);
  assert.deepEqual(result.original, { width: 16, height: 16 });
  assert.deepEqual(result.clone, { width: 16, height: 16 });
});

test("different PNGs report changed pixels and write a requested diff", async (t) => {
  const dir = fixtureDirectory();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const left = path.join(dir, "left.png");
  const right = path.join(dir, "right.png");
  const diffOut = path.join(dir, "diff.png");
  writePng(left, 16, 16, [0, 0, 0, 255]);
  writePng(right, 16, 16, [255, 255, 255, 255]);

  const result = await comparePngFiles({ original: left, clone: right, threshold: 0.08, diffOut });

  assert.equal(result.changedPixels, 256);
  assert.equal(result.diffPixelRatio, 1);
  assert.ok(result.meanAbsDiff > 0);
  assert.ok(result.rmse > 0);
  assert.ok(result.ssim < 1);
  assert.equal(result.files.diff, path.resolve(diffOut));
  assert.equal(fs.existsSync(diffOut), true);
});

test("dimension mismatch is rejected", async (t) => {
  const dir = fixtureDirectory();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const left16 = path.join(dir, "left16.png");
  const right8 = path.join(dir, "right8.png");
  writePng(left16, 16, 16, [0, 0, 0, 255]);
  writePng(right8, 8, 8, [0, 0, 0, 255]);

  await assert.rejects(
    comparePngFiles({ original: left16, clone: right8, threshold: 0.08 }),
    /dimensions must match/i,
  );
});
