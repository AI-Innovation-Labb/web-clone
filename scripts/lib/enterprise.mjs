export const PAGE_TYPE_MATCHERS = {
  caseStudy: {
    pathSegments: ["case-study", "case-studies", "customer", "customers", "案例", "客户案例", "客户故事"],
    keywords: ["case study", "case studies", "customer story", "案例", "客户案例", "客户故事"],
    listing: "case-study-listing",
    detail: "case-study-detail",
  },
  investor: {
    pathSegments: ["investor", "investors", "ir", "投资者", "投资者关系"],
    keywords: ["investor", "investors", "investor relations", "投资者", "投资者关系"],
    pageType: "investor",
  },
  leadership: {
    pathSegments: ["leadership", "leaders", "management", "管理团队", "领导团队"],
    keywords: ["leadership", "management team", "管理团队", "领导团队"],
    pageType: "leadership",
  },
  locations: {
    pathSegments: ["location", "locations", "offices", "办公地点", "全球办公室"],
    keywords: ["locations", "offices", "办公地点", "全球办公室"],
    pageType: "locations",
  },
  product: {
    pathSegments: ["product", "products", "solutions", "产品", "产品中心"],
    keywords: ["product", "products", "solutions", "产品", "产品中心"],
    listing: "product-listing",
    detail: "product-detail",
  },
  article: {
    pathSegments: ["news", "blog", "insights", "articles", "新闻", "资讯", "博客"],
    keywords: ["news", "blog", "insights", "article", "新闻", "资讯", "博客"],
    listing: "article-listing",
    detail: "article-detail",
  },
  service: {
    pathSegments: ["service", "services", "服务", "解决方案"],
    keywords: ["service", "services", "服务", "解决方案"],
    listing: "service-listing",
    detail: "service-detail",
  },
  industry: {
    pathSegments: ["industry", "industries", "行业"],
    keywords: ["industry", "industries", "行业"],
    listing: "industry-listing",
    detail: "industry-detail",
  },
  resource: {
    pathSegments: ["resource", "resources", "资源", "资料"],
    keywords: ["resource", "resources", "资源", "资料"],
    listing: "resource-listing",
    detail: "resource-detail",
  },
  careers: {
    pathSegments: ["career", "careers", "jobs", "招聘", "加入我们"],
    keywords: ["career", "careers", "jobs", "招聘", "加入我们"],
    listing: "careers",
    detail: "job-detail",
  },
  search: {
    pathSegments: ["search", "搜索"],
    keywords: ["search", "搜索"],
    pageType: "search",
  },
  contact: {
    pathSegments: ["contact", "联系我们", "联系"],
    keywords: ["contact", "联系我们", "联系"],
    pageType: "contact",
  },
  about: {
    pathSegments: ["about", "company", "about-us", "关于", "关于我们"],
    keywords: ["about", "company", "关于", "关于我们"],
    pageType: "about",
  },
  legal: {
    pathSegments: ["privacy", "terms", "legal", "隐私", "条款"],
    keywords: ["privacy", "terms", "legal", "隐私", "条款"],
    pageType: "legal",
  },
};

const FAMILY_BY_PAGE_TYPE = {
  "product-listing": "product-listing",
  "product-detail": "product-detail",
  "article-listing": "article-listing",
  "article-detail": "article-detail",
  "service-listing": "service-listing",
  "service-detail": "service-detail",
  "case-study-listing": "case-study-listing",
  "case-study-detail": "case-study-detail",
  investor: "investor",
  "industry-listing": "industry-listing",
  "industry-detail": "industry-detail",
  "resource-listing": "resource-listing",
  "resource-detail": "resource-detail",
  careers: "careers",
  "job-detail": "job-detail",
  search: "search",
  "locale-root": "locale-root",
  leadership: "leadership",
  locations: "locations",
  contact: "contact",
  about: "about",
  legal: "legal",
  home: "home",
  unknown: "unknown",
};

const REVIEWED_OWNERSHIP = new Set(["owned", "licensed", "open-license", "third-party-restricted", "generated-for-destination"]);
const REVIEWED_REUSE = new Set(["reuse", "rewrite", "replace", "omit"]);
const RIGHTS_STATUS = new Set(["reviewed", "pending-review", "not-applicable"]);
const LEGAL_PATH_SEGMENTS = new Set(["privacy", "privacy-policy", "terms", "terms-of-service", "terms-and-conditions", "legal", "cookie-policy", "cookies", "隐私", "隐私政策", "服务条款", "使用条款", "法律声明"]);
const LEGAL_DOCUMENT_TEXT = new Set(["privacy policy", "terms of service", "terms and conditions", "cookie policy", "legal notice", "隐私政策", "服务条款", "使用条款", "法律声明"]);
const CONTENT_FAMILY_CONTEXT = new Set(["product", "article", "service", "resource", "industry", "caseStudy", "careers"]
  .flatMap((name) => PAGE_TYPE_MATCHERS[name].pathSegments));
const DOCUMENT_CONTEXT = new Set(["policy", "policies", "legal", "company", "about", "about-us", "公司"]);

function routePathname(route) {
  if (route?.pathname) return String(route.pathname);
  try {
    return new URL(route?.url || "", "https://inventory.invalid").pathname;
  } catch {
    return "";
  }
}

function normalizedSegments(pathname) {
  return pathname.split("/").filter(Boolean).map((segment) => {
    try {
      return decodeURIComponent(segment).toLowerCase();
    } catch {
      return segment.toLowerCase();
    }
  });
}

function matchesSegment(segments, terms) {
  return segments.some((segment) => terms.some((term) => segment === term.toLowerCase()));
}

function observedText(route) {
  const headings = Array.isArray(route?.h1) ? route.h1 : [route?.h1];
  return [route?.title, ...headings].filter(Boolean).join(" ").toLowerCase();
}

function matchesText(text, terms) {
  return terms.some((term) => text.includes(term.toLowerCase()));
}

function classifyMatcher(matcher, segments, text, usePath) {
  if (usePath ? matchesSegment(segments, matcher.pathSegments) : matchesText(text, matcher.keywords)) {
    if (matcher.pageType) return matcher.pageType;
    const matchedIndex = usePath
      ? segments.findIndex((segment) => matcher.pathSegments.some((term) => segment === term.toLowerCase()))
      : 0;
    return usePath && matchedIndex < segments.length - 1 ? matcher.detail : matcher.listing;
  }
  return "";
}

export function classifyPageType(route = {}) {
  const pathname = routePathname(route);
  const segments = normalizedSegments(pathname);
  if (segments.length === 0) return "home";
  if (isLegalPage(route)) return "legal";

  for (const matcher of Object.values(PAGE_TYPE_MATCHERS)) {
    const pageType = classifyMatcher(matcher, segments, "", true);
    if (pageType) return pageType;
  }

  if (segments.length === 1 && /^[a-z]{2}(?:-[a-z]{2})?$/.test(segments[0])) return "locale-root";

  const text = observedText(route);
  for (const matcher of Object.values(PAGE_TYPE_MATCHERS)) {
    const pageType = classifyMatcher(matcher, segments, text, false);
    if (pageType) return pageType;
  }
  return "unknown";
}

export function isLegalPage(route = {}) {
  const segments = normalizedSegments(routePathname(route));
  const basename = segments.at(-1) || "";
  if (segments.some((segment) => CONTENT_FAMILY_CONTEXT.has(segment))) return false;
  if (LEGAL_PATH_SEGMENTS.has(basename)) return true;
  if (!segments.some((segment) => DOCUMENT_CONTEXT.has(segment))) return false;
  const headings = Array.isArray(route?.h1) ? route.h1 : [route?.h1];
  return [route?.title, ...headings].filter(Boolean).some((value) => LEGAL_DOCUMENT_TEXT.has(String(value).trim().toLowerCase()));
}

export function templateFamily(pageType) {
  return FAMILY_BY_PAGE_TYPE[pageType] || "unknown";
}

export function buildTemplateMap(routes = []) {
  const templates = new Map();
  for (const route of routes) {
    const pageType = route.pageType || classifyPageType(route);
    const family = route.templateFamily || templateFamily(pageType);
    if (!templates.has(family)) templates.set(family, { id: family, family, pageTypes: [], routes: [] });
    const template = templates.get(family);
    if (!template.pageTypes.includes(pageType)) template.pageTypes.push(pageType);
    template.routes.push(route.url);
  }
  return {
    schemaVersion: 1,
    status: routes.length === 0 ? "pending-review"
      : (routes.some((route) => route.inScope !== false && route.required !== false && route.captureStatus === "failed") ? "partial" : "complete"),
    sharedShell: {},
    templates: [...templates.values()].sort((a, b) => a.family.localeCompare(b.family)),
  };
}

export function buildContentInventory(routes = []) {
  const missing = new Set();
  if (!routes.length) missing.add("routes");
  const canonicalRouteIdentity = (value, routeUrl) => {
    if (!value || !routeUrl) return "";
    if (/%(?![\da-f]{2})/i.test(String(value))) return "";
    try {
      const url = new URL(value, routeUrl);
      const normalizePath = (pathname) => {
        let current = pathname;
        while (true) {
          if (/%(?![\da-f]{2})/i.test(current)) return "";
          const next = current.replace(/%25|%([\da-f]{2})/gi, (match, hex) => {
            if (match.toLowerCase() === "%25") return "%";
            const character = String.fromCharCode(Number.parseInt(hex, 16));
            return /^[a-z0-9\-._~]$/i.test(character) ? character : match.toUpperCase();
          });
          if (next === current) return current;
          current = next;
        }
      };
      url.search = "";
      url.hash = "";
      url.pathname = normalizePath(url.pathname);
      if (!url.pathname) return "";
      url.pathname = url.pathname.replace(/\/+$/, "") || "/";
      return `${url.protocol}//${url.host}${url.pathname}`;
    } catch {
      return String(value).replace(/[?#].*$/, "").replace(/\/+$/, "") || "/";
    }
  };
  const isRouteProvenance = (provenance, routeUrl) => {
    if (!provenance || !routeUrl) return false;
    return canonicalRouteIdentity(provenance, routeUrl) === canonicalRouteIdentity(routeUrl, routeUrl);
  };
  const rightsFor = (route, item = {}) => {
    const supplied = item?.rights || {};
    const ownership = supplied.ownership || route.ownership || "unknown";
    const reuseDecision = supplied.reuseDecision || route.reuseDecision || "pending-user-input";
    const itemProvenance = supplied.provenance || item.sourceEvidence || item.src || item.href || item.url || item.sourceUrl || "";
    const urlLike = /^(?:https?:)?\/\//i.test(itemProvenance) || String(itemProvenance).startsWith("/");
    const validProvenance = !urlLike || Boolean(canonicalRouteIdentity(itemProvenance, route.url));
    const provenance = item.__routeContent === true
      ? (itemProvenance || route.url || "")
      : (!validProvenance || isRouteProvenance(itemProvenance, route.url) ? "" : itemProvenance);
    const applicability = supplied.applicability || "applicable";
    if (supplied.status === "not-applicable" && applicability === "not-applicable") {
      return {
        status: "not-applicable",
        ownership: ownership || "unknown",
        reuseDecision: reuseDecision || "pending-user-input",
        provenance,
        applicability,
      };
    }
    const reviewed = supplied.status === "reviewed" || (!supplied.status
      && REVIEWED_OWNERSHIP.has(ownership) && REVIEWED_REUSE.has(reuseDecision));
    if (reviewed && RIGHTS_STATUS.has("reviewed") && REVIEWED_OWNERSHIP.has(ownership)
        && REVIEWED_REUSE.has(reuseDecision) && provenance && applicability === "applicable"
        && !(ownership === "third-party-restricted" && reuseDecision === "reuse")) {
      return {
        status: "reviewed",
        ownership,
        reuseDecision,
        provenance,
        applicability,
      };
    }
    return {
      status: "pending-review",
      ownership: "unknown",
      reuseDecision: "pending-user-input",
      provenance,
      applicability,
    };
  };
  const contentItemsFor = (route) => (Array.isArray(route.bodyCopy) ? route.bodyCopy : (route.bodyCopy ? [route.bodyCopy] : []))
    .map((item) => typeof item === "object" ? item : { text: item });
  const downloadItemsFor = (route) => (Array.isArray(route.downloads) ? route.downloads : [])
    .map((item) => typeof item === "object" ? item : { url: item });
  const routeTextItemsFor = (route) => route.legalText
    ? [isLegalPage(route)
      ? { __routeContent: true, kind: "route-content", text: route.legalText, rights: route.legalRights }
      : { text: route.legalText, rights: route.legalRights }]
    : [];
  const normalizedItemsFor = (route) => [
    ...(Array.isArray(route.sections) ? route.sections : []),
    ...contentItemsFor(route),
    ...(Array.isArray(route.media) ? route.media : []),
    ...(Array.isArray(route.videos) ? route.videos : []),
    ...(Array.isArray(route.images) ? route.images : []),
    ...downloadItemsFor(route),
    ...(Array.isArray(route.legalLinks) ? route.legalLinks : []),
    ...routeTextItemsFor(route),
  ];
  const withRights = (route, item) => {
    const { __routeContent, ...publicItem } = item;
    return { ...publicItem, rights: rightsFor(route, item) };
  };
  for (const route of routes) {
    const sections = Array.isArray(route.sections) ? route.sections : [];
    const bodyItems = contentItemsFor(route);
    const bodyCopy = bodyItems.map((item) => item.text || "");
    const mediaItems = [...(route.media || []), ...(route.videos || []), ...(route.images || [])];
    const rightsItems = normalizedItemsFor(route);
    const copyApplicable = route.contentStatus?.copy === "not-applicable";
    const mediaApplicable = route.contentStatus?.media === "not-applicable";
    const pageType = route.pageType || classifyPageType(route);
    if (!copyApplicable && !sections.some((item) => item?.body) && !bodyCopy.some(Boolean)) missing.add("copy");
    if (!mediaApplicable && mediaItems.length === 0) missing.add("media");
    if (pageType === "legal" && !String(route.legalText || "").trim()) missing.add("legal");
    if (rightsItems.some((item) => rightsFor(route, item).status === "pending-review")) missing.add("ownership-reuse");
    if (!rightsItems.length && (!copyApplicable || !mediaApplicable)) missing.add("ownership-reuse");
    if (route.inScope !== false && route.required !== false && route.captureStatus === "failed") missing.add("required-captures");
  }
  return {
    schemaVersion: 1,
    status: missing.size ? "partial" : "complete",
    missingAreas: [...missing].sort(),
    items: routes.map((route) => ({
      url: route.url || "",
      canonical: route.canonical || "",
      locale: route.locale || route.lang || "",
      pageType: route.pageType || classifyPageType(route),
      title: route.title || "",
      metaDescription: route.metaDescription || "",
      h1: Array.isArray(route.h1) ? route.h1 : [],
      openGraph: route.openGraph || {},
      structuredDataTypes: Array.isArray(route.structuredDataTypes) ? route.structuredDataTypes : [],
      forms: Array.isArray(route.forms) ? route.forms : [],
      images: (Array.isArray(route.images) ? route.images : []).map((item) => withRights(route, item)),
      downloads: downloadItemsFor(route).map((item) => item.url || ""),
      downloadItems: downloadItemsFor(route).map((item) => withRights(route, item)),
      sections: (Array.isArray(route.sections) ? route.sections : []).map((item) => withRights(route, item)),
      bodyCopy: contentItemsFor(route).map((item) => item.text || ""),
      contentItems: contentItemsFor(route).map((item) => withRights(route, item)),
      media: (Array.isArray(route.media) ? route.media : []).map((item) => withRights(route, item)),
      videos: (Array.isArray(route.videos) ? route.videos : []).map((item) => withRights(route, item)),
      routeContentItems: routeTextItemsFor(route).filter((item) => item.__routeContent).map((item) => withRights(route, item)),
      legalTextItems: routeTextItemsFor(route).map((item) => withRights(route, item)),
      legalText: route.legalText || "",
      legalLinks: (Array.isArray(route.legalLinks) ? route.legalLinks : []).map((item) => withRights(route, item)),
      ownership: route.ownership || "",
      reuseDecision: route.reuseDecision || "",
      contentStatus: route.contentStatus || {},
    })),
  };
}
