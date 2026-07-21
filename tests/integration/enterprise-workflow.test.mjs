import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fixtureRoot = path.join(root, "tests", "fixtures", "corporate-site");

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

async function startFixtureServer() {
  const requests = [];
  const server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url || "/", "http://fixture.invalid").pathname);
    requests.push({ method: request.method || "", pathname });
    const relative = pathname.endsWith("/")
      ? `${pathname}index.html`
      : path.extname(pathname) ? pathname : `${pathname}/index.html`;
    const file = path.resolve(fixtureRoot, `.${relative}`);

    if (!file.startsWith(`${fixtureRoot}${path.sep}`)) {
      response.writeHead(403).end();
      return;
    }

    try {
      const info = await stat(file);
      if (!info.isFile()) throw new Error("Not a file");
      response.writeHead(200, { "content-type": contentTypes[path.extname(file)] || "application/octet-stream" });
      response.end(await readFile(file));
    } catch {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Fixture file not found");
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return {
    server,
    requests,
    url: `http://127.0.0.1:${address.port}`,
  };
}

async function runCli(script, args) {
  return execFile(process.execPath, [path.join("scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
}

test("runs the enterprise workflow against a deterministic local corporate site", async (t) => {
  const { server, requests, url } = await startFixtureServer();
  let projectDir = "";
  t.after(async () => {
    const results = await Promise.allSettled([
      new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
      projectDir ? rm(projectDir, { recursive: true, force: true }) : Promise.resolve(),
    ]);
    const failures = results.filter((result) => result.status === "rejected").map((result) => result.reason);
    if (failures.length) throw new AggregateError(failures, "Fixture cleanup failed");
  });
  projectDir = await mkdtemp(path.join(os.tmpdir(), "web-clone-enterprise-workflow-"));

  const preflight = await runCli("preflight.mjs", ["--project", projectDir, "--json"]);
  assert.equal(JSON.parse(preflight.stdout).ok, true, preflight.stderr);
  await runCli("init-clone.mjs", ["--project", projectDir, "--url", url, "--mode", "faithful-migration"]);

  const reconDir = path.join(projectDir, "recon");
  await runCli("recon-site.mjs", ["--url", url, "--out", reconDir, "--label", "original", "--widths", "390", "--wait", "0"]);
  await runCli("recon-site.mjs", ["--url", url, "--out", reconDir, "--label", "clone", "--widths", "390", "--wait", "0"]);

  const routesDir = path.join(projectDir, "routes");
  await runCli("route-crawl.mjs", ["--url", url, "--out", routesDir, "--label", "original", "--max-pages", "5", "--max-depth", "2", "--width", "390", "--wait", "0"]);
  const crawledRoutes = path.join(routesDir, "original-route-map.json");
  await runCli("enterprise-inventory.mjs", ["--project", projectDir, "--routes", crawledRoutes, "--recon", path.join(reconDir, "original-recon.json")]);

  const interactionsDir = path.join(projectDir, "interactions");
  await runCli("interaction-probe.mjs", ["--url", url, "--out", interactionsDir, "--label", "original", "--width", "390", "--max-hovers", "0", "--max-clicks", "8", "--wait", "0"]);
  await runCli("interaction-probe.mjs", ["--url", `${url}/contact/`, "--out", interactionsDir, "--label", "contact", "--width", "390", "--max-hovers", "0", "--max-clicks", "8", "--wait", "0"]);

  const visualFile = path.join(projectDir, "visual-diff.json");
  await runCli("visual-diff.mjs", [
    "--original", path.join(reconDir, "screenshots", "original-390.png"),
    "--clone", path.join(reconDir, "screenshots", "clone-390.png"),
    "--out", visualFile,
  ]);

  const reportFile = path.join(projectDir, "acceptance-report.md");
  const interactionsFile = path.join(interactionsDir, "original-interactions.json");
  await runCli("compare-recon.mjs", [
    "--project", projectDir,
    "--mode", "faithful-migration",
    "--original", path.join(reconDir, "original-recon.json"),
    "--clone", path.join(reconDir, "clone-recon.json"),
    "--visual-diff", visualFile,
    "--original-routes", crawledRoutes,
    "--clone-routes", crawledRoutes,
    "--original-interactions", interactionsFile,
    "--clone-interactions", interactionsFile,
    "--out", reportFile,
  ]);
  const auditFile = path.join(projectDir, "audit.md");
  await runCli("audit-clone.mjs", ["--project", fixtureRoot, "--brand", "KOKUYO", "--out", auditFile]);

  const artifactRoot = path.join(projectDir, "docs", "web-clone");
  const routeMap = JSON.parse(await readFile(path.join(artifactRoot, "route-map.json"), "utf8"));
  const templateMap = JSON.parse(await readFile(path.join(artifactRoot, "template-map.json"), "utf8"));
  const interactions = JSON.parse(await readFile(interactionsFile, "utf8"));
  const contactInteractions = JSON.parse(await readFile(path.join(interactionsDir, "contact-interactions.json"), "utf8"));
  const visual = JSON.parse(await readFile(visualFile, "utf8"));
  const report = await readFile(reportFile, "utf8");
  const audit = await readFile(auditFile, "utf8");

  assert.equal(routeMap.routes.length, 5);
  assert.ok(routeMap.routes.some((route) => route.pageType === "product-detail"));
  assert.ok(templateMap.templates.some((template) => template.id === "product-detail"));
  assert.ok(templateMap.templates.length >= 2);
  assert.ok(routeMap.routes.every((route) => route.canonical.startsWith(url) && route.metaDescription && route.openGraph["og:title"] && route.structuredDataTypes.length));
  assert.ok(routeMap.routes.some((route) => route.images.some((image) => image.src === `${url}/assets/operations.svg`)));
  const mobileMenu = interactions.actions.find((action) => action.type === "click" && action.selector === "#mobile-menu-toggle");
  const accordion = interactions.actions.find((action) => action.type === "click" && action.selector === "#faq-where");
  const middleScroll = interactions.actions.find((action) => action.type === "scroll" && action.target === "middle");
  assert.ok(mobileMenu, "Expected a mobile menu click action.");
  assert.notEqual(mobileMenu.before.htmlHash, mobileMenu.after.htmlHash);
  assert.ok(accordion, "Expected an accordion summary click action.");
  assert.notEqual(accordion.before.htmlHash, accordion.after.htmlHash);
  assert.ok(middleScroll, "Expected a middle scroll action.");
  assert.notEqual(middleScroll.before.htmlHash, middleScroll.after.htmlHash);
  assert.ok(contactInteractions.actions.some((action) => action.target === "Send message" && action.changed));
  assert.equal(contactInteractions.network.length, 0);
  assert.ok(requests.length > 0);
  assert.ok(requests.every((request) => ["GET", "HEAD"].includes(request.method)), JSON.stringify(requests));
  assert.equal(visual.diffPixelRatio, 0);
  assert.ok(visual.ssim >= 0.999);
  assert.match(report, /Measured evidence/);
  const scannedFiles = audit.match(/^- Scanned files: (\d+)$/m);
  assert.ok(scannedFiles, audit);
  assert.ok(Number(scannedFiles[1]) > 0);
});
