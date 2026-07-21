import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { createServer } from "node:http";
import { appendFile, cp, mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { buildAcceptanceReport } from "../../scripts/compare-recon.mjs";
import { launchChromium, loadPlaywright } from "../../scripts/lib/playwright-loader.mjs";

const execFile = promisify(execFileCallback);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const baseFixture = path.join(root, "tests", "fixtures", "corporate-site");
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

async function startFixtureServer(fixtureRoot) {
  const requests = [];
  const server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url || "/", "http://fixture.invalid").pathname);
    requests.push({ method: request.method || "", pathname });
    if (pathname === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      response.end("User-agent: web-clone-skill\nAllow: /\n");
      return;
    }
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
  return { server, requests, url: `http://127.0.0.1:${server.address().port}` };
}

async function runCli(script, args) {
  return execFile(process.execPath, [path.join("scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
}

async function exactCapture(browser, url, image, label) {
  const viewport = { width: 390, height: 844 };
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: image, fullPage: false });
  await page.close();
  return {
    label,
    url,
    requiredViewports: [viewport],
    captures: [{
      captureType: "exact-viewport",
      route: "/",
      viewport,
      deviceScaleFactor: 1,
      scroll: { x: 0, y: 0 },
      state: "default",
      motionPhase: "warm",
      mediaTime: null,
      fontsReady: true,
      image,
    }],
  };
}

async function closeServer(server) {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test("integrates distinct fixture evidence through success and controlled failure gates", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-enterprise-workflow-"));
  const originalFixture = path.join(workspace, "fixture-original");
  const cloneFixture = path.join(workspace, "fixture-clone");
  await cp(baseFixture, originalFixture, { recursive: true });
  await cp(baseFixture, cloneFixture, { recursive: true });
  const observableInventoryFixture = `
    <section id="inventory-evidence"><h2>Evidence catalog</h2><p>Observable source copy for inventory capture.</p>
    <video src="/assets/public-demo.mp4" poster="/assets/operations.svg"><track kind="captions" src="/assets/public-demo.vtt"></video>
    <a href="/privacy/">Privacy notice</a></section>`;
  await appendFile(path.join(originalFixture, "index.html"), observableInventoryFixture);
  await appendFile(path.join(cloneFixture, "index.html"), observableInventoryFixture);
  for (const fixture of [originalFixture, cloneFixture]) {
    await mkdir(path.join(fixture, "privacy"));
    await writeFile(path.join(fixture, "privacy", "index.html"), "<!doctype html><title>Privacy notice</title><main>Public privacy notice</main>");
  }
  await appendFile(path.join(cloneFixture, "index.html"), "\n<!-- independently prepared clone fixture -->\n");
  const originalServer = await startFixtureServer(originalFixture);
  const cloneServer = await startFixtureServer(cloneFixture);
  t.after(async () => {
    await Promise.allSettled([closeServer(originalServer.server), closeServer(cloneServer.server)]);
    await rm(workspace, { recursive: true, force: true });
  });

  const projectDir = path.join(workspace, "project");
  await mkdir(projectDir);
  const preflight = await runCli("preflight.mjs", ["--project", projectDir, "--json"]);
  assert.equal(JSON.parse(preflight.stdout).ok, true, preflight.stderr);
  await runCli("init-clone.mjs", [
    "--project", projectDir,
    "--url", originalServer.url,
    "--mode", "faithful-migration",
  ]);

  const docs = path.join(projectDir, "docs", "web-clone");
  const screenshots = path.join(docs, "screenshots");
  const routesOriginalDir = path.join(docs, "routes-original");
  const routesCloneDir = path.join(docs, "routes-clone");
  const interactionsOriginalDir = path.join(docs, "interactions-original");
  const interactionsCloneDir = path.join(docs, "interactions-clone");
  await mkdir(path.join(screenshots, "original"), { recursive: true });
  await mkdir(path.join(screenshots, "clone"), { recursive: true });

  const browser = await launchChromium(loadPlaywright().chromium);
  const originalImage = path.join(screenshots, "original", "home-390x844-warm.png");
  const cloneImage = path.join(screenshots, "clone", "home-390x844-warm.png");
  const originalRecon = await exactCapture(browser, originalServer.url, originalImage, "original");
  const cloneRecon = await exactCapture(browser, cloneServer.url, cloneImage, "clone");
  await browser.close();
  const originalReconFile = path.join(docs, "original-exact-recon.json");
  const cloneReconFile = path.join(docs, "clone-exact-recon.json");
  await writeFile(originalReconFile, JSON.stringify(originalRecon, null, 2));
  await writeFile(cloneReconFile, JSON.stringify(cloneRecon, null, 2));

  await runCli("route-crawl.mjs", [
    "--url", originalServer.url, "--out", routesOriginalDir, "--label", "original",
    "--max-pages", "5", "--max-depth", "2", "--width", "390", "--wait", "0",
  ]);
  await runCli("route-crawl.mjs", [
    "--url", cloneServer.url, "--out", routesCloneDir, "--label", "clone",
    "--max-pages", "5", "--max-depth", "2", "--width", "390", "--wait", "0",
  ]);
  const originalRoutesFile = path.join(routesOriginalDir, "original-route-map.json");
  const cloneRoutesFile = path.join(routesCloneDir, "clone-route-map.json");
  await runCli("enterprise-inventory.mjs", ["--project", projectDir, "--routes", originalRoutesFile]);

  await runCli("interaction-probe.mjs", [
    "--url", `${originalServer.url}/contact/`, "--out", interactionsOriginalDir, "--label", "original",
    "--width", "390", "--max-hovers", "0", "--max-clicks", "8", "--wait", "0",
  ]);
  await runCli("interaction-probe.mjs", [
    "--url", `${cloneServer.url}/contact/`, "--out", interactionsCloneDir, "--label", "clone",
    "--width", "390", "--max-hovers", "0", "--max-clicks", "8", "--wait", "0",
  ]);
  const originalInteractionsFile = path.join(interactionsOriginalDir, "original-interactions.json");
  const cloneInteractionsFile = path.join(interactionsCloneDir, "clone-interactions.json");

  const visualFile = path.join(docs, "visual-diff.json");
  await runCli("visual-diff.mjs", ["--original", originalImage, "--clone", cloneImage, "--out", visualFile]);
  const visual = JSON.parse(await readFile(visualFile, "utf8"));
  visual.capture = originalRecon.captures[0];
  visual.tolerances = {
    maxDiffPixelRatio: 0,
    minSsim: 1,
    source: {
      type: "source-repeat",
      sampleCount: 2,
      derivation: "deterministic-source-repeat",
      samples: [
        { id: "fixture-repeat-a", capture: originalRecon.captures[0], diffPixelRatio: 0, ssim: 1 },
        { id: "fixture-repeat-b", capture: originalRecon.captures[0], diffPixelRatio: 0, ssim: 1 },
      ],
    },
  };
  await writeFile(visualFile, JSON.stringify(visual, null, 2));

  const evidenceFile = path.join(docs, "automated-evidence.md");
  await runCli("compare-recon.mjs", [
    "--project", projectDir,
    "--mode", "faithful-migration",
    "--original", originalReconFile,
    "--clone", cloneReconFile,
    "--visual-diff", visualFile,
    "--original-routes", originalRoutesFile,
    "--clone-routes", cloneRoutesFile,
    "--original-interactions", originalInteractionsFile,
    "--clone-interactions", cloneInteractionsFile,
    "--out", evidenceFile,
  ]);

  const originalRoutes = JSON.parse(await readFile(originalRoutesFile, "utf8"));
  const cloneRoutes = JSON.parse(await readFile(cloneRoutesFile, "utf8"));
  const originalInteractions = JSON.parse(await readFile(originalInteractionsFile, "utf8"));
  const cloneInteractions = JSON.parse(await readFile(cloneInteractionsFile, "utf8"));
  const evidence = await readFile(evidenceFile, "utf8");
  assert.match(evidence, /Recon capture \| pass/);
  assert.match(evidence, /Visual comparison \| pass/);
  assert.match(evidence, /Route coverage \| pass/);
  assert.match(evidence, /Interaction evidence \| pass/);
  assert.match(evidence, /Automated gate status: manual-review/);
  assert.notEqual(originalRoutesFile, cloneRoutesFile);
  assert.notEqual(originalInteractionsFile, cloneInteractionsFile);
  const originalHome = originalRoutes.routes.find((route) => new URL(route.url).pathname === "/");
  assert.ok(originalHome.sections.some((section) => section.body.includes("Observable source copy")));
  assert.ok(originalHome.bodyCopy.some((copy) => copy.includes("Observable source copy")));
  assert.equal(originalHome.media[0].type, "video");
  assert.equal(originalHome.videos[0].src.endsWith("/assets/public-demo.mp4"), true);
  assert.equal(originalHome.legalLinks[0].href.endsWith("/privacy/"), true);
  const contentInventory = JSON.parse(await readFile(path.join(docs, "content-inventory.json"), "utf8"));
  const inventoryHome = contentInventory.items.find((item) => new URL(item.url).pathname === "/");
  assert.ok(inventoryHome.bodyCopy.some((copy) => copy.includes("Observable source copy")));
  assert.equal(inventoryHome.media[0].type, "video");
  assert.equal(inventoryHome.legalLinks[0].href.endsWith("/privacy/"), true);

  const routeFailure = structuredClone(originalRoutes);
  routeFailure.routes.push({
    url: `${originalServer.url}/required-failure`, status: 500, inScope: true,
    required: true, captureStatus: "failed", reason: "controlled HTTP 500",
  });
  const routeFailureReport = buildAcceptanceReport({
    mode: "faithful-migration", original: originalRecon, clone: cloneRecon, visualDiff: visual,
    originalRoutes: routeFailure, cloneRoutes, originalInteractions, cloneInteractions,
  });
  assert.match(routeFailureReport, /Route coverage \| fail/);

  const interactionFailure = structuredClone(cloneInteractions);
  interactionFailure.actions[0].target = "different-controlled-action";
  const interactionFailureReport = buildAcceptanceReport({
    mode: "faithful-migration", original: originalRecon, clone: cloneRecon, visualDiff: visual,
    originalRoutes, cloneRoutes, originalInteractions, cloneInteractions: interactionFailure,
  });
  assert.match(interactionFailureReport, /Interaction evidence \| fail/);

  const visualFailureReport = buildAcceptanceReport({
    mode: "faithful-migration", original: originalRecon, clone: cloneRecon,
    visualDiff: { ...visual, diffPixelRatio: 0.5, ssim: 0.5 },
    originalRoutes, cloneRoutes, originalInteractions, cloneInteractions,
  });
  assert.match(visualFailureReport, /Visual comparison \| fail/);

  const allRequests = [...originalServer.requests, ...cloneServer.requests];
  assert.ok(allRequests.some((request) => request.pathname === "/contact/"));
  assert.ok(allRequests.every((request) => ["GET", "HEAD"].includes(request.method)), JSON.stringify(allRequests));
  assert.equal(originalInteractions.network.length, 0);
  assert.equal(cloneInteractions.network.length, 0);
});
