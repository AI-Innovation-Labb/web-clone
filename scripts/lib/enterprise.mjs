export const PAGE_TYPE_MATCHERS = {
  product: {
    pathSegments: ["product", "products", "产品", "产品中心"],
    keywords: ["product", "products", "产品", "产品中心"],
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
    pathSegments: ["service", "services", "solutions", "服务", "解决方案"],
    keywords: ["service", "services", "solutions", "服务", "解决方案"],
    listing: "service-listing",
    detail: "service-detail",
  },
  careers: {
    pathSegments: ["career", "careers", "jobs", "招聘", "加入我们"],
    keywords: ["career", "careers", "jobs", "招聘", "加入我们"],
    pageType: "careers",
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
  careers: "careers",
  contact: "contact",
  about: "about",
  legal: "legal",
  home: "home",
  unknown: "unknown",
};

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

  for (const matcher of Object.values(PAGE_TYPE_MATCHERS)) {
    const pageType = classifyMatcher(matcher, segments, "", true);
    if (pageType) return pageType;
  }

  const text = observedText(route);
  for (const matcher of Object.values(PAGE_TYPE_MATCHERS)) {
    const pageType = classifyMatcher(matcher, segments, text, false);
    if (pageType) return pageType;
  }
  return "unknown";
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
    status: "complete",
    sharedShell: {},
    templates: [...templates.values()].sort((a, b) => a.family.localeCompare(b.family)),
  };
}

export function buildContentInventory(routes = []) {
  return {
    schemaVersion: 1,
    status: "complete",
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
      images: Array.isArray(route.images) ? route.images : [],
      downloads: Array.isArray(route.downloads) ? route.downloads : [],
    })),
  };
}
