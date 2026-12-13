const STORAGE_KEY = "jhr-form-confirmation";

export function saveFormConfirmation(confirmation) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(confirmation));
}

export function takeFormConfirmation() {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(STORAGE_KEY);
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.message !== "string" || !parsed.message.trim()) return null;
    return parsed;
  } catch {
    return null;
  }
}
