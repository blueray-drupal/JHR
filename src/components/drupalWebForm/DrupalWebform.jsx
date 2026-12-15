/**
 * DrupalWebform.jsx
 *
 * A fully dynamic, reusable React component that renders and submits
 * any Drupal webform — no hardcoded fields, no project-specific logic.
 *
 * Requires:
 *   - webform_rest Drupal module
 *   - ./drupalWebformApi  (fetchWebformElements, submitWebform, submitWebformWithFile)
 *   - ./DrupalWebform.css
 *   - sweetalert2  (npm install sweetalert2)
 *
 * Supported field types:
 *   textfield, email, tel, url, number, date, datetime,
 *   textarea, select, radios, checkboxes, file, hidden
 *
 * Basic usage:
 *   <DrupalWebform webformId="contact_us" />
 *
 * Advanced usage:
 *   <DrupalWebform
 *     webformId="partnership_application"
 *     submitLabel="Apply Now"
 *     fieldOrder={['name', 'email', 'message']}
 *     fieldRows={[['first_name', 'last_name'], ['email', 'phone']]}
 *     excludeFields={['internal_ref']}
 *     extraData={{ source: 'homepage' }}
 *     submitKeyMap={{ mail: 'email' }}
 *     messages={{ successTitle: 'Done!', successText: 'We will be in touch.' }}
 *     onSuccess={(response) => navigate('/thank-you')}
 *     onError={(err) => console.error(err)}
 *   />
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import TranslationUnavailable from '../translation/TranslationUnavailable';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { fetchWebformElements, submitWebform, submitWebformWithFile } from '../../services/api/drupalWebformApi';
import { buildFieldList, fieldIsRequired, fieldIsVisible } from '../../utils/webformSchema';
import { saveFormConfirmation } from '../../utils/formConfirmation';
import {
  isNationalIdField,
  isValidNationalId,
  isValidPhone,
  sanitizeNationalId,
  sanitizePhone,
} from '../../utils/formInput';
import { useLanguage } from '../../context/LanguageContext';
import { hasEnglishEntry } from '../../i18n/dictionary';
import { containsArabic } from '../../utils/contentLanguage';
import './DrupalWebform.css';

const PHONE_EXAMPLE = 'مثال: 0791234567';
const SUCCESS_MESSAGE = 'تم الإرسال بنجاح';

const BIRTH_DATE = /ميلاد|تاريخ\s*الولادة|birth|dob/i;
const SUBMISSION_DATE = /تاريخ\s*(تقديم|تعبئة)|تاريخ\s*الطلب|تاريخ\s*الإرسال|submission|application_date|request_date/i;
const TODAY_TOKEN = /\[current-date|\[date:|today|now/i;

export const jordanTodayISO = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Amman',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const isBirthDateField = (field) => BIRTH_DATE.test(`${field.key} ${field.title || ''}`);
const isSubmissionDateField = (field) => (
  !isBirthDateField(field) && SUBMISSION_DATE.test(`${field.key} ${field.title || ''}`)
);
const isPhoneField = (field) => {
  if (field.type !== 'tel') return false;
  return /phone|هاتف|خلوي|tel/i.test(`${field.key} ${field.title || ''}`)
    && !/fax|فاكس/i.test(`${field.key} ${field.title || ''}`);
};

const getInitialValue = (field) => {
  const { type, defaultValue, multiple = false } = field;
  if (type === 'file') return multiple ? [] : null;
  if (type === 'checkbox') return Boolean(defaultValue);
  if (type === 'checkboxes') {
    if (Array.isArray(defaultValue)) return defaultValue.filter(Boolean).map(String);
    if (defaultValue && typeof defaultValue === 'object') {
      return Object.entries(defaultValue).filter(([, v]) => Boolean(v)).map(([k]) => String(k));
    }
    return [];
  }

  const token = typeof defaultValue === 'string' ? defaultValue.trim() : '';
  const todayToken = TODAY_TOKEN.test(token);
  if (type === 'date' || type === 'datetime') {
    if (isBirthDateField(field)) {
      return todayToken || token === '' ? '' : token.slice(0, type === 'date' ? 10 : 16);
    }
    if (todayToken || (isSubmissionDateField(field) && !token)) {
      const today = jordanTodayISO();
      return type === 'datetime' ? `${today}T00:00` : today;
    }
  }

  if (defaultValue !== undefined && defaultValue !== null && defaultValue !== false && token !== '') {
    return String(defaultValue);
  }
  return '';
};

const getInitialFormData = (fields) =>
  Object.fromEntries(
    fields.map((field) => [field.key, getInitialValue(field)])
  );

// ─── Field Ordering & Layout ──────────────────────────────────────────────────

const resolveFieldSpecifier = (specifier, fields) => {
  if (typeof specifier === 'string') return specifier;
  if (Array.isArray(specifier)) {
    return specifier.find((candidate) => fields.some((field) => field.key === candidate)) ?? null;
  }
  return null;
};

const applyFieldOrder = (fields, fieldOrder) => {
  if (!fieldOrder?.length) return fields;
  const resolvedOrder = fieldOrder
    .map((specifier) => resolveFieldSpecifier(specifier, fields))
    .filter(Boolean);
  const indexMap = new Map(resolvedOrder.map((key, i) => [key, i]));
  return [...fields].sort((a, b) => {
    const ia = indexMap.get(a.key) ?? Number.MAX_SAFE_INTEGER;
    const ib = indexMap.get(b.key) ?? Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return a.weight - b.weight;
  });
};

const buildChunks = (fields, fieldRows) => {
  if (!fieldRows?.length) return fields.map((field) => ({ kind: 'field', field }));

  const pairSet = new Set(
    fieldRows
      .map(([a, b]) => [resolveFieldSpecifier(a, fields), resolveFieldSpecifier(b, fields)])
      .filter(([a, b]) => a && b)
      .map(([a, b]) => `${a}|${b}`)
  );
  const chunks = [];
  let i = 0;
  while (i < fields.length) {
    const current = fields[i];
    const next    = fields[i + 1];
    if (next && pairSet.has(`${current.key}|${next.key}`)) {
      chunks.push({ kind: 'row', fields: [current, next] });
      i += 2;
    } else {
      chunks.push({ kind: 'field', field: current });
      i += 1;
    }
  }
  return chunks;
};

// ─── Submission Payload Builder ───────────────────────────────────────────────

const buildPayload = (fields, formData, submitKeyMap = {}) => {
  const out = {};

  for (const { key, type, required } of fields) {
    if (type === 'file') continue;
    if (type === 'hidden') {
      out[submitKeyMap[key] ?? key] = formData[key] ?? '';
      continue;
    }

    const outKey = submitKeyMap[key] ?? key;
    const val    = formData[key] ?? formData[outKey];

    if (type === 'checkbox') {
      if (val) out[outKey] = 1;
      continue;
    }

    if (type === 'checkboxes') {
      const arr = Array.isArray(val) ? val.filter(Boolean) : [];
      if (arr.length === 0 && !required) continue;
      out[outKey] = arr;
      continue;
    }

    if (type === 'select') {
      const s = (val ?? '').toString().trim();
      if (s === '' || s === '_none_') continue;
      out[outKey] = s;
      continue;
    }

    if (val === undefined || val === null) continue;

    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed === '' && !required) continue;
      if (type === 'url' && trimmed === '') continue;
      out[outKey] = val;
      continue;
    }

    out[outKey] = val;
  }

  return out;
};

// ─── Validation ───────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const cleanTitle = (title) => String(title || "هذا الحقل").replace(/\*/g, "").replace(/\s+/g, " ").trim();

const messageText = (message, title) => (
  typeof message === "function" ? message(cleanTitle(title)) : message
);

const focusFirstInvalid = (validationErrors) => {
  const firstKey = Object.keys(validationErrors)[0];
  if (!firstKey) return;

  window.requestAnimationFrame(() => {
    const byId = document.getElementById(firstKey);
    const group = document.getElementById(`${firstKey}-group`);
    const target = byId || group?.querySelector("input, select, textarea") || group;
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.focus({ preventScroll: true });
  });
};

const validateForm = (fields, formData, excludeSet, messages) => {
  const errors = {};

  for (const field of fields) {
    const { key, type, title, requiredError } = field;
    if (excludeSet?.has(key)) continue;
    if (type === 'hidden') continue;
    if (!fieldIsVisible(field, formData)) continue;
    const required = fieldIsRequired(field, formData);

    const customMsg = requiredError || null;
    const reqMsg = customMsg ?? (
      type === "file"
        ? messageText(messages.fileRequired, title)
        : (type === "radios" || type === "select" || type === "checkboxes")
          ? messageText(messages.choiceRequired, title)
          : type === "checkbox"
            ? messageText(messages.confirmRequired, title)
            : messageText(messages.fieldRequired, title)
    );

    if (type === 'file') {
      const files = Array.isArray(formData[key])
        ? formData[key]
        : formData[key] instanceof File
          ? [formData[key]]
          : [];
      if (required && files.length === 0) errors[key] = reqMsg;
      else if (files.length > 0) {
        if (field.maxFilesize && files.some((file) => file.size > field.maxFilesize * 1024 * 1024)) {
          errors[key] = messages.fileTooLarge(cleanTitle(title), field.maxFilesize);
        } else if (field.fileAccept) {
          const allowed = field.fileAccept.split(',').map((ext) => ext.replace(/^\./, '').toLowerCase()).filter(Boolean);
          const invalid = files.some((file) => {
            const ext = file.name.split('.').pop()?.toLowerCase() || '';
            return !allowed.includes(ext);
          });
          if (invalid) errors[key] = messages.fileType(cleanTitle(title), allowed.join('، '));
        }
      }
      continue;
    }

    if (type === 'checkbox') {
      if (required && !formData[key]) errors[key] = reqMsg;
      continue;
    }

    if (type === 'checkboxes') {
      const arr = formData[key];
      if (required && !(Array.isArray(arr) && arr.length > 0)) errors[key] = reqMsg;
      continue;
    }

    const raw   = formData[key] ?? '';
    const value = typeof raw === 'string' ? raw.trim() : String(raw).trim();

    if (required && !value) { errors[key] = reqMsg; continue; }

    if (type === 'email' && value && !EMAIL_RE.test(value)) {
      errors[key] = customMsg ?? messageText(messages.invalidEmail, title);
      continue;
    }

    if (isNationalIdField(field) && value && !isValidNationalId(sanitizeNationalId(value))) {
      errors[key] = customMsg ?? messageText(messages.invalidNationalId, title);
      continue;
    }

    if ((type === 'tel' || type === 'phone' || isPhoneField(field)) && value && !isValidPhone(value)) {
      errors[key] = customMsg ?? messageText(messages.invalidPhone, title);
      continue;
    }

    if (type === 'url' && value) {
      try { new URL(value); } catch {
        errors[key] = customMsg ?? messageText(messages.invalidUrl, title);
      }
    }
  }

  return errors;
};

// ─── Default Messages ─────────────────────────────────────────────────────────

const DEFAULT_MESSAGES = {
  loading:       'Loading form…',
  loadError:     'Failed to load the form. Please try again.',
  empty:         'This form has no fields.',
  successTitle:  'Submitted successfully',
  successText:   'Thank you. We will be in touch soon.',
  errorTitle:    'تعذر الإرسال',
  errorGeneric:  'تعذر الإرسال. تحقق من الاتصال ثم أعد المحاولة.',
  submitting:    'Submitting…',
  submitLabel:   'Submit',
  ok:            'OK',
  fieldRequired: (title) => `أدخل ${title}`,
  choiceRequired: (title) => `اختر ${title}`,
  fileRequired: (title) => `اختر ملفاً في حقل ${title}`,
  confirmRequired: (title) => `يجب تحديد ${title} قبل الإرسال`,
  invalidEmail: (title) => `أدخل بريداً إلكترونياً صحيحاً في حقل ${title}`,
  invalidPhone: (title) => `أدخل رقم هاتف صحيحاً في حقل ${title}، مثل 0791234567`,
  invalidNationalId: (title) => `أدخل ${title} بأرقام فقط`,
  invalidUrl: (title) => `أدخل رابطاً صحيحاً يبدأ بـ http في حقل ${title}`,
  fileTooLarge: (title, max) => `حجم الملف في حقل ${title} يجب ألا يتجاوز ${max} ميجابايت`,
  fileType: (title, types) => `نوع الملف في حقل ${title} يجب أن يكون ${types}`,
  requiredNote: 'الحقول المميزة بنجمة (*) إلزامية',
  requiredMark: 'إلزامي',
  phoneExample: PHONE_EXAMPLE,
  successMessage: SUCCESS_MESSAGE,
  referenceLabel: 'رقم المرجع',
  confirmTitle: 'هل أنت متأكد من إرسال النموذج؟',
  confirmSend: 'تأكيد الإرسال',
  cancelLabel: 'إلغاء',
};

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * DrupalWebform
 *
 * @param {string}   webformId       - Drupal webform machine name (required)
 * @param {string}   [submitLabel]   - Submit button text
 * @param {string[]} [fieldOrder]    - Explicit display order of field keys
 * @param {Array[]}  [fieldRows]     - Pairs to render side-by-side: [['a','b'],['c','d']]
 * @param {string[]} [excludeFields] - Field keys to hide
 * @param {object}   [submitKeyMap]  - { reactKey: drupalKey } — rename keys in POST body
 * @param {object}   [extraData]     - Extra key/value pairs merged into every submission
 * @param {object}   [messages]      - Override any default UI strings
 * @param {string}   [className]     - Additional class on the <form> element
 * @param {object}   [fieldOverrides]- Partial field metadata overrides by field key
 * @param {object}   [afterFields]   - Optional content after a field: { fieldKey: ReactNode }
 * @param {React.ReactNode} [beforeActions] - Optional content rendered after fields, before submit
 * @param {React.ReactNode} [submitIcon] - Optional icon rendered inside submit button
 * @param {object}   [swalProps]     - Extra SweetAlert2 options merged into every Swal.fire() call
 * @param {Function} [beforeSubmit]  - Return false to cancel submit after field validation
 * @param {Function} [onSuccess]     - Called with Drupal response after success
 * @param {Function} [onError]       - Called with Error object on submission failure
 */
const DrupalWebform = ({
  webformId,
  submitLabel,
  fieldOrder,
  fieldRows,
  excludeFields,
  submitKeyMap,
  extraData,
  messages: messagesProp,
  className,
  style,
  fieldOverrides,
  afterFields,
  beforeActions,
  submitIcon,
  swalProps,
  beforeSubmit,
  onSuccess,
  onError,
}) => {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const submitButtonRef = useRef(null);
  const messages = useMemo(
    () => ({ ...DEFAULT_MESSAGES, ...messagesProp }),
    [messagesProp]
  );

  const [fields,     setFields]     = useState([]);
  const [formData,   setFormData]   = useState({});
  const [errors,     setErrors]     = useState({});
  const [loading,    setLoading]    = useState(true);
  const [loadError,  setLoadError]  = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const excludeSet = useMemo(
    () => (excludeFields?.length ? new Set(excludeFields) : null),
    [excludeFields]
  );

  // ── Load schema ─────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadError(null);

      try {
        // ✅ No baseUrl — axios.config.js owns the base URL
        const raw  = await fetchWebformElements(webformId);
        const list = buildFieldList(raw);

        if (!cancelled) {
          setFields(list);
          setFormData(getInitialFormData(list));
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err.message || messages.loadError;
          setLoadError(msg);
          Swal.fire({ icon: 'error', title: t(messages.errorTitle), text: t(msg), confirmButtonText: t(messages.ok), ...swalProps });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [webformId]);

  // ── Derived display list ──────────────────────────────────────────────────
  const displayFields = useMemo(() => {
    let visible = fields.filter((f) => f.type !== 'hidden' && fieldIsVisible(f, formData));
    if (excludeSet) visible = visible.filter((f) => !excludeSet.has(f.key));
    visible = visible.map((field) => ({
      ...field,
      ...(fieldOverrides?.[field.key] ?? {}),
      required: fieldIsRequired(
        { ...field, ...(fieldOverrides?.[field.key] ?? {}) },
        formData,
      ),
    }));
    return applyFieldOrder(visible, fieldOrder);
  }, [fields, fieldOrder, excludeSet, fieldOverrides, formData]);

  const chunks = useMemo(
    () => buildChunks(displayFields, fieldRows),
    [displayFields, fieldRows]
  );

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleChange = (key, value) => {
    const field = fields.find((item) => item.key === key);
    let next = value;
    if (field && (field.type === 'tel' || isPhoneField(field))) next = sanitizePhone(value);
    if (field && isNationalIdField(field)) next = sanitizeNationalId(value);
    setFormData((prev) => ({ ...prev, [key]: next }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const handleCheckbox = (key, optionValue, checked) => {
    setFormData((prev) => {
      const current = Array.isArray(prev[key]) ? [...prev[key]] : [];
      if (checked) { if (!current.includes(optionValue)) current.push(optionValue); }
      else { const idx = current.indexOf(optionValue); if (idx >= 0) current.splice(idx, 1); }
      return { ...prev, [key]: current };
    });
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const activeFields = displayFields.filter((field) => fieldIsVisible(field, formData));
    const validationErrors = validateForm(activeFields, formData, excludeSet, messages);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      focusFirstInvalid(validationErrors);
      return;
    }

    const confirmation = await Swal.fire({
      ...swalProps,
      title: t(messages.confirmTitle),
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: t(messages.confirmSend),
      cancelButtonText: t(messages.cancelLabel),
      allowEscapeKey: true,
      focusCancel: true,
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed) {
      window.requestAnimationFrame(() => submitButtonRef.current?.focus());
      return;
    }

    if (beforeSubmit) {
      const allowed = await beforeSubmit();
      if (allowed === false) {
        window.requestAnimationFrame(() => submitButtonRef.current?.focus());
        return;
      }
    }

    setSubmitting(true);
    setErrors({});

    try {
      const payload = {
        ...buildPayload(activeFields, formData, submitKeyMap),
        ...(extraData ?? {}),
      };

      const fileData = {};
      for (const { key, type, multiple } of activeFields) {
        if (type !== 'file') continue;
        const value = formData[key];
        if (multiple) {
          const files = Array.isArray(value)
            ? value.filter((f) => f instanceof File)
            : value instanceof File
              ? [value]
              : [];
          if (files.length > 0) fileData[key] = files;
        } else if (value instanceof File) {
          fileData[key] = value;
        }
      }

      let response;
      if (Object.keys(fileData).length > 0) {
        response = await submitWebformWithFile(webformId, payload, fileData);
      } else {
        response = await submitWebform(webformId, payload);
      }

      const reference = response?.sid != null && String(response.sid).trim() && String(response.sid).length <= 40
        ? String(response.sid).trim()
        : '';
      saveFormConfirmation({
        message: t(messages.successMessage),
        detail: messages.successText && messages.successText !== messages.successMessage ? t(messages.successText) : '',
        reference,
        referenceLabel: t(messages.referenceLabel),
      });
      onSuccess?.(response);
      navigate('/');
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setErrors(err.fieldErrors);
        focusFirstInvalid(err.fieldErrors);
      }

      Swal.fire({
        icon: 'error',
        title: t(messages.errorTitle),
        text: t(messages.errorGeneric),
        confirmButtonText: t(messages.ok),
        ...swalProps,
      });
      onError?.(err);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render helpers ────────────────────────────────────────────────────────
  const renderRequiredMark = (required) => {
    if (!required) return null;
    return (
      <>
        <span className="dwf-required" aria-hidden="true"> *</span>
        <span className="dwf-required-text"> {t(messages.requiredMark)}</span>
      </>
    );
  };

  const renderField = (field) => {
    if (field.type === 'hidden') return null;
    const hasError = Boolean(errors[field.key]);
    const fieldId  = field.key;
    const errorId = `${fieldId}-error`;
    const exampleId = `${fieldId}-example`;
    const showPhoneExample = isPhoneField(field);
    const describedBy = [
      field.description && field.type !== "checkbox" ? `${fieldId}-desc` : null,
      showPhoneExample ? exampleId : null,
      field.type === "file" && (field.fileAccept || field.description || field.maxFilesize) ? `${fieldId}-hint` : null,
      hasError ? errorId : null,
    ].filter(Boolean).join(" ") || undefined;
    const fileHint = field.description
      || [
        field.fileAccept ? `${t('الملفات المسموح بها')}: ${field.fileAccept.replaceAll('.', '')}` : '',
        field.maxFilesize ? `الحد الأقصى لحجم الملف ${field.maxFilesize} ميجابايت` : '',
      ].filter(Boolean).join('. ');

    return (
      <div key={field.key} className="dwf-field">
        {field.type !== 'checkboxes' && field.type !== 'radios' && field.type !== 'checkbox' && (
          <label className="dwf-label" htmlFor={fieldId}>
            {field.title}
            {renderRequiredMark(field.required)}
          </label>
        )}

        {field.description && field.type !== 'checkbox' && field.type !== 'file' && (
          <span id={`${fieldId}-desc`} className="dwf-description">{field.description}</span>
        )}
        {showPhoneExample && (
          <span id={exampleId} className="dwf-example">{t(messages.phoneExample)}</span>
        )}

        {field.type === 'textarea' ? (
          <textarea
            id={fieldId}
            className={`dwf-textarea${hasError ? ' dwf-textarea--error' : ''}`}
            placeholder={field.placeholder || undefined}
            value={formData[field.key] ?? ''}
            onChange={(e) => handleChange(field.key, e.target.value)}
            aria-invalid={hasError || undefined}
            aria-required={field.required}
            aria-describedby={describedBy}
          />
        ) : field.type === 'select' ? (
          <select
            id={fieldId}
            className={`dwf-select${hasError ? ' dwf-select--error' : ''}`}
            value={formData[field.key] ?? ''}
            onChange={(e) => handleChange(field.key, e.target.value)}
            aria-invalid={hasError || undefined}
            aria-required={field.required}
            aria-describedby={describedBy}
          >
            <option value="">— {field.placeholder || 'Select'} —</option>
            {field.options.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        ) : field.type === 'radios' ? (
          <fieldset
            id={`${fieldId}-group`}
            className="dwf-fieldset"
            aria-required={field.required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
          >
            <legend className="dwf-legend">
              {field.title}
              {renderRequiredMark(field.required)}
            </legend>
            <div className="dwf-radios">
              {field.options.map((opt) => (
                <label key={opt.value} className="dwf-radio-label">
                  <input type="radio" className="dwf-radio" name={field.key} value={opt.value}
                    checked={(formData[field.key] ?? '') === opt.value}
                    onChange={() => handleChange(field.key, opt.value)}
                    aria-invalid={hasError || undefined}
                    aria-describedby={describedBy} />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : field.type === 'checkboxes' ? (
          <fieldset
            id={`${fieldId}-group`}
            className="dwf-fieldset"
            aria-required={field.required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
          >
            <legend className="dwf-legend">
              {field.title}
              {renderRequiredMark(field.required)}
            </legend>
            <div className="dwf-checkboxes">
              {field.options.map((opt) => (
                <label key={opt.value} className="dwf-checkbox-label">
                  <input type="checkbox" className="dwf-checkbox"
                    checked={Array.isArray(formData[field.key]) && formData[field.key].includes(opt.value)}
                    onChange={(e) => handleCheckbox(field.key, opt.value, e.target.checked)}
                    aria-invalid={hasError || undefined}
                    aria-describedby={describedBy} />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : field.type === 'checkbox' ? (
          <label className="dwf-checkbox-label dwf-checkbox-label--single" htmlFor={fieldId}>
            <input
              id={fieldId}
              type="checkbox"
              className="dwf-checkbox"
              checked={Boolean(formData[field.key])}
              onChange={(e) => handleChange(field.key, e.target.checked)}
              aria-invalid={hasError || undefined}
              aria-required={field.required}
              aria-describedby={describedBy}
            />
            <span>
              {field.description || field.title}
              {renderRequiredMark(field.required)}
            </span>
          </label>
        ) : field.type === 'file' ? (
          <label className="dwf-file-label" htmlFor={fieldId}>
            <input
              id={fieldId}
              type="file"
              className="dwf-file-input"
              accept={field.fileAccept || '.jpg,.jpeg,.png,.pdf'}
              multiple={Boolean(field.multiple)}
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (field.multiple) handleChange(field.key, files);
                else handleChange(field.key, files[0] ?? null);
              }}
              aria-invalid={hasError || undefined}
              aria-required={field.required}
              aria-describedby={describedBy}
            />
            <span className="dwf-file-text">
              {Array.isArray(formData[field.key]) && formData[field.key].length > 0
                ? formData[field.key].map((f) => f.name).join(', ')
                : formData[field.key] instanceof File
                  ? formData[field.key].name
                  : field.placeholder || t('اضغط لاختيار ملف')}
            </span>
            {(fileHint) && (
              <span id={`${fieldId}-hint`} className="dwf-file-hint">{fileHint}</span>
            )}
          </label>
        ) : (
          <input
            id={fieldId}
            type={
              field.type === 'email'    ? 'email'    :
              field.type === 'tel'     ? 'tel'      :
              field.type === 'url'     ? 'url'      :
              field.type === 'number'  ? 'number'   :
              field.type === 'date'    ? 'date'     :
              field.type === 'datetime'? 'datetime-local' : 'text'
            }
            className={`dwf-input${hasError ? ' dwf-input--error' : ''}`}
            placeholder={field.placeholder || undefined}
            value={formData[field.key] ?? ''}
            step={field.type === 'number' ? 'any' : undefined}
            inputMode={
              isNationalIdField(field) ? 'numeric' :
              field.type === 'tel' || isPhoneField(field) ? 'tel' :
              undefined
            }
            dir={isNationalIdField(field) || field.type === 'tel' || isPhoneField(field) ? 'ltr' : undefined}
            onChange={(e) => handleChange(field.key, e.target.value)}
            aria-invalid={hasError || undefined}
            aria-required={field.required}
            aria-describedby={describedBy}
          />
        )}

        {hasError && (
          <span id={errorId} role="alert" className="dwf-error">{t(errors[field.key])}</span>
        )}
      </div>
    );
  };

  const renderAfterField = (fieldKey) => {
    const content = afterFields?.[fieldKey];
    if (!content) return null;
    return <React.Fragment key={`after-${fieldKey}`}>{content}</React.Fragment>;
  };

  const renderChunk = (chunk) => {
    if (chunk.kind === 'row') {
      return (
        <React.Fragment key={`row-${chunk.fields[0].key}-${chunk.fields[1].key}`}>
          <div className="dwf-row">
            {chunk.fields.map(renderField)}
          </div>
          {chunk.fields.map((field) => renderAfterField(field.key))}
        </React.Fragment>
      );
    }
    return (
      <React.Fragment key={chunk.field.key}>
        {renderField(chunk.field)}
        {renderAfterField(chunk.field.key)}
      </React.Fragment>
    );
  };

  // ── State renders ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="dwf dwf--loading" role="status" aria-live="polite">
        <span className="dwf-spinner" aria-hidden="true" />
        <span>{t(messages.loading)}</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="dwf dwf--error" role="alert">
        <p className="dwf-message dwf-message--error">{t(loadError)}</p>
      </div>
    );
  }

  if (fields.length === 0) {
    return (
      <div className="dwf dwf--empty">
        <p className="dwf-message">{t(messages.empty)}</p>
      </div>
    );
  }

  const formHasUntranslatedLabels = lang === 'en' && fields.some(
    (field) => containsArabic(field.title) && !hasEnglishEntry(field.title)
  );
  if (formHasUntranslatedLabels) return <TranslationUnavailable />;

  return (
    <form
      className={['dwf', className].filter(Boolean).join(' ')}
      style={style}
      onSubmit={handleSubmit}
      noValidate
    >
      <p id="dwf-required-note" className="dwf-required-note">{t(messages.requiredNote)}</p>
      <div className="dwf-fields">
        {chunks.map(renderChunk)}
      </div>
      {beforeActions}
      <div className="dwf-actions">
        <button ref={submitButtonRef} type="submit" className="dwf-btn" disabled={submitting} aria-busy={submitting}>
          {submitIcon ? <span className="dwf-btn-icon" aria-hidden="true">{submitIcon}</span> : null}
          {submitting ? t(messages.submitting) : (submitLabel ?? t(messages.submitLabel))}
        </button>
      </div>
    </form>
  );
};

export default DrupalWebform;
