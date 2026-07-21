import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { classifyPageType, templateFamily, buildTemplateMap } from "../../scripts/lib/enterprise.mjs";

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
