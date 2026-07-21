# Task 3 Report: Enterprise Route and Content Inventory

## Implemented

- Added `scripts/lib/enterprise.mjs` with the auditable `PAGE_TYPE_MATCHERS` constant, deterministic path-first / title-and-H1-second classification, template-family grouping, template map construction, and observable content inventory construction.
- Added `scripts/enterprise-inventory.mjs`. It reads a route map and optional recon capture, enriches captured and skipped records, and writes `site-inventory.json`, `route-map.json`, `template-map.json`, and `content-inventory.json` through temp files followed by rename.
- Enriched `route-crawl.mjs` and `recon-site.mjs` collection with canonical URLs, locales, robots directives, Open Graph data, JSON-LD types, form structures, image references, and download links.
- Added unit coverage for route classification, detail template grouping, Chinese H1 fallback, content extraction, recon supplementation, artifact generation, and skipped-route retention.

## TDD Evidence

### RED: missing classification module

Command:

```sh
node --test tests/unit/enterprise.test.mjs
```

Relevant failing output before implementation:

```text
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/Users/mikey/Documents/web-clone/scripts/lib/enterprise.mjs'
```

This was expected because the classification module did not exist yet.

### GREEN: initial enterprise behavior

Command:

```sh
node --test tests/unit/enterprise.test.mjs
```

Result: `5` tests passed, `0` failed after implementing the module and CLI.

### RED/GREEN: recon fallback

After adding coverage for a blank crawl canonical supplemented by recon, the focused test failed as expected with actual `""` versus expected `"https://x.test/products/a/"`. The merge was changed to prefer non-empty crawl observations and use recon only to fill gaps.

Command:

```sh
node --test tests/unit/enterprise.test.mjs
```

Result: `5` tests passed, `0` failed.

### RED/GREEN: percent-encoded path segments

Added coverage requiring `https://x.test/%E4%BA%A7%E5%93%81/a` to classify as `product-detail`, plus a malformed-percent regression assertion that classification does not throw.

RED command:

```sh
node --test tests/unit/enterprise.test.mjs
```

Result before implementation: `4` tests passed and `1` failed. The encoded route returned `unknown` instead of the expected `product-detail`.

GREEN commands:

```sh
node --test tests/unit/enterprise.test.mjs
npm test
```

Result after decoding each path segment with a raw-segment fallback: the focused suite passed `5/5`, and the full suite passed `17/17`.

## Verification

```sh
npm test
```

Result: `17` tests passed, `0` failed.

```sh
node --check scripts/lib/enterprise.mjs
node --check scripts/enterprise-inventory.mjs
node --check scripts/route-crawl.mjs
node --check scripts/recon-site.mjs
git diff --check
```

Result: all commands completed successfully.

## Files Changed

- `scripts/lib/enterprise.mjs`
- `scripts/enterprise-inventory.mjs`
- `scripts/route-crawl.mjs`
- `scripts/recon-site.mjs`
- `tests/unit/enterprise.test.mjs`

## Self-Review

- The classifier uses path segments before title/H1 terms and uses only observable information.
- Listing and detail page types map to separate template families.
- Empty crawl observations can be supplemented by recon without overwriting non-empty crawl values.
- Failed/skipped records remain present and gain the normalized inventory fields.
- No design or plan document was changed.

## Concerns

None.
