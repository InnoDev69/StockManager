export const PHONE_MAX_LENGTH = 30;

const PHONE_CHAR = /^[0-9+\s()\-]$/;

/** Removes characters that are not valid in a phone number and caps the length. */
export function sanitizePhoneInput(raw: string): string {
  let result = "";
  for (const char of raw) {
    if (PHONE_CHAR.test(char)) result += char;
  }
  return result.slice(0, PHONE_MAX_LENGTH);
}

/** Returns a Spanish error message when the phone is invalid, or null when it is valid/empty. */
export function validatePhoneInput(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  if (trimmed.length > PHONE_MAX_LENGTH) {
    return `El teléfono no puede superar los ${PHONE_MAX_LENGTH} caracteres.`;
  }
  if (!/^[0-9+\s()\-]+$/.test(trimmed)) {
    return "El teléfono solo puede incluir números, espacios, +, paréntesis y guiones.";
  }
  if (!/\d/.test(trimmed)) {
    return "El teléfono debe incluir al menos un número.";
  }
  if (trimmed.includes("+") && (!trimmed.startsWith("+") || trimmed.indexOf("+", 1) !== -1)) {
    return "El signo + solo puede ir al inicio del teléfono.";
  }
  const open = (trimmed.match(/\(/g) ?? []).length;
  const close = (trimmed.match(/\)/g) ?? []).length;
  if (open !== close) {
    return "Los paréntesis del teléfono no están balanceados.";
  }
  return null;
}
