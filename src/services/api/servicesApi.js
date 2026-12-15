import { parseDrupalMultipleNodes } from '../../utils/drupalParser';
import { drupalBaseUrl } from './drupalUrl';
import { containsArabic, siteContentLang } from '../../utils/contentLanguage';

const plainText = (value) => String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function matchesSiteLanguage(value, lang) {
    const text = plainText(value);
    if (!text) return false;
    const arabic = containsArabic(text);
    const latin = /[A-Za-z]/.test(text);
    if (!arabic && !latin) return true;
    if (lang === "en") return !arabic;
    return arabic;
}

function localizeServiceItem(item, lang) {
    const title = matchesSiteLanguage(item?.title, lang) ? item.title : "";
    const body = matchesSiteLanguage(item?.body, lang) ? item.body : "";
    if (!plainText(title) && !plainText(body)) return null;
    return { ...item, title, body };
}

const SERVICES_INCLUDE =
    'field_services,field_services.field_media_image,field_services.field_media_image.field_media_image';

export async function fetchServices(sectionKey) {
    const response = await fetch(
        `${drupalBaseUrl}/jsonapi/node/services?include=${SERVICES_INCLUDE}`
    );

    if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const data = await response.json();
    const allSections = parseDrupalMultipleNodes(data, drupalBaseUrl, { keepAllLanguages: true });

    if (!sectionKey) {
        return allSections;
    }

    const found = allSections.find((section) => section.field_section === sectionKey) || null;
    if (!found) {
        return allSections.untranslated ? { untranslated: true, files: [] } : null;
    }

    const lang = siteContentLang();
    const files = found.files || [];
    const visibleFiles = files
        .map((item) => localizeServiceItem(item, lang))
        .filter(Boolean);
    if (lang === "en" && files.length > 0 && visibleFiles.length === 0) {
        return { untranslated: true, files: [] };
    }

    return { ...found, files: visibleFiles };
}
