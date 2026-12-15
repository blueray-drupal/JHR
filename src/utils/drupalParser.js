import { cleanContentTitle, containsArabic, siteContentLang, visibleForSite } from "./contentLanguage";

/**
 * Helper لفك واستخراج النصوص والـ Rich Text Formatted Fields
 * سواء كانت Object { processed, value } أو String مباشرة
 */
const extractFormattedText = (field) => {
    if (!field) return '';
    if (typeof field === 'string') return field;
    if (typeof field === 'object') {
        return field.processed || field.value || field.summary || '';
    }
    return '';
};

/**
 * تحويل HTML / كيانات مثل &nbsp; و &amp;nbsp; إلى نص نظيف
 */
export const toPlainText = (html) => {
    if (!html) return '';

    let text = String(html)
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
        .replace(/<[^>]*>/g, ' ');

    let previous = '';
    while (text !== previous) {
        previous = text;
        text = text
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;|&apos;/gi, "'")
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
            .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
                String.fromCharCode(parseInt(hex, 16))
            );
    }

    return text.replace(/\s+/g, ' ').trim();
};

/**
 * ملخص قصير نظيف لبطاقات الأخبار
 */
export const excerptText = (html, maxLength = 140) => {
    const plain = toPlainText(html);
    if (plain.length <= maxLength) return plain;
    return `${plain.slice(0, maxLength).trim()}...`;
};

/**
 * 1. Helper استخراج رابط ومعلومات ملف مباشر (file--file) أو ميديا (media--*)
 */
const getFileOrMediaDetails = (entityId, included = [], domainUrl = '') => {
    if (!entityId || !included.length) return null;

    // البحث أولاً إن كان Entity عبارة عن Media
    const mediaEntity = included.find(
        (inc) => inc.id === entityId && inc.type.startsWith('media--')
    );

    let fileId = entityId;

    if (mediaEntity) {
        fileId =
            mediaEntity?.relationships?.field_media_image?.data?.id ||
            mediaEntity?.relationships?.field_media_file?.data?.id ||
            mediaEntity?.relationships?.thumbnail?.data?.id;
    }

    if (!fileId) return null;

    // البحث عن الـ File Entity الأصلي
    const fileEntity = included.find(
        (inc) => inc.type === 'file--file' && inc.id === fileId
    );

    if (fileEntity?.attributes?.uri?.url) {
        const rawUrl = fileEntity.attributes.uri.url;
        const assetOrigin = (import.meta.env.VITE_DRUPAL_URL || '').replace(/\/$/, '');
        const prefix = domainUrl === '/api' && assetOrigin ? assetOrigin : domainUrl;
        const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${prefix}${rawUrl}`;

        return {
            url: fullUrl,
            filename: fileEntity.attributes.filename || '',
            filesize: fileEntity.attributes.filesize || 0,
            filemime: fileEntity.attributes.filemime || '',
        };
    }

    return null;
};

/**
 * 2. Helper استخراج حقول الصور والوسائط (Single & Multiple Media)
 */
const extractMediaFields = (relationships = {}, included = [], domainUrl = '') => {
    const mediaResults = {};

    Object.keys(relationships).forEach((relKey) => {
        const relData = relationships[relKey]?.data;
        if (!relData) return;

        const dataArray = Array.isArray(relData) ? relData : [relData];
        const isMediaField = dataArray.some((d) => d.type && d.type.startsWith('media--'));

        if (isMediaField) {
            const mediaItems = dataArray
                .map((item) => getFileOrMediaDetails(item.id, included, domainUrl))
                .filter(Boolean);

            if (mediaItems.length > 0) {
                const urls = mediaItems.map((m) => m.url);
                mediaResults[relKey] = Array.isArray(relData) ? urls : urls[0];
            }
        }
    });

    return mediaResults;
};

/**
 * 3. Helper استخراج فقرات الـ Paragraphs وما بداخلها من نصوص وملفات وصور
 */
const extractParagraphs = (relationships = {}, included = [], domainUrl = '') => {
    const paragraphResults = {};

    Object.keys(relationships).forEach((relKey) => {
        const relData = relationships[relKey]?.data;
        if (!relData) return;

        const dataArray = Array.isArray(relData) ? relData : [relData];
        const isParagraphField = dataArray.some((d) => d.type && d.type.startsWith('paragraph--'));

        if (isParagraphField) {
            const parsedParagraphs = dataArray
                .map((pRef) => {
                    const pEntity = included.find(
                        (inc) => inc.type === pRef.type && inc.id === pRef.id
                    );

                    if (!pEntity) return null;

                    const pAttr = pEntity.attributes || {};
                    const pRel = pEntity.relationships || {};

                    // استخراج الملف/الصورة المربوط داخل الـ Paragraph (الملف المباشر)
                    let attachedFile = null;
                    if (pRel.field_file?.data?.id) {
                        attachedFile = getFileOrMediaDetails(pRel.field_file.data.id, included, domainUrl);
                    } else if (pRel.field_media_image?.data?.id) {
                        attachedFile = getFileOrMediaDetails(pRel.field_media_image.data.id, included, domainUrl);
                    }

                    // استخراج جميع صور وميديا الـ Paragraph
                    const paragraphMedia = extractMediaFields(pRel, included, domainUrl);
                    const mainParagraphImage =
                        paragraphMedia.field_media_image ||
                        paragraphMedia.field_flag ||
                        paragraphMedia.field_image ||
                        Object.values(paragraphMedia)[0] ||
                        null;

                    const parsedImage = Array.isArray(mainParagraphImage)
                        ? mainParagraphImage[0]
                        : mainParagraphImage;

                    // استخراج العنوان واستخراج النص/البودي المرن بجميع المسميات المحتملة في Drupal
                    const parsedTitle = extractFormattedText(pAttr.field_title) || extractFormattedText(pAttr.title);
                    const parsedBody =
                        extractFormattedText(pAttr.field_body) ||
                        extractFormattedText(pAttr.body) ||
                        extractFormattedText(pAttr.field_text) ||
                        extractFormattedText(pAttr.field_description) ||
                        '';

                    return {
                        id: pEntity.id,
                        type: pEntity.type,
                        ...extractCustomFields(pAttr),
                        title: parsedTitle,
                        date: pAttr.field_date || '',
                        body: parsedBody,
                        link: pAttr.field_link || '',
                        file: attachedFile,
                        image: parsedImage,
                        ...paragraphMedia,
                    };
                })
                .filter(Boolean);

            paragraphResults[relKey] = parsedParagraphs;
        }
    });

    return paragraphResults;
};

const contentProbe = (title, body, paragraphFields) => {
    const paragraphText = Object.values(paragraphFields || {})
        .flat()
        .map((item) => {
            if (!item || typeof item !== "object") return "";
            return Object.values(item)
                .filter((value) => typeof value === "string")
                .join(" ");
        })
        .join(" ");
    const sample = `${body || ""} ${paragraphText}`.trim();
    if (containsArabic(title)) return title;
    if (containsArabic(sample)) return sample;
    return sample || title;
};

/**
 * 4. Helper استخراج باقي الحقول النصية العادية (field_*)
 */
const extractCustomFields = (attr = {}) => {
    const customFields = {};
    Object.keys(attr).forEach((key) => {
        if (key.startsWith('field_')) {
            customFields[key] = attr[key];
        }
    });
    return customFields;
};

/**
 * 5. Helper استخراج حقول التصنيفات (Taxonomy Terms) مع الاسم والترتيب
 */
const extractTaxonomyFields = (relationships = {}, included = []) => {
    const taxonomyResults = {};

    Object.keys(relationships).forEach((relKey) => {
        const relData = relationships[relKey]?.data;
        if (!relData) return;

        const dataArray = Array.isArray(relData) ? relData : [relData];
        const isTaxonomyField = dataArray.some((d) => d.type && d.type.startsWith('taxonomy_term--'));

        if (isTaxonomyField) {
            const terms = dataArray
                .filter((ref) => ref.id && ref.id !== 'virtual')
                .map((ref) => {
                    const termEntity = included.find(
                        (inc) => inc.type === ref.type && inc.id === ref.id
                    );

                    return {
                        id: ref.id,
                        name: termEntity?.attributes?.name || '',
                        weight: termEntity?.attributes?.weight ?? 0,
                    };
                });

            if (terms.length > 0) {
                taxonomyResults[relKey] = Array.isArray(relData) ? terms : terms[0];
            }
        }
    });

    return taxonomyResults;
};

/**
 * Main Parser: Multiple Nodes
 */
export const parseDrupalMultipleNodes = (jsonResponse, domainUrl = '', options = {}) => {
    if (!jsonResponse || !jsonResponse.data || !Array.isArray(jsonResponse.data)) {
        return [];
    }

    const included = jsonResponse.included || [];

    const nodes = jsonResponse.data.flatMap((item) => {
        const attr = item.attributes || {};
        const title = cleanContentTitle(attr.title || "");
        const rel = item.relationships || {};

        const mediaFields = extractMediaFields(rel, included, domainUrl);
        const paragraphFields = extractParagraphs(rel, included, domainUrl);
        const bodySample = extractFormattedText(attr.body) || extractFormattedText(attr.field_body);
        const visibleOnSite = visibleForSite(contentProbe(title, bodySample, paragraphFields));

        const rawSummary =
            extractFormattedText(attr.body?.summary) ||
            extractFormattedText(attr.field_body?.summary) ||
            extractFormattedText(attr.body) ||
            extractFormattedText(attr.field_body);

        const mainImage =
            mediaFields.field_media_image ||
            Object.values(mediaFields)[0] ||
            null;

        return {
            id: item.id,
            title,
            created: attr.created ? attr.created.split('T')[0] : '',
            changed: attr.changed ? attr.changed.split('T')[0] : '',
            summary: excerptText(rawSummary, 140),
            body: extractFormattedText(attr.body) || extractFormattedText(attr.field_body),

            image: Array.isArray(mainImage) ? mainImage[0] : mainImage,

            agreements: paragraphFields.field_agreements || [],
            files: paragraphFields.field_files || Object.values(paragraphFields)[0] || [],
            paragraphs: paragraphFields,

            ...mediaFields,
            ...extractCustomFields(attr),
            ...extractTaxonomyFields(rel, included),

            rawAttributes: attr,
            visibleOnSite,
        };
    });

    const visible = options.keepAllLanguages ? nodes : nodes.filter((node) => node.visibleOnSite);
    Object.defineProperty(visible, "untranslated", {
        value: siteContentLang() === "en" && nodes.length > 0 && visible.length === 0,
        enumerable: false,
    });
    return visible;
};

/**
 * Main Parser: Single Node
 */
export const parseDrupalSingleNode = (jsonResponse, domainUrl = '') => {
    if (!jsonResponse || !jsonResponse.data) return null;

    const item = Array.isArray(jsonResponse.data) ? jsonResponse.data[0] : jsonResponse.data;
    if (!item) return null;

    const attr = item.attributes || {};
    const title = cleanContentTitle(attr.title || "");
    const rel = item.relationships || {};
    const included = jsonResponse.included || [];

    const mediaFields = extractMediaFields(rel, included, domainUrl);
    const paragraphFields = extractParagraphs(rel, included, domainUrl);
    const bodySample = extractFormattedText(attr.body) || extractFormattedText(attr.field_body);
    if (!visibleForSite(contentProbe(title, bodySample, paragraphFields))) {
        return siteContentLang() === "en" && (title || bodySample) ? { untranslated: true } : null;
    }

    const mainImage =
        mediaFields.field_media_image ||
        Object.values(mediaFields)[0] ||
        null;

    return {
        id: item.id,
        title,
        created: attr.created ? attr.created.split('T')[0] : '',
        changed: attr.changed ? attr.changed.split('T')[0] : '',
        body: extractFormattedText(attr.body),
        summary: attr.body?.summary || '',

        image: Array.isArray(mainImage) ? mainImage[0] : mainImage,
        agreements: paragraphFields.field_agreements || [],
        files: paragraphFields.field_files || Object.values(paragraphFields)[0] || [],
        paragraphs: paragraphFields,

        ...mediaFields,
        ...extractCustomFields(attr),
        ...extractTaxonomyFields(rel, included),

        rawAttributes: attr,
    };
};