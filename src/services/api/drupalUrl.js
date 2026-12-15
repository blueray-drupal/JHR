/**
 * Browser API calls always go through same-origin `/api`
 * (Vite proxy in dev, Apache .htaccess proxy in production).
 *
 * Media URLs from Drupal that are already absolute (http...) stay absolute.
 * Relative file paths are prefixed with /api so they also go through the proxy.
 */
import { siteContentLang } from "../../utils/contentLanguage";

export const apiBaseUrl = "/api";

/**
 * Drupal serves the English translation on /jsonapi and the Arabic one on /ar/jsonapi.
 * English has no language prefix on this site.
 */
export function siteJsonApiPath(path, lang = siteContentLang()) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const prefix = lang === "ar" ? "/ar" : "";
  return `${apiBaseUrl}${prefix}${normalized}`;
}

/** Arabic content lives under /ar/jsonapi. English is the unprefixed /jsonapi. */
export function localizeJsonApiUrl(url, lang = siteContentLang()) {
  if (lang !== "ar" || url == null) return url;
  const value = String(url);
  if (value.includes("/ar/jsonapi")) return value;
  return value.replace(/\/jsonapi(?=\/|\?|$)/, "/ar/jsonapi");
}

export function installContentLanguageFetch() {
  if (typeof window === "undefined" || window.__jhrLangFetch) return;
  window.__jhrLangFetch = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === "string" || input instanceof URL) {
      return original(localizeJsonApiUrl(String(input)), init);
    }
    if (typeof Request !== "undefined" && input instanceof Request) {
      const next = localizeJsonApiUrl(input.url);
      if (next !== input.url) return original(new Request(next, input), init);
    }
    return original(input, init);
  };
}

export const drupalPublicUrl = (
  import.meta.env.VITE_DRUPAL_URL || "http://backend.jhr.com.dedi8785.your-server.de"
).replace(/\/$/, "");

/** Used by pages for fetch + by parser as domain prefix for relative file paths */
export const drupalBaseUrl = apiBaseUrl;

/** Convert absolute Drupal URLs (e.g. pagination next) to same-origin /api paths */
export function toApiUrl(urlOrPath) {
  if (!urlOrPath) return urlOrPath;
  if (urlOrPath.startsWith("/api/") || urlOrPath === "/api") return localizeJsonApiUrl(urlOrPath);
  if (urlOrPath.startsWith("/") && !urlOrPath.startsWith("//")) {
    return localizeJsonApiUrl(`${apiBaseUrl}${urlOrPath}`);
  }

  let sameOrigin = urlOrPath;
  try {
    const parsed = new URL(urlOrPath, typeof window !== "undefined" ? window.location.origin : drupalPublicUrl);
    sameOrigin = `${apiBaseUrl}${parsed.pathname}${parsed.search}`;
  } catch {
    return urlOrPath;
  }
  return localizeJsonApiUrl(sameOrigin);
}

export async function fetchAllDrupal(path) {
  const items = [];
  const included = [];
  let url = localizeJsonApiUrl(
    path.startsWith("http") || path.startsWith("/api/")
      ? toApiUrl(path)
      : `${apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}`
  );

  while (url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const data = await response.json();
    if (Array.isArray(data.data)) {
      items.push(...data.data);
    } else if (data.data) {
      items.push(data.data);
    }
    if (Array.isArray(data.included)) {
      included.push(...data.included);
    }
    url = data.links?.next?.href ? toApiUrl(data.links.next.href) : null;
  }

  return { data: items, included };
}
