import { clipDescription, resolveRouteMeta } from "./pageMeta";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ABOUT_POSITION = {
    "/about": "about_us",
    "/welcome-speech": "welcoming_remark",
    "/board-directors": "board_of_directors",
    "/organization-chart": "organizational_structure",
    "/general-managers": "directors_general",
};

const SERVICE_SECTION = {
    "/services/trips": "trips",
    "/services/venue-booking": "site_reservation",
    "/services/museum": "museum",
    "/services/cargo": "freight_transport",
    "/services/investment": "investment_services",
};

const SINGLE_NODE = {
    "/contact-us": "contact_us",
    "/complaints": "complaints",
    "/code-of-conduct": "job_conduct",
};

const DETAIL_ROUTES = [
    { prefix: "/news/", bundle: "media_center", classification: "news", type: "article" },
    { prefix: "/events/", bundle: "media_center", classification: "events", type: "article" },
    { prefix: "/conferences/", bundle: "media_center", classification: "conferences", type: "article" },
    { prefix: "/gallery/", bundle: "photo_gallery", type: "website" },
    { prefix: "/jobs/", bundle: "jobs", type: "website" },
    { prefix: "/tenders/", bundle: "tenders", type: "website" },
    { prefix: "/info-center/projects/", bundle: "projects", type: "website" },
    { prefix: "/stations/", bundle: "almhtat", type: "website" },
];

function parseTags(raw) {
    if (!raw) return null;
    if (typeof raw === "object") return raw;
    const text = String(raw).trim();
    if (!text) return null;
    if (text.startsWith("{") || text.startsWith("[")) {
        try {
            return JSON.parse(text);
        } catch {
            return null;
        }
    }
    if (text.startsWith("a:")) return parsePhpStringMap(text);
    return null;
}

function parsePhpStringMap(value) {
    const tags = {};
    const pattern = /s:(\d+):"((?:\\.|[^"\\])*)";s:(\d+):"((?:\\.|[^"\\])*)";/g;
    let match = pattern.exec(value);
    while (match) {
        const key = unescapePhp(match[2], Number(match[1]));
        const content = unescapePhp(match[4], Number(match[3]));
        if (key) tags[key] = content;
        match = pattern.exec(value);
    }
    return Object.keys(tags).length ? tags : null;
}

function unescapePhp(text, length) {
    const decoded = text.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    return decoded.length === length ? decoded : text;
}

function plainText(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return value.summary || value.processed || value.value || "";
}

function nodeExcerpt(attributes) {
    const fields = [
        attributes?.field_brief,
        attributes?.field_summary,
        attributes?.field_body,
        attributes?.field_body1,
        attributes?.body,
    ];
    for (const field of fields) {
        const text = clipDescription(plainText(field));
        if (text) return text;
    }
    return "";
}

async function readJson(path) {
    const response = await fetch(path, {
        headers: { Accept: "application/vnd.api+json" },
    });
    if (!response.ok) return null;
    return response.json();
}

function firstNode(payload) {
    const data = payload?.data;
    if (Array.isArray(data)) return data[0] || null;
    return data || null;
}

async function fetchFilteredNode(bundle, field, value) {
    const params = new URLSearchParams();
    params.set("page[limit]", "1");
    params.set("filter[status]", "1");
    params.set("filter[match][condition][path]", field);
    params.set("filter[match][condition][value]", value);
    const payload = await readJson(`/api/jsonapi/node/${bundle}?${params.toString()}`);
    return firstNode(payload);
}

async function fetchSingleNode(bundle) {
    const payload = await readJson(`/api/jsonapi/node/${bundle}?filter[status]=1&page[limit]=1&sort=-changed`);
    return firstNode(payload);
}

async function fetchBasicPage(path) {
    const params = new URLSearchParams();
    params.set("page[limit]", "1");
    params.set("filter[status]", "1");
    params.set("filter[link][condition][path]", "field_link");
    params.set("filter[link][condition][value]", path);
    const payload = await readJson(`/api/jsonapi/node/basic_page?${params.toString()}`);
    return firstNode(payload);
}

export function routeKind(pathname) {
    const path = pathname.replace(/\/+$/, "") || "/";
    if (path.startsWith("/news/") || path.startsWith("/events/") || path.startsWith("/conferences/")) {
        return "article";
    }
    return "website";
}

export async function fetchRouteRecord(pathname) {
    const path = pathname.replace(/\/+$/, "") || "/";

    if (ABOUT_POSITION[path]) {
        return fetchFilteredNode("about_us", "field_section_position", ABOUT_POSITION[path]);
    }
    if (SERVICE_SECTION[path]) {
        return fetchFilteredNode("services", "field_section", SERVICE_SECTION[path]);
    }
    if (SINGLE_NODE[path]) {
        return fetchSingleNode(SINGLE_NODE[path]);
    }

    const detail = DETAIL_ROUTES.find((item) => path.startsWith(item.prefix) && path.length > item.prefix.length);
    if (detail) {
        const id = decodeURIComponent(path.slice(detail.prefix.length));
        if (!UUID.test(id)) return null;
        const payload = await readJson(`/api/jsonapi/node/${detail.bundle}/${id}`);
        const node = firstNode(payload);
        if (!node || node.attributes?.status === false) return null;
        if (detail.classification && node.attributes?.field_media_center_classificatio !== detail.classification) {
            return null;
        }
        return node;
    }

    if (resolveRouteMeta(path).title) return null;
    return fetchBasicPage(path);
}

export function tagsFromNode(node, fallback) {
    const attributes = node?.attributes || {};
    const stored = parseTags(attributes.field_meta_tags) || {};
    const title = String(stored.title || "").trim() || attributes.title || fallback.title;
    const description = clipDescription(stored.description) || nodeExcerpt(attributes) || fallback.description;
    return { title, description };
}
