import { parseDrupalMultipleNodes } from '../../utils/drupalParser';
import { drupalBaseUrl, siteJsonApiPath } from './drupalUrl';
import { visibleForSite } from '../../utils/contentLanguage';

const baseUrl = drupalBaseUrl;

const stripHtml = (html) => {
    if (!html) return '';
    return html.replace(/<[^>]*>/g, '').trim();
};

const PHONE_VALUE_PATTERN = /^[\d\s+\-()]+$/;

export function parseContactLine(text) {
    const colonMatch = text.match(/^([^:]+[:：])\s*(.+)$/);
    if (!colonMatch) {
        return { prefix: text, value: null, isPhone: false };
    }

    const prefix = colonMatch[1];
    const value = colonMatch[2].trim();
    const isPhone = PHONE_VALUE_PATTERN.test(value) || value.startsWith('00962') || value.startsWith('+');

    return { prefix, value, isPhone };
}

const titleFromImageUrl = (imageUrl) => {
    if (!imageUrl) return '';
    const filename = imageUrl.split('/').pop() || '';
    const name = filename.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (!name) return '';
    return name.charAt(0).toUpperCase() + name.slice(1);
};

const getLinkUri = (linkField) => {
    if (!linkField) return '';

    if (typeof linkField === 'string') {
        return linkField;
    }

    const uri = linkField.uri || linkField.url || '';
    if (!uri) return '';

    if (uri.startsWith('internal:')) {
        const path = uri.replace('internal:', '');
        return path || '/';
    }

    return uri;
};

/** عناوين عربية معروفة حتى تُترجم، والمسار يطابق field_link في صفحة basic page */
export const defaultPolicyLinks = [
    { id: "policy-copyright", title: "حقوق النشر", link: "/Copyright" },
    { id: "policy-privacy", title: "سياسة الخصوصية", link: "/privacy-policy" },
    { id: "policy-terms", title: "شروط الاستخدام", link: "/termsofuse" },
    { id: "policy-disclaimer", title: "إخلاء المسؤولية", link: "/Disclaimer" },
    { id: "policy-accessibility", title: "سياسة سهولة التصفح", link: "/Easy-browsing-policy" },
    { id: "policy-cookies", title: "سياسة ملفات تعريف الارتباط", link: "/Cookie-Policy" },
    { id: "policy-ip", title: "حقوق الملكية الفكرية", link: "/Intellectual-Property-Rights" },
];

const policyPath = (link) => getLinkUri(link).split("?")[0].replace(/\/+$/, "").toLowerCase();

const mergePolicyLinks = (items) => {
    const fromDrupal = new Map();
    items.forEach((item) => {
        const key = policyPath(item.link);
        if (key) fromDrupal.set(key, item);
    });

    const merged = defaultPolicyLinks.map((item) => {
        const fromCms = fromDrupal.get(policyPath(item.link));
        if (!fromCms) return item;
        fromDrupal.delete(policyPath(item.link));
        return { ...item, id: fromCms.id || item.id, link: fromCms.link || item.link };
    });

    fromDrupal.forEach((item) => {
        merged.push(item);
    });

    return merged;
};

const FOOTER_INCLUDE =
    'field_footer_informaion,' +
    'field_partner,field_partner.field_media_image,field_partner.field_media_image.field_media_image,' +
    'field_social_icons,field_social_icons.field_media_image,field_social_icons.field_media_image.field_media_image,' +
    'field_bottom_links';

export async function fetchFooterData(lang) {
    const response = await fetch(siteJsonApiPath(`/jsonapi/node/footer?include=${FOOTER_INCLUDE}`, lang));

    if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const data = await response.json();
    const nodes = parseDrupalMultipleNodes(data, baseUrl, { keepAllLanguages: true });
    const footer = nodes[0];

    if (!footer) {
        return null;
    }

    const contactItems = (footer.paragraphs?.field_footer_informaion || []).map((item) => {
        const body = stripHtml(item.body);
        const title = item.title?.trim() || '';
        const text = body || title;

        return {
            id: item.id,
            title,
            body,
            text: title && body && !body.startsWith(title) ? `${title}: ${body}` : text,
        };
    }).filter((item) => visibleForSite(item.text));

    const importantLinks = (footer.field_multiple_body || [])
        .filter(Boolean)
        .map((text, index) => ({
            id: `footer-link-${index}`,
            title: stripHtml(text),
            link: '',
        }))
        .filter((item) => item.title && visibleForSite(item.title));

    const partners = (footer.paragraphs?.field_partner || []).map((item) => ({
        id: item.id,
        image: item.image,
        title: item.title || '',
        link: getLinkUri(item.field_link),
    }));

    const socialIcons = (footer.paragraphs?.field_social_icons || [])
        .map((item) => ({
            id: item.id,
            image: item.image,
            title:
                item.title ||
                stripHtml(item.field_title) ||
                titleFromImageUrl(item.image) ||
                'وسيلة تواصل',
            link: getLinkUri(item.field_link || item.link),
        }))
        .filter((item) => item.image)
        .filter((item) => !/mawdoo3\.com/i.test(`${item.link || ""} ${item.title || ""} ${item.image || ""}`));

    const bottomLinks = mergePolicyLinks(
        (footer.paragraphs?.field_bottom_links || [])
            .map((item) => ({
                id: item.id,
                title: (stripHtml(item.field_title) || item.title || "").replace(/\s+/g, " ").trim(),
                link: getLinkUri(item.field_link || item.link),
            }))
            .filter((item) => item.link)
    );

    return {
        contactItems,
        importantLinks,
        partners,
        socialIcons,
        bottomLinks,
    };
}
