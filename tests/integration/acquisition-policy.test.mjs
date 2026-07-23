import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import http from "node:http";
import { access, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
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
    const pathname = new URL(request.url || "/", "http://fixture.invalid").pathname;
    if (pathname === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("User-agent: web-clone-skill\nAllow: /\nDisallow: /blocked\n");
      return;
    }
    if (pathname === "/public/data.json") {
      response.writeHead(200, { "content-type": "application/json" });
      response.write('{"title":"Public catalog","email":"');
      setTimeout(() => response.end('person@example.com"}'), 120);
      return;
    }
    if (pathname === "/public/session.json") {
      response.writeHead(200, {
        "content-type": "application/json",
        "set-cookie": "session=private; HttpOnly",
      });
      response.end('{"title":"must not persist"}');
      return;
    }
    if (pathname === "/privacy") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><head><title>Privacy</title></head><body><main><h1>Privacy</h1><p>We retain legal notice body text for review.</p></main></body></html>");
      return;
    }
    if (pathname === "/policies/data") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><head><title>Privacy and data policy</title></head><body><main><h1>Privacy policy</h1><p>Observable data policy body must be retained.</p></main></body></html>");
      return;
    }
    if (pathname === "/company/privacy-policy") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><head><title>Privacy Policy</title></head><body><main><h1>Privacy Policy</h1><p>Compound legal policy body is retained.</p></main></body></html>");
      return;
    }
    if (pathname === "/network") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<!doctype html><img src="http://user:pass@${request.headers.host}/credential.png"><script>fetch('/public/data.json'); fetch('/public/session.json')</script>`);
      return;
    }
    if (pathname === "/blocked/probe") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><button onclick=\"fetch('/clicked')\">Forbidden action</button>");
      return;
    }
    if (pathname === "/" || pathname === "/allowed") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<!doctype html><html><head><title>Allowed</title></head><body>
        <main><h1>Allowed</h1><p>Public copy.</p>
          <a href="/allowed">Allowed route</a><a href="/privacy">Privacy</a><a href="/policies/data">Data policy</a><a href="/company/privacy-policy">Company privacy</a><a href="/blocked/page">Blocked route</a>
          <img src="/blocked/secret.png" alt="Blocked asset">
        </main><script>fetch('/public/data.json?token=probe-raw-secret'); fetch('/public/session.json')</script></body></html>`);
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

  const blockedProbeDir = path.join(workspace, "blocked-probe");
  const beforeBlockedProbe = requests.length;
  await assert.rejects(
    runCli("interaction-probe.mjs", [
      "--url", `${origin}/blocked/probe`, "--out", blockedProbeDir, "--label", "blocked",
      "--max-hovers", "0", "--max-clicks", "1", "--wait", "0",
    ]),
    (error) => /robots|blocked/i.test(`${error.stderr || ""} ${error.message || ""}`),
  );
  assert.deepEqual(requests.slice(beforeBlockedProbe), ["/robots.txt"]);
  await assert.rejects(access(blockedProbeDir), { code: "ENOENT" });

  const probeDir = path.join(workspace, "probe");
  await runCli("interaction-probe.mjs", [
    "--url", origin, "--out", probeDir, "--label", "safe",
    "--max-hovers", "0", "--max-clicks", "0", "--wait", "0",
  ]);
  const probeText = await readFile(path.join(probeDir, "safe-interactions.json"), "utf8");
  assert.doesNotMatch(probeText, /probe-raw-secret/);
  assert.match(probeText, /token=%5BREDACTED%5D/);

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
  const mirrorText = await readFile(path.join(mirrorDir, "mirror-manifest.json"), "utf8");
  assert.doesNotMatch(mirrorText, /probe-raw-secret/);
  assert.match(mirrorText, /token=%5BREDACTED%5D/);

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

test("subdomain crawling fetches and enforces robots policy for each origin", async (t) => {
  const requests = [];
  const server = http.createServer((request, response) => {
    const host = request.headers.host || "";
    const pathname = new URL(request.url || "/", "http://fixture.invalid").pathname;
    requests.push({ host, pathname });
    if (pathname === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end(host.startsWith("sub.")
        ? "User-agent: web-clone-skill\nDisallow: /blocked\n"
        : "User-agent: web-clone-skill\nAllow: /\n");
      return;
    }
    if (pathname === "/") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(`<!doctype html><a href="http://sub.127.0.0.1.nip.io:${server.address().port}/blocked">Subdomain route</a>`);
      return;
    }
    if (pathname === "/blocked") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><title>Must not load</title>");
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-subdomain-policy-"));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(workspace, { recursive: true, force: true });
  });

  const origin = `http://127.0.0.1.nip.io:${server.address().port}`;
  const routesDir = path.join(workspace, "routes");
  await runCli("route-crawl.mjs", [
    "--url", origin, "--out", routesDir, "--label", "subdomains",
    "--max-pages", "2", "--max-depth", "1", "--wait", "0", "--allow-subdomains",
  ]);
  const routeMap = JSON.parse(await readFile(path.join(routesDir, "subdomains-route-map.json"), "utf8"));

  assert.equal(requests.filter((item) => item.host.startsWith("sub.") && item.pathname === "/robots.txt").length, 1);
  assert.equal(requests.some((item) => item.host.startsWith("sub.") && item.pathname === "/blocked"), false, JSON.stringify(requests));
  assert.ok(routeMap.skipped.some((item) => item.url.includes("sub.127.0.0.1.nip.io") && item.captureStatus === "blocked-by-policy"));
  assert.equal(routeMap.policies.length, 2);
});
