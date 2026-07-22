const DEFAULT_USER_AGENT = "web-clone-skill";
const ROBOTS_DIRECTIVES = new Set([
  "user-agent", "allow", "disallow", "sitemap", "host", "crawl-delay",
  "request-rate", "visit-time", "clean-param", "noindex",
]);

function hasRecognizedRobotsSyntax(content) {
  let hasUserAgent = false;
  for (const rawLine of String(content).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const match = line.match(/^([a-z][a-z-]*)\s*:\s*(.*)$/i);
    if (!match || !ROBOTS_DIRECTIVES.has(match[1].toLowerCase())) return false;
    if (match[1].toLowerCase() === "user-agent" && match[2].trim()) hasUserAgent = true;
  }
  return hasUserAgent;
}

function parseGroups(content) {
  const groups = [];
  let agents = [];
  let rules = [];
  const flush = () => {
    if (agents.length) groups.push({ agents, rules });
    agents = [];
    rules = [];
  };
  for (const rawLine of String(content).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line.includes(":")) continue;
    const index = line.indexOf(":");
    const name = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    if (name === "user-agent") {
      if (rules.length) flush();
      agents.push(value.toLowerCase());
    } else if ((name === "allow" || name === "disallow") && agents.length) {
      rules.push({ type: name, path: value });
    }
  }
  flush();
  return groups;
}

function matchingRules(content, userAgent) {
  const groups = parseGroups(content);
  const exact = groups.filter((group) => group.agents.includes(userAgent.toLowerCase()));
  const selected = exact.length ? exact : groups.filter((group) => group.agents.includes("*"));
  return selected.flatMap((group) => group.rules);
}

function ruleMatches(pathname, pattern) {
  if (!pattern) return false;
  const endAnchored = pattern.endsWith("$");
  const raw = endAnchored ? pattern.slice(0, -1) : pattern;
  const escaped = raw.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*");
  return new RegExp(`^${escaped}${endAnchored ? "$" : ""}`).test(pathname);
}

export function evaluateRobots(content, pathname, userAgent = DEFAULT_USER_AGENT) {
  const matches = matchingRules(content, userAgent)
    .filter((rule) => ruleMatches(pathname, rule.path))
    .sort((a, b) => b.path.length - a.path.length || (a.type === "allow" ? -1 : 1));
  if (!matches.length) return { allowed: true, reason: "No matching robots rule blocks this path." };
  const rule = matches[0];
  return {
    allowed: rule.type === "allow",
    reason: rule.type === "allow"
      ? `Allowed by robots rule: Allow: ${rule.path}`
      : `Blocked by robots rule: Disallow: ${rule.path}`,
  };
}

export async function fetchRobotsPolicy(targetUrl, {
  userAgent = DEFAULT_USER_AGENT,
  fetchImpl = globalThis.fetch,
  timeoutMs = 8000,
  maxBytes = 256_000,
} = {}) {
  let target;
  try {
    target = new URL(targetUrl);
  } catch {
    return { status: "blocked", allowed: false, userAgent, reason: "Target URL is invalid.", content: "", httpStatus: 0 };
  }
  if (!/^https?:$/.test(target.protocol) || target.username || target.password) {
    return { status: "blocked", allowed: false, userAgent, reason: "Only unauthenticated HTTP(S) targets are allowed.", content: "", httpStatus: 0 };
  }
  const robotsUrl = new URL("/robots.txt", target.origin);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(robotsUrl, {
      redirect: "follow",
      headers: { "user-agent": userAgent },
      signal: controller.signal,
    });
    const responseUrl = new URL(response.url || robotsUrl);
    if (responseUrl.origin !== target.origin) {
      return { status: "blocked", allowed: false, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: "robots.txt redirected off origin." };
    }
    if (response.status === 404 || response.status === 410) {
      return { status: "allowed", allowed: true, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: "Origin explicitly reports no robots policy." };
    }
    if (!response.ok) {
      return { status: "blocked", allowed: false, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: `robots.txt could not be safely established (HTTP ${response.status}).` };
    }
    const contentType = response.headers?.get?.("content-type") || "";
    if (!/^text\/plain(?:;|$)|^application\/robots\.txt(?:;|$)/i.test(contentType)) {
      return { status: "blocked", allowed: false, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: `robots.txt has an unsafe content type: ${contentType || "missing"}.` };
    }
    const declaredBytes = Number(response.headers?.get?.("content-length") || 0);
    if (declaredBytes > maxBytes) {
      return { status: "blocked", allowed: false, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: "robots.txt exceeds the safe size bound." };
    }
    const content = await response.text();
    if (Buffer.byteLength(content) > maxBytes) {
      return { status: "blocked", allowed: false, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: "robots.txt exceeds the safe size bound." };
    }
    if (!hasRecognizedRobotsSyntax(content) || /<\s*!doctype|<\s*html|<\s*form/i.test(content)) {
      return { status: "blocked", allowed: false, userAgent, url: robotsUrl.href, httpStatus: response.status, content: "", reason: "robots.txt syntax is malformed or contains an HTML challenge." };
    }
    const decision = evaluateRobots(content, `${target.pathname}${target.search}`, userAgent);
    return {
      status: decision.allowed ? "allowed" : "blocked",
      allowed: decision.allowed,
      userAgent,
      url: robotsUrl.href,
      httpStatus: response.status,
      content,
      reason: decision.reason,
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      status: "blocked",
      allowed: false,
      userAgent,
      url: robotsUrl.href,
      httpStatus: 0,
      content: "",
      reason: `robots.txt could not be safely established: ${error.message}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export const robotsUserAgent = DEFAULT_USER_AGENT;
