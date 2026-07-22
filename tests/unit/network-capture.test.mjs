import test from "node:test";
import assert from "node:assert/strict";
import {
  bodyCapturePolicy,
  credentialUrlPolicy,
  redactHeaders,
  sanitizeUrl,
  sanitizeFixtureBody,
  safeRequestEvidence,
} from "../../scripts/network-capture.mjs";

test("redacts credential and session headers regardless of naming variants", () => {
  const redacted = redactHeaders({
    authorization: "Bearer secret-token",
    "proxy-authorization": "Basic c2VjcmV0",
    cookie: "session=private",
    "set-cookie": "session=private",
    "x-csrf-token": "csrf-secret",
    "x-xsrf-token": "xsrf-secret",
    "x-api-key": "api-secret",
    "client-credential": "client-secret",
    xApiKey: "camel-api-secret",
    xCsrfToken: "camel-csrf-secret",
    sessionToken: "camel-session-secret",
    accept: "application/json",
  });

  assert.equal(redacted.accept, "application/json");
  for (const [name, value] of Object.entries(redacted)) {
    if (name !== "accept") assert.equal(value, "[REDACTED]", name);
  }
  assert.doesNotMatch(JSON.stringify(redacted), /secret-token|private|csrf-secret|api-secret|camel-session-secret/);
});

test("request evidence omits bodies by default and redacts headers", () => {
  const evidence = safeRequestEvidence({
    url: () => "https://example.test/public/contact?token=secret-token&email=person%40example.com",
    method: () => "POST",
    resourceType: () => "fetch",
    headers: () => ({
      cookie: "session=abc",
      authorization: "Bearer abc",
      referer: "https://example.test/form?signature=signed-secret&phone=13800138000",
    }),
    postData: () => "email=person@example.com&phone=13800138000&password=hunter2",
  });

  assert.equal("postData" in evidence, false);
  assert.equal(evidence.headers.cookie, "[REDACTED]");
  assert.doesNotMatch(JSON.stringify(evidence), /secret-token|person(?:@|%40)example\.com|signed-secret|13800138000|hunter2|Bearer abc/);
  assert.match(evidence.url, /token=/);
});

test("body capture requires explicit same-origin public path policy and rejects sessions", () => {
  const base = {
    enabled: true,
    targetUrl: "https://example.test/",
    url: "https://example.test/public/catalog.json",
    patterns: ["/public/*"],
    contentType: "application/json",
    bytes: 120,
    maxBytes: 1000,
    requestHeaders: {},
    responseHeaders: {},
  };

  assert.equal(bodyCapturePolicy({ ...base, enabled: false }).allowed, false);
  assert.equal(bodyCapturePolicy(base).allowed, true);
  assert.match(bodyCapturePolicy({ ...base, url: "https://api.example.test/public/catalog.json" }).reason, /same-origin/i);
  assert.match(bodyCapturePolicy({ ...base, url: "https://example.test/private/catalog.json" }).reason, /declared/i);
  assert.match(bodyCapturePolicy({ ...base, contentType: "application/octet-stream" }).reason, /content type/i);
  assert.match(bodyCapturePolicy({ ...base, bytes: 1001 }).reason, /size/i);
  assert.match(bodyCapturePolicy({ ...base, requestHeaders: { cookie: "session=abc" } }).reason, /authenticated|session/i);
  assert.match(bodyCapturePolicy({ ...base, responseHeaders: { "set-cookie": "session=abc" } }).reason, /authenticated|session/i);
  assert.match(bodyCapturePolicy({ ...base, url: "https://user:pass@example.test/public/catalog.json" }).reason, /credential|authenticated/i);
});

test("sanitizes JSON, form, email, phone, password, token, and private API response fields", () => {
  const json = sanitizeFixtureBody(JSON.stringify({
    title: "Catalog",
    name: "Alice Example",
    address: "1 Private Street",
    email: "person@example.com",
    phone: "+86 138 0013 8000",
    password: "hunter2",
    profile: { accessToken: "bearer-private", privateApiKey: "api-private" },
  }), "application/json");
  const form = sanitizeFixtureBody(
    "name=Alice&email=person%40example.com&phone=13800138000&password=hunter2&csrf_token=private",
    "application/x-www-form-urlencoded",
  );

  assert.equal(json.safe, true);
  assert.equal(JSON.parse(json.text).title, "[REDACTED]");
  assert.doesNotMatch(json.text, /Catalog|Alice Example|Private Street|person@example\.com|138 0013 8000|hunter2|bearer-private|api-private/);
  assert.equal(form.safe, true);
  assert.doesNotMatch(form.text, /person%40example\.com|13800138000|hunter2|private/);
  assert.equal(sanitizeFixtureBody("query { customer { email } }", "application/graphql").safe, false);
  assert.equal(sanitizeFixtureBody("Alice lives at 1 Private Street", "text/plain").safe, false);
});

test("redacts URL-bearing headers and nested URL or free-text PII fields", () => {
  const headers = redactHeaders({
    link: '<https://example.test/api?signature=signed-secret>; rel="next", </api?token=relative-secret>; rel="alternate"',
    refresh: "0; url=/next?token=relative-token",
    "x-original-url": "/internal?token=original-secret&email=person@example.com",
    "x-rewrite-url": "https://example.test/rewrite?signature=rewrite-secret",
    "x-forwarded-target": "https://example.test/forward?token=forward-secret",
  });
  const json = sanitizeFixtureBody(JSON.stringify({
    url: "https://example.test/public?token=private-token&email=person@example.com",
    nested: { href: "https://example.test/next?signature=signed-secret" },
    description: "Ada Lovelace lives at 123 Private Street",
    summary: "zhangwei lives at a lower case address",
    content: "张伟住在北京市海淀区",
  }), "application/json");

  assert.doesNotMatch(JSON.stringify(headers), /signed-secret|relative-secret|relative-token|original-secret|rewrite-secret|forward-secret|person@example\.com/);
  assert.equal(json.safe, true);
  assert.doesNotMatch(json.text, /private-token|person@example\.com|signed-secret|Ada Lovelace|Private Street|zhangwei|张伟|北京市/);
});

test("scans compound header values for URL tokens while preserving opaque metadata", () => {
  const headers = redactHeaders({
    "content-security-policy": "default-src 'self'; report-uri /csp/report?token=csp-secret; report-to https://example.test/report?email=person@example.com",
    "content-security-policy-report-only": "report-uri=https://example.test/csp?signature=report-secret; note=<build-123>",
    "x-mixed": "audit /relative?token=relative-secret then <build-123>",
  });

  assert.doesNotMatch(JSON.stringify(headers), /csp-secret|report-secret|relative-secret|person@example\.com/);
  assert.match(headers["content-security-policy-report-only"], /<build-123>/);
  assert.match(headers["x-mixed"], /<build-123>/);
});

test("fails closed for encoded URL delimiters and preserves compound header punctuation", () => {
  const values = [
    "https://example.test/report%3Ftoken%3Dsingle-secret",
    "/report%23email%3Dperson%40example.com",
    "https://example.test/report%253Fsignature%253Ddouble-secret",
    "/report%2523token%253Ddouble-token",
  ];
  for (const value of values) assert.equal(sanitizeUrl(value), "[REDACTED]", value);

  const headers = redactHeaders({
    "content-security-policy": "report-uri https://example.test/csp%3Ftoken%3Dcsp-secret); report-to /report%2523email%253Dperson%2540example.com, next",
  });

  assert.doesNotMatch(JSON.stringify(headers), /csp-secret|person(?:%2540|@)example\.com/);
  assert.match(headers["content-security-policy"], /\[REDACTED\]\);/);
  assert.match(headers["content-security-policy"], /\[REDACTED\], next/);
});

test("fails closed for arbitrary nested URL encoding and retains scheme-relative hosts", () => {
  const nested = [
    "https://example.test/report%25253Ftoken%25253Dtriple-secret",
    "/report%25252523email%2525253Dperson%25252540example.com",
    "https://example.test/%25252540person",
    "https://example.test/%25ambiguous",
  ];
  for (const value of nested) assert.equal(sanitizeUrl(value), "[REDACTED]", value);

  const headers = redactHeaders({
    "content-security-policy": "report-uri /report%25253Ftoken%25253Dheader-secret; report-to https://example.test/%25252540person",
  });
  assert.doesNotMatch(JSON.stringify(headers), /header-secret|person/);
  assert.equal(sanitizeUrl("//cdn.example.test/assets/app.js?token=cdn-secret"), "//cdn.example.test/assets/app.js?token=%5BREDACTED%5D");
  assert.equal(sanitizeUrl("/report%u003Ftoken=unicode-secret"), "[REDACTED]");
  assert.equal(sanitizeUrl("/report%U003fToken=mixed-secret"), "[REDACTED]");
});

test("permits empty identifier arrays as structured machine data", () => {
  const fixture = sanitizeFixtureBody(JSON.stringify({ tags: [], categories: [] }), "application/json");
  assert.deepEqual(JSON.parse(fixture.text), { tags: [], categories: [] });
});

test("redacts null and non-string URL schema values instead of coercing them to a path", () => {
  const fixture = sanitizeFixtureBody(JSON.stringify({ url: null, href: 42, src: false }), "application/json");
  const value = JSON.parse(fixture.text);

  assert.deepEqual(value, { url: "[REDACTED]", href: "[REDACTED]", src: "[REDACTED]" });
  assert.doesNotMatch(fixture.text, /\"\/\"/);
});

test("only permits schema-valid machine scalar fixture values", () => {
  const json = sanitizeFixtureBody(JSON.stringify({
    id: "item-42", category: "enterprise", tags: ["b2b", "ops:core"], count: 2, published: "2026-07-22T10:30:00Z",
    categoryLeak: "not a schema field", category: "张伟", tags: ["valid", "销售团队"], locale: "zh cn", status: "approved by Alice", countText: "2", page: "three", published: "today",
  }), "application/json");
  const form = sanitizeFixtureBody("category=sales%20team&tag=%E9%94%80%E5%94%AE%E5%9B%A2%E9%98%9F&count=2&page=three", "application/x-www-form-urlencoded");
  const value = JSON.parse(json.text);

  assert.equal(value.id, "item-42");
  assert.equal(value.category, "[REDACTED]");
  assert.deepEqual(value.tags, ["valid", "[REDACTED]"]);
  assert.equal(value.count, 2);
  assert.equal(value.published, "[REDACTED]");
  assert.doesNotMatch(form.text, /sales|销售|three/);
});

test("rejects credential-bearing URLs from normal request evidence", () => {
  assert.equal(credentialUrlPolicy("http://user:pass@example.test/private").allowed, false);
  const evidence = safeRequestEvidence({
    url: () => "http://user:pass@example.test/private?token=secret",
    method: () => "GET",
    resourceType: () => "image",
    headers: () => ({}),
  });

  assert.equal(evidence.blocked, true);
  assert.doesNotMatch(JSON.stringify(evidence), /user|pass|secret/);
});
