# Content and Brand Migration

## Table of Contents

- [Decide authority before acquisition](#decide-authority-before-acquisition)
- [Authority matrix](#authority-matrix)
- [Classify source assets](#classify-source-assets)
- [Brand profile schema](#brand-profile-schema)
- [Content inventory](#content-inventory)
- [Replacement statuses](#replacement-statuses)
- [Tone and claims](#tone-and-claims)
- [CMS-shaped content](#cms-shaped-content)
- [Localization and legal content](#localization-and-legal-content)
- [Residual external services](#residual-external-services)
- [Migration completion checklist](#migration-completion-checklist)

Use this reference whenever copy, brand identity, imagery, downloads, structured content, localization, or external services must be reused, rewritten, replaced, or omitted.

## Decide Authority Before Acquisition

Record one operating mode before downloading assets:

- `faithful-migration`: use only for a company-owned site or explicit authorization. Preserve only the approved scope.
- `branded-recreation`: use for a public reference site. Replace source identity and organization-specific content; implement clean source rather than redistributing compiled bundles.

Public availability does not grant reuse rights. When ownership or license is unclear, inventory the URL and visible role without copying the asset into the project.

## Authority Matrix

Build a decision matrix in `authorization.md` before implementation:

| Material | Faithful migration | Branded recreation | Required evidence |
|---|---|---|---|
| Public copy | Preserve if authorized | Rewrite | Ownership or replacement approval |
| Logo/trademark | Preserve if authorized | Replace | Brand owner approval |
| Photography/video | Reuse only with rights | Replace unless separately licensed | License/source record |
| Fonts | Preserve only if destination use is licensed | Use replacement or licensed font | License and hosting terms |
| Icons/illustrations | Preserve if owned/licensed | Replace or use licensed library | Asset license |
| Public downloadable files | Preserve if authorized and current | Replace/omit | Document owner and validity |
| HTML/CSS/source repo | Reuse per ownership/license | Learn from behavior; rebuild cleanly | Repository/license record |
| Compiled bundles | Mirror only in authorized static migration | Do not redistribute | Authorization and static-mirror decision |
| API responses | Capture only approved public content | Create destination content/fixtures | Data authority and privacy review |
| Analytics/CRM IDs | Remove unless explicitly retained | Always replace/remove | Destination configuration |
| Legal/privacy copy | Preserve only after owner review | Supply destination-approved text | Legal approval |

Record unresolved items as `pending-user-input`. Do not silently substitute guessed rights.

## Classify Source Assets

For each asset, record:

```json
{
  "sourceUrl": "https://example.com/media/hero.jpg",
  "route": "/",
  "role": "home hero",
  "mediaType": "image/jpeg",
  "ownership": "unknown",
  "license": "",
  "sourceEvidence": "network capture entry 42",
  "reuseDecision": "replace",
  "destination": "src/content/home/hero.jpg",
  "status": "pending-user-input"
}
```

Use these ownership classes:

- `owned`: the user or organization owns the material.
- `licensed`: reuse is covered for the destination and use case.
- `open-license`: terms are recorded and compatible.
- `third-party-restricted`: visible but not approved for reuse.
- `unknown`: rights evidence is missing.
- `generated-for-destination`: created specifically for the reconstruction.

Keep source URL, hash when downloaded, license note, destination, and replacement status together. A filename alone is not provenance.

## Brand Profile Schema

Complete `brand-profile.json` before a branded recreation build:

```json
{
  "schemaVersion": 1,
  "status": "ready",
  "organization": {
    "legalName": "Acme Ltd",
    "displayName": "Acme",
    "tagline": "Approved destination tagline",
    "domains": ["acme.example"]
  },
  "voice": {
    "audience": ["enterprise buyers"],
    "tone": ["direct", "credible", "technical"],
    "avoid": ["unsupported superlatives", "source-brand phrasing"]
  },
  "visualIdentity": {
    "logo": { "path": "", "status": "pending-user-input" },
    "colors": {},
    "fonts": [],
    "icons": []
  },
  "claims": [],
  "licensedAssetSources": [],
  "approvals": []
}
```

Do not infer legal names, certifications, customer counts, awards, testimonials, prices, support terms, security claims, or regulatory claims from the reference site.

## Content Inventory

Inventory content by route and semantic field, not as an undifferentiated scrape:

- navigation, utility links, and footer groups;
- title, description, canonical, Open Graph, and schema fields;
- eyebrow, H1, lead, CTA labels and destinations;
- section headings, body copy, lists, stats, and footnotes;
- product/service fields, feature lists, specs, and availability;
- article author, date, taxonomy, body, related content;
- case-study customer, problem, outcome, quote, and evidence;
- form labels, help, consent, errors, and success copy;
- media, captions, transcripts, alt text, and credits;
- downloads, version/date, file type, size, and rights;
- legal text, locale, approval, and effective date.

Attach the source route and observed selector or capture evidence. Keep hidden metadata separate from visible content.

## Replacement Statuses

Every source item receives exactly one status in `content-replacement-map.json`:

| Status | Meaning | Completion condition |
|---|---|---|
| `reuse` | Keep authorized source material | Rights and destination verified |
| `rewrite` | Preserve purpose, write destination copy | Approved copy exists and source identity is removed |
| `replace` | Substitute destination material | Licensed replacement exists and renders correctly |
| `omit` | Deliberately remove | Layout/flow adjusted and rationale recorded |
| `pending-user-input` | Required input is missing | Remains visible as a blocker; never fill with a claim |

An item is not complete because placeholder text exists. Record source, destination, owner, reviewer, evidence, and status.

Recommended record:

```json
{
  "route": "/products/widget",
  "field": "hero.primaryCta",
  "source": { "text": "Book a demo", "href": "/demo" },
  "destination": { "text": "Contact sales", "href": "/contact" },
  "status": "rewrite",
  "evidence": "approved copy sheet row 18"
}
```

## Tone and Claims

Preserve information function, not source phrasing, in branded recreation. Match the destination voice across navigation, headings, body, forms, metadata, errors, and empty states.

- Prefer concrete, supportable language over copied superlatives.
- Preserve product terminology supplied by the user.
- Keep CTA intent consistent with the destination workflow.
- Treat numbers, customer logos, quotes, awards, certifications, and compliance language as claims requiring evidence.
- Rewrite SEO metadata and structured data with the same claim discipline as visible copy.
- Do not use lorem ipsum to conceal missing business decisions; mark the field `pending-user-input`.

## CMS-Shaped Content

Model repeated routes as structured content even when no CMS is in scope. Separate:

1. Shared schema: stable fields consumed by the template.
2. Route instance: copy, media, metadata, and optional section data.
3. Presentation: components and layout variants.
4. Service adapter: optional CMS/API integration owned by the destination.

Example article shape:

```json
{
  "slug": "launch",
  "locale": "en",
  "title": "",
  "summary": "",
  "publishedAt": "",
  "author": {},
  "hero": {},
  "body": [],
  "related": [],
  "seo": {},
  "status": "pending-user-input"
}
```

Do not embed source URLs, analytics IDs, organization names, or presentation-specific markup into content records. Validate optional sections with representative routes before bulk entry.

## Localization and Legal Content

Track each field per locale as `source-approved`, `translated-approved`, `needs-translation`, `omit`, or `not-applicable`.

- Preserve language tags and locale-specific typography.
- Test text expansion and CJK/RTL behavior.
- Keep locale URLs, canonicals, and `hreflang` consistent with routes that exist.
- Do not present machine translation as approved legal, safety, financial, medical, or regulatory content.
- Preserve effective dates, jurisdiction, and document ownership only when authorized and current.
- In branded recreation, source privacy/terms text is never a template to ship under a new legal entity without review.

## Residual External Services

Inventory every original-host or third-party dependency after the build:

| Dependency | Treatment options | Required report detail |
|---|---|---|
| Forms/CRM | Destination endpoint, mock, omit | Submission behavior and data handling |
| Search | Local index, approved API, mock | Coverage and empty/error behavior |
| ATS/jobs | Destination link, static data, omit | Ownership and update responsibility |
| Maps | Approved provider, static fallback | Network/privacy and API-key owner |
| Video/CDN | Licensed self-host, approved embed | Offline behavior and captions |
| Consent/analytics | Destination configuration or omit | IDs, consent, and network requests |
| Chat/support | Destination service or omit | Availability and privacy boundary |
| Auth/account/payment | Out of scope unless explicitly supplied | Mocked/exact status and security boundary |

Run a network audit to catch original-host calls, failed assets, tracking, embedded credentials, and stale third-party URLs. A service that remains online-only must be labeled, tested, and included in the replacement guide.

## Migration Completion Checklist

- The operating mode and authority matrix are complete.
- Every asset has ownership/license evidence or a non-reuse decision.
- `brand-profile.json` is ready before branded recreation implementation.
- Every visible and metadata content item has one replacement status.
- Claims and legal text have destination approval or remain blocked.
- Repeated route content is structured independently from presentation.
- Locale completeness and translation status are explicit.
- External services have approved owners, substitutes, mocks, or omissions.
- No unapproved source identity, analytics ID, API endpoint, or asset remains.
