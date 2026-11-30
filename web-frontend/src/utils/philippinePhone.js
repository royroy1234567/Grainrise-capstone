/**
 * Partner With Us (+63) Philippine mobile phone helpers.
 * Reused across Miller & Warehouse Branch Management without altering existing stored formats.
 */

export function extractPhPhone10Digits(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("63") && digits.length >= 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length >= 11) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function sanitizePhPhoneInput(value) {
  let v = String(value || "").replace(/\D/g, "");
  if (v.length > 0 && v[0] !== "9") v = v.slice(1);
  if (v.length > 10) v = v.slice(0, 10);
  return v;
}

export function sanitizePhPhonePaste(raw) {
  let pasted = String(raw || "").replace(/\D/g, "");
  if (pasted.startsWith("63")) pasted = pasted.slice(2);
  if (pasted.startsWith("0")) pasted = pasted.slice(1);
  if (pasted.length > 0 && pasted[0] !== "9") return null;
  return pasted.slice(0, 10);
}

export function validatePhPhone10Digits(v) {
  const clean = String(v || "").trim();
  if (!clean) return "Contact number is required.";
  if (clean.length > 0 && clean[0] !== "9") return "Number must start with 9.";
  if (clean.length < 10) {
    const remaining = 10 - clean.length;
    return `${remaining} more digit${remaining !== 1 ? "s" : ""} needed.`;
  }
  return "";
}

export function formatPhPhonePayload(digits10) {
  const clean = String(digits10 || "").replace(/\D/g, "");
  if (!clean) return "";
  return `+63${clean}`;
}
