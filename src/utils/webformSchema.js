/**
 * webformSchema.js
 *
 * Parses the raw response of `GET /webform_rest/{id}/elements` into a flat,
 * normalised field list. Shared by the generic <DrupalWebform /> component and
 * by pages that keep a custom layout but still want Drupal to drive the
 * options and the required flags.
 */

// ─── Type tables ──────────────────────────────────────────────────────────────

export const RENDERABLE_TYPES = new Set([
  'textfield', 'email', 'tel', 'url', 'number', 'date', 'datetime',
  'textarea', 'select', 'radios', 'checkboxes', 'checkbox',
  'file', 'webform_document_file', 'hidden',
]);

export const SKIP_TYPES = new Set([
  'actions', 'webform_actions', 'submit', 'button',
  'captcha', 'captcha_element',
  'webform_markup', 'markup', 'processed_text',
  'label', 'webform_horizontal_rule', 'horizontal_rule',
]);

export const CONTAINER_TYPES = new Set([
  'fieldset', 'container', 'details',
  'flexbox', 'webform_flexbox', 'webform_section',
  'field_group', 'item',
]);

export const TYPE_ALIASES = {
  webform_select:       'select',
  webform_email:        'email',
  webform_telephone:    'tel',
  telephone:            'tel',
  managed_file:         'file',
  webform_image_file:   'file',
  webform_audio_file:   'file',
  webform_video_file:   'file',
  webform_document_file:'file',
  integer:              'number',
  numeric:              'number',
  float:                'number',
  webform_number:       'number',
  webform_date:         'date',
  datetime:             'datetime',
  webform_datetime:     'datetime',
  checkbox:             'checkbox',
};

// ─── Parsing ──────────────────────────────────────────────────────────────────

export const normalizeType = (rawType) => TYPE_ALIASES[rawType] ?? rawType;

/** Drupal sometimes nests everything under an `elements` key — unwrap it. */
export const unwrap = (raw) => {
  if (!raw || typeof raw !== 'object') return {};
  if (raw.elements && typeof raw.elements === 'object' && !raw.elements['#type']) {
    return raw.elements;
  }
  return raw;
};

/** Walks containers recursively and returns [key, element, normalisedType] tuples. */
export const collectFields = (obj, acc = []) => {
  if (!obj || typeof obj !== 'object') return acc;

  for (const [key, el] of Object.entries(obj)) {
    if (!el || typeof el !== 'object') continue;
    const rawType = el['#type'];
    if (!rawType) continue;
    if (SKIP_TYPES.has(rawType)) continue;

    if (CONTAINER_TYPES.has(rawType)) {
      const children = {};
      for (const [k, v] of Object.entries(el)) {
        if (!k.startsWith('#') && !k.startsWith('__') && v && typeof v === 'object' && v['#type']) {
          children[k] = v;
        }
      }
      collectFields(children, acc);
      continue;
    }

    if (el['#webform_element'] === false) continue;
    if (el['#access']          === false) continue;

    let type = normalizeType(rawType);
    if (!RENDERABLE_TYPES.has(type)) type = 'textfield';

    const fieldKey = el['#webform_key'] ?? key;
    acc.push([fieldKey, el, type]);
  }

  return acc;
};

const selectorName = (selector) => {
  const match = String(selector).match(/name=["']([^"']+)["']/);
  return match?.[1] || '';
};

const conditionMatches = (formData, name, expected) => {
  if (!name || !expected || typeof expected !== 'object') return false;
  const current = formData?.[name];
  if (Object.prototype.hasOwnProperty.call(expected, 'value')) {
    return String(current ?? '') === String(expected.value);
  }
  if (Object.prototype.hasOwnProperty.call(expected, 'checked')) {
    return Boolean(current) === Boolean(expected.checked);
  }
  return false;
};

/** Drupal #states used by the live forms are empty. This still honors visible/required rules when present. */
export const parseStates = (states) => {
  if (!states || typeof states !== 'object') return [];
  return Object.entries(states).map(([effect, condition]) => ({ effect, condition }));
};

export const fieldIsVisible = (field, formData) => {
  const rules = field?.states || [];
  for (const rule of rules) {
    const condition = rule.condition;
    if (!condition || typeof condition !== 'object' || Array.isArray(condition)) continue;
    const checks = Object.entries(condition).map(([selector, expected]) => (
      conditionMatches(formData, selectorName(selector), expected)
    ));
    if (checks.length === 0) continue;
    const matched = checks.every(Boolean);
    if (rule.effect === 'visible' && !matched) return false;
    if ((rule.effect === 'invisible' || rule.effect === 'hidden') && matched) return false;
  }
  return true;
};

export const fieldIsRequired = (field, formData) => {
  if (!fieldIsVisible(field, formData)) return false;
  let required = Boolean(field.required);
  for (const rule of field?.states || []) {
    const condition = rule.condition;
    if (!condition || typeof condition !== 'object' || Array.isArray(condition)) continue;
    const matched = Object.entries(condition).every(([selector, expected]) => (
      conditionMatches(formData, selectorName(selector), expected)
    ));
    if (!matched) continue;
    if (rule.effect === 'required') required = true;
    if (rule.effect === 'optional') required = false;
  }
  return required;
};

const inferFileConstraints = (description) => {
  const text = description || '';
  const extMatch = text.match(/الملفات المسموح بها:\s*([^.]+)/);
  const extensions = extMatch
    ? extMatch[1].split(/[\s,]+/).map((ext) => ext.trim().toLowerCase()).filter(Boolean)
    : [];
  const sizeMatch = text.match(/(\d+(?:\.\d+)?)\s*ميجا/);
  return {
    extensions,
    maxFilesize: sizeMatch ? Number(sizeMatch[1]) : undefined,
  };
};

export const parseOptions = (el) => {
  const raw = el['#options'];
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw)
    .filter(([value]) => value !== '_none_')
    .map(([value, label]) => ({ value, label: label != null ? String(label) : String(value) }));
};

/**
 * Drupal often returns titles/descriptions as nested render arrays, e.g.
 * {#markup: "..."} or {content: {#markup: "..."}}. Flatten to a plain string.
 */
export const normalizeDrupalText = (value) => {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (typeof value !== 'object') return '';

  if (typeof value['#markup'] === 'string') {
    return normalizeDrupalText(value['#markup']);
  }
  if (typeof value.content === 'string') {
    return normalizeDrupalText(value.content);
  }
  if (value.content && typeof value.content === 'object') {
    return normalizeDrupalText(value.content);
  }
  if (typeof value.file_upload_help === 'string') {
    return normalizeDrupalText(value.file_upload_help);
  }
  if (value.file_upload_help && typeof value.file_upload_help === 'object') {
    return normalizeDrupalText(value.file_upload_help);
  }

  for (const nested of Object.values(value)) {
    if (nested && typeof nested === 'object') {
      const text = normalizeDrupalText(nested);
      if (text) return text;
    }
  }

  return '';
};

/**
 * @param {object} rawSchema - Raw JSON from `GET /webform_rest/{id}/elements`
 * @returns {Array<object>} Flat field list sorted by Drupal weight
 */
export const buildFieldList = (rawSchema) => {
  const root = unwrap(rawSchema);
  const collected = collectFields(root);

  const byKey = new Map();
  for (const [key, el, type] of collected) {
    byKey.set(key, { key, el, type });
  }

  const fields = [...byKey.values()].map(({ key, el, type }) => {
    const description = normalizeDrupalText(el['#description']);
    const inferred = type === 'file' ? inferFileConstraints(description) : { extensions: [], maxFilesize: undefined };
    const listedExtensions = el['#file_extensions']
      ? el['#file_extensions'].split(/[\s,]+/).map((ext) => ext.trim().toLowerCase()).filter(Boolean)
      : inferred.extensions;
    return {
      key,
      type,
      title:        normalizeDrupalText(el['#title']),
      placeholder:  normalizeDrupalText(el['#placeholder']),
      required:     Boolean(el['#required']),
      requiredError:normalizeDrupalText(el['#required_error']),
      description,
      options:      ['select', 'radios', 'checkboxes'].includes(type) ? parseOptions(el) : [],
      defaultValue: el['#default_value'],
      multiple:     Boolean(el['#multiple']),
      states:       parseStates(el['#states']),
      fileAccept:   listedExtensions.length
        ? listedExtensions.map((ext) => `.${ext.replace(/^\./, '')}`).join(',')
        : undefined,
      maxFilesize:  el['#max_filesize'] ? Number(el['#max_filesize']) : inferred.maxFilesize,
      weight: Number(el['#weight'] ?? 0),
    };
  });

  fields.sort((a, b) => a.weight - b.weight);
  return fields;
};

/** Convenience lookup: field key → parsed field metadata. */
export const buildFieldMap = (rawSchema) =>
  new Map(buildFieldList(rawSchema).map((field) => [field.key, field]));
