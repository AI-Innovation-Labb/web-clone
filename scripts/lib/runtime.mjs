import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const minimumNodeMajor = 20;
export const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function resolveProjectPath(input, cwd = process.cwd()) {
  return path.resolve(cwd, input || ".");
}

export function isMain(metaUrl) {
  return process.argv[1] ? metaUrl === pathToFileURL(path.resolve(process.argv[1])).href : false;
}

export function writableDirectory(dir) {
  fs.accessSync(dir, fs.constants.W_OK);
  return true;
}
