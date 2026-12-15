const ARABIC = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-z]/;

export function siteContentLang() {
    try {
        return localStorage.getItem("jhr-language") === "en" ? "en" : "ar";
    } catch {
        return "ar";
    }
}

export function containsArabic(value) {
    return ARABIC.test(String(value ?? ""));
}

/**
 * Arabic copy is shown only on the Arabic site.
 * English-only copy is shown only on the English site.
 * Numbers, phones, and empty text stay visible in both.
 */
export function visibleForSite(value, lang = siteContentLang()) {
    const text = String(value ?? "").trim();
    if (!text) return true;

    const arabic = ARABIC.test(text);
    const latin = LATIN.test(text);

    if (lang === "en") return !arabic;
    return arabic || !latin;
}

export function cleanContentTitle(title) {
    return String(title || "")
        .replace(/^clone of\s+/i, "")
        .replace(/\s+test\s*$/i, "")
        .trim();
}
