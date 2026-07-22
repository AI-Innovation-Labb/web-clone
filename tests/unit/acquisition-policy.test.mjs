import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fetchRobotsPolicy } from "../../scripts/lib/robots-policy.mjs";
import { captureWithRetry } from "../../scripts/route-crawl.mjs";

async function policyServer(t, robots) {
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url);
    if (request.url === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end(robots);
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>fixture</title>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { origin: `http://127.0.0.1:${server.address().port}`, requests };
}

test("shared robots precheck records an allowed local path", async (t) => {
  const fixture = await policyServer(t, "User-agent: web-clone-skill\nAllow: /public\nDisallow: /private\n");
  const policy = await fetchRobotsPolicy(`${fixture.origin}/public`, { userAgent: "web-clone-skill" });

  assert.equal(policy.allowed, true);
  assert.equal(policy.status, "allowed");
  assert.equal(policy.userAgent, "web-clone-skill");
  assert.equal(policy.httpStatus, 200);
  assert.match(policy.content, /Disallow: \/private/);
});

test("shared robots precheck blocks a disallowed local path", async (t) => {
  const fixture = await policyServer(t, "User-agent: *\nDisallow: /private\n");
  const policy = await fetchRobotsPolicy(`${fixture.origin}/private/report`, { userAgent: "web-clone-skill" });

  assert.equal(policy.allowed, false);
  assert.equal(policy.status, "blocked");
  assert.match(policy.reason, /robots/i);
  assert.deepEqual(fixture.requests, ["/robots.txt"]);
});

test("robots precheck fails closed for HTML and malformed policy responses", async (t) => {
  const htmlServer = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>Login</title>");
  });
  await new Promise((resolve) => htmlServer.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => htmlServer.close(resolve)));
  const origin = `http://127.0.0.1:${htmlServer.address().port}`;
  const html = await fetchRobotsPolicy(`${origin}/public`);

  const malformed = await fetchRobotsPolicy("https://example.test/public", {
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      url: "https://example.test/robots.txt",
      headers: new Headers({ "content-type": "text/plain" }),
      text: async () => "this is not a robots policy",
    }),
  });

  assert.equal(html.allowed, false);
  assert.match(html.reason, /content type|robots/i);
  assert.equal(malformed.allowed, false);
  assert.match(malformed.reason, /malformed|syntax|robots/i);
});

test("route capture retries once and records the retry outcome", async () => {
  let attempts = 0;
  const recovered = await captureWithRetry(async () => {
    attempts += 1;
    return attempts === 1
      ? { ok: false, status: 500, reason: "HTTP 500" }
      : { ok: true, status: 200, value: "captured" };
  });
  const failed = await captureWithRetry(async () => ({ ok: false, status: 503, reason: "HTTP 503" }));

  assert.equal(recovered.captureStatus, "captured");
  assert.equal(recovered.attemptCount, 2);
  assert.deepEqual(recovered.retryResult, { attempt: 2, status: 200, captureStatus: "captured", reason: "" });
  assert.equal(failed.captureStatus, "failed");
  assert.equal(failed.attemptCount, 2);
  assert.equal(failed.status, 503);
  assert.match(failed.reason, /HTTP 503/);
  assert.deepEqual(failed.retryResult, { attempt: 2, status: 503, captureStatus: "failed", reason: "HTTP 503" });
});

test("crawl and mirror both invoke the shared robots precheck before browser launch", () => {
  for (const name of ["route-crawl.mjs", "mirror-site.mjs"]) {
    const source = fs.readFileSync(path.resolve("scripts", name), "utf8");
    assert.match(source, /fetchRobotsPolicy\(/, name);
    assert.ok(source.indexOf("fetchRobotsPolicy(") < source.indexOf("launchChromium("), name);
  }
});

test("robots policy fails closed for prose or a login challenge with fake directives", async () => {
  const response = (content) => new Response(content, {
    status: 200,
    headers: { "content-type": "text/plain" },
  });
  for (const content of [
    "Please sign in before crawling\nUser-agent: *\nAllow: /",
    "Challenge passed\nUser-agent: *\nDisallow:",
  ]) {
    const policy = await fetchRobotsPolicy("https://example.test/public", { fetchImpl: async () => response(content) });
    assert.equal(policy.allowed, false);
    assert.match(policy.reason, /syntax|unsafe|malformed/i);
  }
});
