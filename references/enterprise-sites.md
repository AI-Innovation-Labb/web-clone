# Enterprise Site Reconstruction

## Table of Contents

- [Route taxonomy](#route-taxonomy)
- [Inventory contract](#inventory-contract)
- [Shared shell](#shared-shell)
- [Template-family detection](#template-family-detection)
- [Representative-template-first build](#representative-template-first-build)
- [Localization](#localization)
- [SEO and structured data](#seo-and-structured-data)
- [Forms, downloads, and external services](#forms-downloads-and-external-services)
- [Responsive verification](#responsive-verification)
- [Accessibility verification](#accessibility-verification)
- [Enterprise completion checklist](#enterprise-completion-checklist)

Use this reference for any multi-page corporate, product, service, newsroom, careers, investor, or enterprise marketing site. The unit of work is not “a collection of pages”; it is a shared shell plus reusable template families plus route-specific content.

## Route Taxonomy

Classify from observed paths first, then title and H1 evidence. Do not infer a backend entity or CMS model that is not visible.

| Page type | Typical routes | Template expectation |
|---|---|---|
| Home | `/` | Unique composition on shared shell |
| Company | `/about`, `/company`, `/leadership` | Editorial or profile family |
| Product listing | `/products`, `/solutions` | Filterable/listing family |
| Product detail | `/products/<slug>` | Repeated detail family |
| Service listing | `/services` | Listing family |
| Service detail | `/services/<slug>` | Repeated detail family |
| Industry | `/industries/<slug>` | Landing/detail family |
| Resource listing | `/resources`, `/news`, `/insights` | Listing/search family |
| Article detail | `/news/<slug>`, `/blog/<slug>` | Article family |
| Case study | `/customers/<slug>`, `/case-studies/<slug>` | Evidence/story family |
| Careers | `/careers` | Landing/listing family |
| Job detail | `/careers/<slug>` | Job family or external handoff |
| Investor | `/investors`, `/ir/*` | Data/download family |
| Contact | `/contact`, `/locations` | Form/location family |
| Legal | `/privacy`, `/terms`, `/legal/*` | Legal text family |
| Search | `/search` | Query/result/empty/error states |
| Locale root | `/en`, `/zh-cn`, `/de` | Locale shell, not a page type |

Record unknown routes as `unknown`; do not force them into a family. Record redirects, errors, inaccessible pages, and skipped routes rather than dropping them.

## Inventory Contract

For every discovered route, retain:

```json
{
  "url": "https://example.com/products/widget",
  "status": 200,
  "canonical": "https://example.com/products/widget",
  "pageType": "product-detail",
  "templateFamily": "product-detail",
  "locale": "en",
  "inScope": true,
  "robots": "index,follow",
  "structuredDataTypes": ["Product", "BreadcrumbList"],
  "forms": [],
  "images": [],
  "downloads": [],
  "captureStatus": "captured"
}
```

Keep crawl evidence separate from implementation status. A route may be captured successfully yet intentionally remain out of scope.

## Shared Shell

Extract the shell before page templates:

1. Utility bar, announcement region, and locale selector.
2. Header, desktop navigation, mega menus, mobile menu, search, and primary CTA.
3. Breadcrumb behavior and route-title conventions.
4. Global grid, content widths, gutters, section spacing, and breakpoints.
5. Footer columns, legal links, social links, newsletter form, and region switcher.
6. Cookie/consent UI only when it remains relevant to the destination deployment.
7. Global metadata, icons, fonts, focus styles, motion rules, and reduced-motion behavior.

Observe shell variants. Transparent-over-hero, sticky, condensed-on-scroll, dark, and locale-specific headers are states of the shell, not separate ad hoc components.

Store exact measured tokens with evidence in `design-tokens.json`. Store shell membership and route families in `template-map.json`.

## Template-Family Detection

Group routes only when their structure and behavior repeat. Compare:

- landmark order and section sequence;
- header and hero composition;
- content fields and optional blocks;
- sidebar, breadcrumb, and related-content placement;
- listing cards, filters, pagination, and search states;
- metadata and structured-data type;
- responsive transformations;
- interactions and external integrations.

Do not group routes solely because their URLs share a prefix. Conversely, do not duplicate templates because copy or imagery differs.

A template record should identify:

```json
{
  "family": "article-detail",
  "representativeRoute": "/news/launch",
  "routes": ["/news/launch", "/news/update"],
  "sharedSections": ["breadcrumb", "article-header", "article-body"],
  "optionalSections": ["download", "related-articles"],
  "requiredStates": ["default", "mobile"]
}
```

## Representative-Template-First Build

Build in this sequence:

1. Implement shared fonts, tokens, layout primitives, shell, metadata helpers, and content types.
2. Select one route that exercises the most complete variant of each family.
3. Build that representative route from structured content.
4. Verify it at required viewports and interaction states.
5. Fix the family-level implementation before instantiating sibling routes.
6. Add remaining route data, then verify exceptions and optional sections.

Do not hand-author every route. Repetition belongs in data or CMS-shaped content. Route-specific visual exceptions must be explicit fields or variants, not pathname checks scattered across components.

## Localization

Inventory locale evidence from paths, subdomains, `lang`, `hreflang`, locale selectors, canonical URLs, translated metadata, and navigation labels.

- Preserve the observed locale-routing strategy when faithful migration requires it.
- Define the destination locale strategy before building in branded recreation.
- Keep locale and market distinct; a language may serve multiple regions.
- Record untranslated, source-only, and user-supplied translations explicitly.
- Test text expansion, long words, CJK wrapping, RTL direction when present, and locale-specific media.
- Preserve canonical and `hreflang` relationships only for routes that exist.
- Do not machine-translate legal or regulated claims and present them as approved copy.

## SEO and Structured Data

For every in-scope route, compare:

- document title and meta description;
- canonical URL and robots directive;
- Open Graph and social-card metadata;
- H1 count and heading hierarchy;
- semantic landmarks and internal links;
- JSON-LD types and required visible counterparts;
- sitemap inclusion and locale alternates;
- redirect or trailing-slash behavior when observable.

Generate destination-specific URLs and organization identifiers. In branded recreation, never retain the source organization’s schema IDs, legal name, logo URL, social profiles, or claims.

Structured data must describe visible destination content. Do not copy source JSON-LD blindly or advertise unavailable products, ratings, locations, jobs, events, or breadcrumbs.

## Forms, Downloads, and External Services

Inventory each form’s fields, labels, validation, consent, success, error, loading, and accessibility states. Record the observed destination and whether it is approved for reuse.

| Capability | Default reconstruction treatment |
|---|---|
| Contact/newsletter form | Connect only to a user-supplied endpoint; otherwise mock and label |
| Search | Implement local/static search or approved API; preserve empty/error states |
| Job application | Link to approved ATS or mark external-service dependency |
| Investor download | Reuse only authorized files; preserve filename, size, and type cues |
| Maps | Use approved embed/provider and document privacy/network behavior |
| Video | Use licensed source and capture poster, controls, captions, and fallback |
| Chat, CRM, consent | Omit or replace unless the user approves the destination integration |

Never submit destructive or production forms during probing. Use safe validation interactions. Do not claim backend parity from a visually complete form.

## Responsive Verification

Use source captures at `1440x900`, `768x1024`, and `390x844` by default, plus breakpoint-adjacent widths when behavior changes.

Verify:

- shell transitions and mobile navigation;
- container width, gutters, grid collapse, and section order;
- hero media crop and aspect ratio;
- typography size, line length, wrapping, and overflow;
- table, card, carousel, and filter behavior;
- sticky/fixed elements and safe-area handling;
- forms, touch targets, downloads, and embedded media;
- motion behavior and reduced-motion fallback;
- horizontal overflow and content occlusion.

Record observed behavior, not presumed framework breakpoints. A screenshot at one width does not prove a responsive range.

## Accessibility Verification

Check representative routes and every unique interactive component:

- headings and landmarks;
- keyboard order and visible focus;
- menu, dialog, tabs, accordion, carousel, and disclosure semantics;
- accessible names for links, icons, and controls;
- labels, instructions, validation, and error association for forms;
- alt text or decorative treatment for media;
- contrast and non-color status cues;
- zoom/reflow, text spacing, and mobile overflow;
- captions/transcripts and autoplay controls for media;
- `prefers-reduced-motion` behavior.

Automated checks are a gate, not the whole result. Record manual keyboard and responsive observations in `acceptance-report.md`.

## Enterprise Completion Checklist

- Every discovered route has a visible status and scope decision.
- Every in-scope route maps to a shared shell and template family.
- One representative route per family passed responsive and interaction checks before expansion.
- Locale, canonical, metadata, and schema relationships describe routes that exist.
- Forms, downloads, embeds, and external services have explicit implementation and rights status.
- No destination route retains unapproved source identity, claims, analytics, or production endpoints.
- Accessibility and responsive results cite observable evidence and known gaps.
