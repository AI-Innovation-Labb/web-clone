import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import http from "node:http";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const root = path.resolve(new URL("../..", import.meta.url).pathname);

async function runCli(script, args) {
  return execFile(process.execPath, [path.join("scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
}

test("browser acquisition enforces robots per URL and drains sanitized response evidence", async (t) => {
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url || "");
    if (request.url === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("User-agent: web-clone-skill\nAllow: /\nDisallow: /blocked\n");
      return;
    }
    if (request.url === "/public/data.json") {
      response.writeHead(200, { "content-type": "application/json" });
      response.write('{"title":"Public catalog","email":"');
      setTimeout(() => response.end('person@example.com"}'), 120);
      return;
    }
    if (request.url === "/public/session.json") {
      response.writeHead(200, {
        "content-type": "application/json",
        "set-cookie": "session=private; HttpOnly",
      });
      response.end('{"title":"must not persist"}');
      return;
    }
    if (request.url === "/privacy") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><head><title>Privacy</title></head><body><main><h1>Privacy</h1><p>We retain legal notice body text for review.</p></main></body></html>");
      return;
    }
    if (request.url === "/policies/data") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><head><title>Privacy and data policy</title></head><body><main><h1>Privacy policy</h1><p>Observable data policy body must be retained.</p></main></body></html>");
      return;
    }
    if (request.url === "/company/privacy-policy") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><head><title>Privacy Policy</title></head><body><main><h1>Privacy Policy</h1><p>Compound legal policy body is retained.</p></main></body></html>");
      return;
    }
    if (request.url === "/network") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<!doctype html><img src="http://user:pass@${request.headers.host}/credential.png"><script>fetch('/public/data.json'); fetch('/public/session.json')</script>`);
      return;
    }
    if (request.url === "/" || request.url === "/allowed") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<!doctype html><html><head><title>Allowed</title></head><body>
        <main><h1>Allowed</h1><p>Public copy.</p>
          <a href="/allowed">Allowed route</a><a href="/privacy">Privacy</a><a href="/policies/data">Data policy</a><a href="/company/privacy-policy">Company privacy</a><a href="/blocked/page">Blocked route</a>
          <img src="/blocked/secret.png" alt="Blocked asset">
        </main><script>fetch('/public/data.json'); fetch('/public/session.json')</script></body></html>`);
      return;
    }
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-acquisition-"));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(workspace, { recursive: true, force: true });
  });

  const routesDir = path.join(workspace, "routes");
  await runCli("route-crawl.mjs", [
    "--url", origin, "--out", routesDir, "--label", "policy",
    "--max-pages", "6", "--max-depth", "1", "--wait", "0",
  ]);
  const routeMap = JSON.parse(await readFile(path.join(routesDir, "policy-route-map.json"), "utf8"));
  assert.ok(routeMap.skipped.some((item) => item.url.endsWith("/blocked/page") && item.captureStatus === "blocked-by-policy"));
  assert.ok(routeMap.blockedResources.some((item) => item.url.endsWith("/blocked/secret.png")));
  const privacy = routeMap.routes.find((item) => item.url.endsWith("/privacy"));
  assert.match(privacy?.legalText || "", /retain legal notice body text/i);
  const dataPolicy = routeMap.routes.find((item) => item.url.endsWith("/policies/data"));
  assert.match(dataPolicy?.legalText || "", /observable data policy body/i);
  const companyPrivacy = routeMap.routes.find((item) => item.url.endsWith("/company/privacy-policy"));
  assert.match(companyPrivacy?.legalText || "", /compound legal policy body/i);

  const projectDir = path.join(workspace, "project");
  await mkdir(projectDir);
  await runCli("init-clone.mjs", ["--project", projectDir, "--url", origin, "--mode", "faithful-migration"]);
  await runCli("enterprise-inventory.mjs", [
    "--project", projectDir,
    "--routes", path.join(routesDir, "policy-route-map.json"),
  ]);
  const contentInventory = JSON.parse(await readFile(path.join(projectDir, "docs", "web-clone", "content-inventory.json"), "utf8"));
  const privacyItem = contentInventory.items.find((item) => item.url.endsWith("/privacy"));
  assert.match(privacyItem?.legalText || "", /retain legal notice body text/i);
  const dataPolicyItem = contentInventory.items.find((item) => item.url.endsWith("/policies/data"));
  assert.match(dataPolicyItem?.legalText || "", /observable data policy body/i);
  const companyPrivacyItem = contentInventory.items.find((item) => item.url.endsWith("/company/privacy-policy"));
  assert.match(companyPrivacyItem?.legalText || "", /compound legal policy body/i);
  assert.equal(contentInventory.status, "partial");
  assert.equal(contentInventory.items[0].images[0].rights.status, "pending-review");

  const mirrorDir = path.join(workspace, "mirror");
  await runCli("mirror-site.mjs", ["--url", origin, "--out", mirrorDir, "--settle", "0", "--max-ms", "10000"]);
  const mirror = JSON.parse(await readFile(path.join(mirrorDir, "mirror-manifest.json"), "utf8"));
  assert.ok(mirror.blockedByPolicy.some((item) => item.url.endsWith("/blocked/secret.png")));

  const networkDir = path.join(workspace, "network");
  await runCli("network-capture.mjs", [
    "--url", `${origin}/network`, "--out", networkDir, "--label", "public",
    "--wait", "0", "--capture-body-path", "/public/*",
  ]);
  const network = JSON.parse(await readFile(path.join(networkDir, "public-network.json"), "utf8"));
  const responseEvidence = network.responses.find((item) => item.url.includes("/public/data.json"));
  assert.ok(responseEvidence?.fixture, JSON.stringify(network.responses));
  const fixture = await readFile(path.join(networkDir, responseEvidence.fixture), "utf8");
  assert.match(fixture, /\[REDACTED\]/);
  assert.doesNotMatch(fixture, /Public catalog/);
  assert.doesNotMatch(fixture, /person@example\.com/);
  const sessionEvidence = network.responses.find((item) => item.url.includes("/public/session.json"));
  assert.equal(sessionEvidence?.fixture, "");
  assert.match(sessionEvidence?.error || "", /authenticated|session/i);

  assert.equal(requests.some((url) => url.startsWith("/credential.png")), false, JSON.stringify(requests));
  assert.ok(network.blockedByPolicy.length === 0 || network.blockedByPolicy.some((item) => /credential-bearing/i.test(item.reason)), JSON.stringify(network.blockedByPolicy));

  assert.equal(requests.some((url) => url.startsWith("/blocked")), false, JSON.stringify(requests));
});
