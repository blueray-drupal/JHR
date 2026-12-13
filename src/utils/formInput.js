const INDIC_DIGITS = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

export const PHONE_MIN_DIGITS = 7;
export const PHONE_MAX_DIGITS = 15;

export function normalizeIndicDigits(value) {
  return String(value ?? '').replace(/[٠-٩۰-۹]/g, (char) => INDIC_DIGITS[char] ?? char);
}

export function sanitizePhone(value) {
  const normalized = normalizeIndicDigits(value);
  let result = '';
  for (const char of normalized) {
    if (char >= '0' && char <= '9') {
      result += char;
    } else if (char === '+' && result.length === 0) {
      result += char;
    } else if (char === ' ' || char === '-' || char === '(' || char === ')') {
      result += char;
    }
  }
  return result;
}

export function phoneDigitCount(value) {
  return sanitizePhone(value).replace(/\D/g, '').length;
}

export function isValidPhone(value) {
  const digits = phoneDigitCount(value);
  return digits >= PHONE_MIN_DIGITS && digits <= PHONE_MAX_DIGITS;
}

export function sanitizeNationalId(value) {
  return normalizeIndicDigits(value).replace(/\D/g, '');
}

export function isValidNationalId(value) {
  return /^\d+$/.test(String(value ?? ''));
}

export function isNationalIdField(field) {
  return /national_number|national_id|الرقم الوطني|رقم وطني/i.test(`${field?.key || ''} ${field?.title || ''}`);
}

export function isPhoneDataKey(key) {
  const name = String(key || '');
  if (/fax|فاكس/i.test(name)) return false;
  return /phone|هاتف|خلوي|mobile|(^|_)tel($|_)/i.test(name);
}

export function isNationalDataKey(key) {
  return /national_number|national_id/i.test(String(key || ''));
}

export function prepareWebformSubmission(data) {
  const next = { ...data };
  const fieldErrors = {};

  for (const [key, value] of Object.entries(next)) {
    if (typeof value !== 'string') continue;

    if (isPhoneDataKey(key) || /fax|فاكس/i.test(key)) {
      const clean = sanitizePhone(value);
      next[key] = clean;
      if (clean && !isValidPhone(clean)) {
        fieldErrors[key] = 'أدخل رقم هاتف صحيحاً، مثل 0791234567';
      }
    }

    if (isNationalDataKey(key)) {
      const clean = sanitizeNationalId(value);
      next[key] = clean;
      if (String(value).trim() && !isValidNationalId(clean)) {
        fieldErrors[key] = 'أدخل الرقم الوطني بأرقام فقط';
      }
    }
  }

  return { data: next, fieldErrors };
}
