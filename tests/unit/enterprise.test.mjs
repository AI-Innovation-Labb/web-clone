import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PAGE_TYPE_MATCHERS, classifyPageType, templateFamily, buildContentInventory, buildTemplateMap, isLegalPage } from "../../scripts/lib/enterprise.mjs";

test("classifies common corporate routes", () => {
  assert.equal(classifyPageType({ pathname: "/", title: "Acme" }), "home");
  assert.equal(classifyPageType({ pathname: "/products/widget", title: "Widget" }), "product-detail");
  assert.equal(classifyPageType({ url: "https://x.test/%E4%BA%A7%E5%93%81/a", title: "" }), "product-detail");
  assert.doesNotThrow(() => classifyPageType({ url: "https://x.test/%E4%ZZ/a", title: "" }));
  assert.equal(classifyPageType({ pathname: "/news/launch", title: "Launch" }), "article-detail");
  assert.equal(classifyPageType({ pathname: "/careers", title: "Careers" }), "careers");
  assert.equal(classifyPageType({ pathname: "/contact", title: "Contact" }), "contact");
});

test("groups detail routes into reusable template families", () => {
  assert.equal(templateFamily("product-detail"), "product-detail");
  const map = buildTemplateMap([
    { url: "https://x.test/products/a", pageType: "product-detail", templateFamily: "product-detail" },
    { url: "https://x.test/products/b", pageType: "product-detail", templateFamily: "product-detail" }
  ]);
  assert.equal(map.templates[0].id, "product-detail");
  assert.equal(map.templates[0].routes.length, 2);
});

test("uses observable path segments before localized title and heading keywords", () => {
  assert.equal(classifyPageType({ pathname: "/products", title: "News" }), "product-listing");
  assert.equal(classifyPageType({ pathname: "/about", title: "About Acme" }), "about");
  assert.equal(classifyPageType({ pathname: "/unknown", title: "", h1: ["联系我们"] }), "contact");
  assert.equal(classifyPageType({ pathname: "/unclassified", title: "Acme" }), "unknown");
});

test("classifies every advertised English and Chinese enterprise route family path-first", () => {
  const cases = [
    ["/", "home"], ["/products", "product-listing"], ["/solutions", "product-listing"], ["/products/widget", "product-detail"],
    ["/services", "service-listing"], ["/services/advisory", "service-detail"],
    ["/news", "article-listing"], ["/news/launch", "article-detail"],
    ["/case-studies", "case-study-listing"], ["/case-studies/acme", "case-study-detail"],
    ["/customers", "case-study-listing"], ["/customers/acme", "case-study-detail"],
    ["/investors", "investor"], ["/ir/reports", "investor"],
    ["/careers", "careers"], ["/careers/senior-engineer", "job-detail"],
    ["/industries", "industry-listing"], ["/industries/healthcare", "industry-detail"],
    ["/resources", "resource-listing"], ["/resources/guide", "resource-detail"],
    ["/search", "search"], ["/en", "locale-root"], ["/zh-cn", "locale-root"],
    ["/leadership", "leadership"], ["/locations", "locations"], ["/about", "about"],
    ["/contact", "contact"], ["/privacy", "legal"],
    ["/产品", "product-listing"], ["/产品/组件", "product-detail"],
    ["/服务", "service-listing"], ["/服务/咨询", "service-detail"],
    ["/新闻", "article-listing"], ["/新闻/发布", "article-detail"],
    ["/客户案例", "case-study-listing"], ["/客户案例/甲公司", "case-study-detail"],
    ["/投资者", "investor"], ["/招聘", "careers"], ["/招聘/高级工程师", "job-detail"],
    ["/行业", "industry-listing"], ["/行业/医疗", "industry-detail"],
    ["/资源", "resource-listing"], ["/资源/白皮书", "resource-detail"],
    ["/搜索", "search"], ["/领导团队", "leadership"], ["/办公地点", "locations"],
    ["/关于我们", "about"], ["/联系我们", "contact"], ["/隐私", "legal"],
  ];
  for (const [pathname, expected] of cases) {
    assert.equal(classifyPageType({ pathname, title: "misleading fallback" }), expected, pathname);
    assert.equal(templateFamily(expected), expected, expected);
  }
  assert.equal(classifyPageType({ pathname: "/something-new", title: "Acme" }), "unknown");
});

test("builds a content inventory from observable route fields", async () => {
  const { buildContentInventory } = await import("../../scripts/lib/enterprise.mjs");
  const inventory = buildContentInventory([
    {
      url: "https://x.test/products/a",
      title: "Product A",
      metaDescription: "A product",
      h1: ["Product A"],
      images: [{ src: "https://x.test/a.png", alt: "A" }],
      downloads: ["https://x.test/a.pdf"],
      forms: [{ action: "https://x.test/contact", method: "post", fields: [] }],
    },
  ]);

  assert.equal(inventory.items.length, 1);
  assert.deepEqual(inventory.items[0].downloads, ["https://x.test/a.pdf"]);
  assert.equal(inventory.items[0].images[0].alt, "A");
});

test("content inventory retains copy, media, legal, and rights classification when complete", () => {
  const inventory = buildContentInventory([{
    url: "https://x.test/privacy",
    title: "Privacy",
    h1: ["Privacy"],
    sections: [{ heading: "Use of data", body: "We use data only as described.", sourceEvidence: "capture:privacy:section-1" }],
    bodyCopy: [{ text: "Effective date: 2026-01-01", sourceEvidence: "capture:privacy:body-1" }],
    media: [{ src: "/intro.mp4", type: "video/mp4", caption: "Introduction" }],
    videos: [{ src: "/intro.mp4", transcript: "/intro.txt" }],
    legalText: "Approved privacy notice",
    legalLinks: [{ text: "Terms", href: "/terms" }],
    ownership: "owned",
    reuseDecision: "reuse",
  }]);

  assert.equal(inventory.status, "complete");
  assert.deepEqual(inventory.missingAreas, []);
  assert.equal(inventory.items[0].sections[0].heading, "Use of data");
  assert.equal(inventory.items[0].media[0].type, "video/mp4");
  assert.equal(inventory.items[0].legalText, "Approved privacy notice");
  assert.equal(inventory.items[0].ownership, "owned");
  assert.equal(inventory.items[0].reuseDecision, "reuse");
});

test("content and template inventories are partial when classification or required captures are unresolved", () => {
  const routes = [{
    url: "https://x.test/products/a",
    status: 500,
    inScope: true,
    required: true,
    captureStatus: "failed",
    reason: "HTTP 500",
  }];
  const content = buildContentInventory(routes);
  const templates = buildTemplateMap(routes);

  assert.equal(content.status, "partial");
  assert.deepEqual(content.missingAreas.sort(), ["copy", "media", "ownership-reuse", "required-captures"].sort());
  assert.equal(templates.status, "partial");
});

test("empty and superficially present content inventories remain pending review", () => {
  const empty = buildContentInventory([]);
  const placeholders = buildContentInventory([{
    url: "https://x.test/privacy",
    sections: [],
    bodyCopy: [],
    media: [],
    videos: [],
    legalText: "",
    legalLinks: [],
    images: [{ src: "/logo.png", alt: "Logo" }],
  }]);

  assert.notEqual(empty.status, "complete");
  assert.ok(empty.missingAreas.length > 0);
  assert.notEqual(placeholders.status, "complete");
  assert.ok(placeholders.missingAreas.includes("legal"));
  assert.ok(placeholders.missingAreas.includes("ownership-reuse"));
  assert.equal(placeholders.items[0].images[0].rights.status, "pending-review");
});

test("rights require enumerated reviewed values and legal classification uses observable title or heading", () => {
  const invalidRights = buildContentInventory([{
    url: "https://x.test/policies/data",
    title: "Privacy and data policy",
    h1: ["Privacy policy"],
    sections: [{ body: "Privacy terms body" }],
    bodyCopy: ["Privacy terms body"],
    media: [],
    videos: [],
    legalText: "Privacy terms body",
    contentStatus: { copy: "observed", media: "not-applicable" },
    ownership: "unknown",
    reuseDecision: "reuse",
  }]);

  assert.equal(invalidRights.items[0].pageType, "legal");
  assert.equal(invalidRights.items[0].images.length, 0);
  assert.notEqual(invalidRights.status, "complete");
  assert.ok(invalidRights.missingAreas.includes("ownership-reuse"));
  assert.notEqual(buildTemplateMap([]).status, "complete");
});

test("legal-page predicate recognizes a privacy document without a legal URL token", () => {
  assert.equal(isLegalPage({
    url: "https://x.test/policies/data",
    title: "Privacy and data policy",
    h1: ["Privacy policy"],
  }), true);
});

test("rights follow approved enums and keep not-applicable items non-blocking", () => {
  const ownerships = ["owned", "licensed", "open-license", "third-party-restricted", "unknown", "generated-for-destination"];
  for (const ownership of ownerships) {
    const inventory = buildContentInventory([{
      url: "https://x.test/products/widget", sections: [{ body: "Copy" }], bodyCopy: ["Copy"], images: [{ src: "/widget.png" }],
      contentStatus: { copy: "observed", media: "observed" }, ownership, reuseDecision: "rewrite",
    }]);
    assert.equal(inventory.items[0].images[0].rights.status, ownership === "unknown" ? "pending-review" : "reviewed", ownership);
  }
  for (const reuseDecision of ["reuse", "rewrite", "replace", "omit", "pending-user-input"]) {
    const inventory = buildContentInventory([{
      url: "https://x.test/products/widget", sections: [{ body: "Copy" }], bodyCopy: ["Copy"], images: [{ src: "/widget.png" }],
      contentStatus: { copy: "observed", media: "observed" }, ownership: "owned", reuseDecision,
    }]);
    assert.equal(inventory.items[0].images[0].rights.status, reuseDecision === "pending-user-input" ? "pending-review" : "reviewed", reuseDecision);
  }
  const notApplicable = buildContentInventory([{
    url: "https://x.test/products/widget", sections: [{ body: "Copy", sourceEvidence: "capture:section-1" }], bodyCopy: [{ text: "Copy", sourceEvidence: "capture:body-1" }],
    images: [{ src: "/external.png", rights: { status: "not-applicable", applicability: "not-applicable", provenance: "/external.png" } }],
    contentStatus: { copy: "observed", media: "observed" }, ownership: "owned", reuseDecision: "rewrite",
  }]);
  assert.equal(notApplicable.items[0].images[0].rights.status, "not-applicable");
  assert.equal(notApplicable.status, "complete");
  for (const legacy of [["third-party", "rewrite"], ["owned", "remove"]]) {
    const inventory = buildContentInventory([{
      url: "https://x.test/products/widget", sections: [{ body: "Copy" }], bodyCopy: ["Copy"], images: [{ src: "/widget.png" }],
      contentStatus: { copy: "observed", media: "observed" }, ownership: legacy[0], reuseDecision: legacy[1],
    }]);
    assert.notEqual(inventory.status, "complete");
  }
});

test("explicit reviewed items can complete without route defaults", () => {
  const rights = (provenance) => ({ status: "reviewed", ownership: "licensed", reuseDecision: "rewrite", provenance, applicability: "applicable" });
  const inventory = buildContentInventory([{
    url: "https://x.test/products/widget",
    sections: [{ body: "Copy", rights: rights("capture:section-1") }], bodyCopy: [{ text: "Copy", rights: rights("capture:body-1") }],
    images: [{ src: "/widget.png", rights: rights("asset:widget-image") }], media: [{ src: "/demo.mp4", rights: rights("asset:demo-video") }],
    downloads: [{ url: "/guide.pdf", rights: rights("asset:guide-download") }], legalLinks: [{ href: "/terms", rights: rights("capture:terms-link") }],
    contentStatus: { copy: "observed", media: "observed" },
  }]);

  assert.equal(inventory.status, "complete");
});

test("reviewed rights require item-specific provenance and only builder-created route content uses a route URL", () => {
  const reviewed = { status: "reviewed", ownership: "owned", reuseDecision: "reuse", applicability: "applicable" };
  const base = {
    url: "https://x.test/products/widget",
    contentStatus: { copy: "observed", media: "observed" },
    sections: [{ body: "Copy", rights: reviewed }],
    bodyCopy: [{ text: "Body", rights: reviewed }],
    images: [{ alt: "Product", rights: reviewed }],
    media: [{ type: "video/mp4", rights: reviewed }],
    downloads: [{ name: "Guide", rights: reviewed }],
  };
  const missing = buildContentInventory([base]);

  assert.notEqual(missing.status, "complete");
  assert.ok(missing.missingAreas.includes("ownership-reuse"));
  assert.equal(missing.items[0].sections[0].rights.status, "pending-review");
  assert.equal(missing.items[0].images[0].rights.status, "pending-review");

  const kindSpoof = buildContentInventory([{
    ...base,
    sections: [{ kind: "route-content", body: "Copy", rights: reviewed }],
    bodyCopy: [{ kind: "route-content", text: "Body", rights: reviewed }],
    images: [{ src: "/widget.png", rights: { ...reviewed, provenance: "/products/widget" } }],
    media: [{ src: "/demo.mp4", rights: { ...reviewed, provenance: "asset:demo" } }],
    downloads: [{ url: "/guide.pdf", rights: { ...reviewed, provenance: "asset:guide" } }],
  }]);
  assert.notEqual(kindSpoof.status, "complete");
  assert.equal(kindSpoof.items[0].sections[0].rights.status, "pending-review");
  assert.equal(kindSpoof.items[0].images[0].rights.status, "pending-review");

  const syntheticRouteContent = buildContentInventory([{
    url: "https://x.test/policies/data",
    h1: ["Privacy Policy"],
    legalText: "Privacy Policy",
    legalRights: reviewed,
    contentStatus: { copy: "not-applicable", media: "not-applicable" },
  }]);
  assert.equal(syntheticRouteContent.status, "complete");
  assert.equal(syntheticRouteContent.items[0].routeContentItems[0].kind, "route-content");
  assert.equal(syntheticRouteContent.items[0].routeContentItems[0].rights.provenance, "https://x.test/policies/data");
  assert.equal("legalTextItems" in syntheticRouteContent.items[0], false);

  for (const provenance of [
    "https://x.test:443/products/widget/?audit=1#copy",
    "/products/widget/?audit=1#copy",
    "/products/%77idget",
    "/products/%2577idget",
  ]) {
    const equivalentRoute = buildContentInventory([{
      ...base,
      sections: [{ body: "Copy", sourceEvidence: "capture:section-1", rights: reviewed }],
      bodyCopy: [{ text: "Body", sourceEvidence: "capture:body-1", rights: reviewed }],
      images: [{ src: "/widget.png", rights: { ...reviewed, provenance } }],
      media: [{ src: "/demo.mp4", rights: { ...reviewed, provenance: "asset:demo" } }],
      downloads: [{ url: "/guide.pdf", rights: { ...reviewed, provenance: "asset:guide" } }],
    }]);
    assert.equal(equivalentRoute.items[0].images[0].rights.status, "pending-review", provenance);
  }
  const malformed = buildContentInventory([{
    ...base,
    sections: [{ body: "Copy", sourceEvidence: "capture:section-1", rights: reviewed }],
    bodyCopy: [{ text: "Body", sourceEvidence: "capture:body-1", rights: reviewed }],
    images: [{ src: "/widget.png", rights: { ...reviewed, provenance: "/products/%ZZwidget" } }],
    media: [{ src: "/demo.mp4", rights: { ...reviewed, provenance: "asset:demo" } }],
    downloads: [{ url: "/guide.pdf", rights: { ...reviewed, provenance: "asset:guide" } }],
  }]);
  assert.equal(malformed.items[0].images[0].rights.status, "pending-review");

  const nonLegalText = buildContentInventory([{
    url: "https://x.test/products/widget", pageType: "legal", legalText: "Privacy Policy", legalRights: reviewed,
    contentStatus: { copy: "not-applicable", media: "not-applicable" },
  }]);
  assert.notEqual(nonLegalText.status, "complete");
  assert.equal(nonLegalText.items[0].routeContentItems.length, 0);
});

test("legal priority recognizes compound policies before company pages without broad title matching", () => {
  assert.equal(classifyPageType({ pathname: "/company/privacy-policy", title: "Privacy Policy", h1: ["Privacy Policy"] }), "legal");
  assert.equal(classifyPageType({ pathname: "/company", title: "Privacy controls for products", h1: ["Product controls"] }), "about");
  for (const pathname of ["/blog/privacy-policy-guide", "/products/cookie-policy", "/products/terms"]) {
    assert.notEqual(classifyPageType({ pathname, title: "Product guide", h1: ["Product guide"] }), "legal", pathname);
  }
  assert.equal(isLegalPage({ pathname: "/blog/privacy-policy-guide", title: "Privacy Policy", h1: ["Privacy Policy"] }), false);
  assert.equal(isLegalPage({ pathname: "/products/cookie-policy", title: "Cookie Policy", h1: ["Cookie Policy"] }), false);
  assert.equal(isLegalPage({ pathname: "/company/privacy-policy", title: "Privacy Policy", h1: ["Privacy Policy"] }), true);
  assert.equal(isLegalPage({ pathname: "/policies/data", title: "Not a policy", h1: ["Privacy Policy"] }), true);
  for (const pathname of ["/resources/privacy-policy", "/insights/privacy-policy", "/articles/terms", "/solutions/privacy-policy", "/case-studies/privacy-policy", "/careers/terms"]) {
    assert.equal(isLegalPage({ pathname, title: "Privacy Policy", h1: ["Privacy Policy"] }), false, pathname);
  }
  assert.equal(isLegalPage({ pathname: "/en/company/privacy-policy", title: "Privacy Policy" }), true);
  assert.equal(isLegalPage({ pathname: "/privacy-policy", title: "Privacy Policy" }), true);
  for (const pathname of ["/资源/隐私政策", "/产品/隐私政策", "/博客/隐私政策"]) {
    assert.equal(isLegalPage({ pathname, title: "Privacy Policy", h1: ["Privacy Policy"] }), false, pathname);
  }
  assert.equal(isLegalPage({ pathname: "/隐私政策" }), true);
  assert.equal(isLegalPage({ pathname: "/zh-cn/隐私政策" }), true);
  assert.equal(isLegalPage({ pathname: "/公司/隐私政策" }), true);
  for (const [name, matcher] of Object.entries(PAGE_TYPE_MATCHERS)) {
    if (name === "legal" || name === "about") continue;
    for (const segment of matcher.pathSegments) {
      assert.equal(isLegalPage({ pathname: `/${segment}/privacy-policy`, title: "Privacy Policy" }), false, segment);
    }
  }
});

test("a pending per-item rights record prevents a reviewed aggregate", () => {
  const inventory = buildContentInventory([{
    url: "https://x.test/products/widget",
    sections: [{ body: "Public product copy" }],
    bodyCopy: ["Public product copy"],
    media: [],
    videos: [],
    images: [{ src: "/widget.png", rights: { status: "pending-review", provenance: "/widget.png", applicability: "applicable" } }],
    contentStatus: { copy: "observed", media: "observed" },
    ownership: "owned",
    reuseDecision: "reuse",
  }]);

  assert.notEqual(inventory.status, "complete");
  assert.equal(inventory.items[0].images[0].rights.status, "pending-review");
});

test("enterprise inventory CLI does not mark empty aggregates complete", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-enterprise-empty-"));
  const sourceRouteMap = path.join(projectDir, "source-routes.json");
  fs.writeFileSync(sourceRouteMap, JSON.stringify({ label: "source", url: "https://x.test", routes: [], failed: [], skipped: [] }));
  try {
    const result = spawnSync(process.execPath, ["scripts/enterprise-inventory.mjs", "--project", projectDir, "--routes", sourceRouteMap], { cwd: process.cwd(), encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const root = path.join(projectDir, "docs", "web-clone");
    for (const name of ["site-inventory.json", "route-map.json", "template-map.json", "content-inventory.json"]) {
      assert.notEqual(JSON.parse(fs.readFileSync(path.join(root, name), "utf8")).status, "complete", name);
    }
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("enterprise inventory CLI enriches routes and retains skipped records", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-enterprise-"));
  const sourceRouteMap = path.join(projectDir, "source-routes.json");
  const reconFile = path.join(projectDir, "recon.json");
  fs.writeFileSync(sourceRouteMap, JSON.stringify({
    label: "original",
    url: "https://x.test",
    routes: [{
      url: "https://x.test/products/a",
      title: "Product A",
      lang: "en-US",
      h1: ["Product A"],
      status: 200,
      canonical: "",
      robots: "index,follow",
      openGraph: {},
      structuredDataTypes: [],
      forms: [],
      images: [],
      downloads: [],
    }],
    skipped: [{ url: "https://x.test/private", reason: "403" }],
  }, null, 2));
  fs.writeFileSync(reconFile, JSON.stringify({
    captures: [{ signals: {
      href: "https://x.test/products/a",
      canonical: "https://x.test/products/a/",
      openGraph: { "og:title": "Product A" },
      structuredDataTypes: ["Product"],
    } }],
  }, null, 2));

  try {
    const result = spawnSync(
      process.execPath,
      ["scripts/enterprise-inventory.mjs", "--project", projectDir, "--routes", sourceRouteMap, "--recon", reconFile],
      { cwd: process.cwd(), encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);

    const artifactRoot = path.join(projectDir, "docs", "web-clone");
    const routeMap = JSON.parse(fs.readFileSync(path.join(artifactRoot, "route-map.json"), "utf8"));
    const templateMap = JSON.parse(fs.readFileSync(path.join(artifactRoot, "template-map.json"), "utf8"));
    const contentInventory = JSON.parse(fs.readFileSync(path.join(artifactRoot, "content-inventory.json"), "utf8"));
    assert.equal(routeMap.routes[0].pageType, "product-detail");
    assert.equal(routeMap.routes[0].locale, "en-US");
    assert.equal(routeMap.routes[0].canonical, "https://x.test/products/a/");
    assert.equal(routeMap.routes[0].openGraph["og:title"], "Product A");
    assert.equal(routeMap.skipped[0].url, "https://x.test/private");
    assert.equal(templateMap.templates[0].routes.length, 1);
    assert.equal(contentInventory.items[0].url, "https://x.test/products/a");
    assert.equal(fs.existsSync(path.join(artifactRoot, "site-inventory.json")), true);
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("enterprise inventory CLI retains failed routes and propagates partial aggregate statuses", () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "web-clone-enterprise-failed-"));
  const sourceRouteMap = path.join(projectDir, "source-routes.json");
  const failedRoute = {
    url: "https://x.test/careers/senior-engineer",
    status: 500,
    captureStatus: "failed",
    reason: "HTTP 500",
    attemptCount: 2,
    retryResult: { attempt: 2, status: 500, captureStatus: "failed", reason: "HTTP 500" },
    inScope: true,
    required: true,
  };
  fs.writeFileSync(sourceRouteMap, JSON.stringify({
    status: "partial",
    label: "original",
    url: "https://x.test",
    routes: [failedRoute],
    failed: [failedRoute],
    skipped: [],
  }));

  try {
    const result = spawnSync(process.execPath, [
      "scripts/enterprise-inventory.mjs", "--project", projectDir, "--routes", sourceRouteMap,
    ], { cwd: process.cwd(), encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const root = path.join(projectDir, "docs", "web-clone");
    for (const name of ["site-inventory.json", "route-map.json", "template-map.json", "content-inventory.json"]) {
      const artifact = JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
      assert.notEqual(artifact.status, "complete", name);
    }
    const routeMap = JSON.parse(fs.readFileSync(path.join(root, "route-map.json"), "utf8"));
    assert.equal(routeMap.routes[0].inScope, true);
    assert.equal(routeMap.routes[0].captureStatus, "failed");
    assert.equal(routeMap.failed[0].attemptCount, 2);
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});
