/**
 * Server-side lead validation.
 *
 * The browser validates the form before submitting (assets/js/lead.js). The
 * API repeats the rules because a direct POST must never reach the database
 * with unvalidated data. Field names and limits follow docs/lead-payload.md.
 *
 * @module api/validate
 */

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export const LIMITS = Object.freeze({
  fullName: 120,
  organization: 160,
  role: 80,
  message: 1000,
});

/** Normalize Persian/Arabic digits and common separators to ASCII. */
export function normalizeDigits(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[\s‌\-().]/g, "");
}

function text(value, min, max) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

function mobile(value) {
  let digits = normalizeDigits(value);
  if (/^00989\d{9}$/.test(digits)) digits = `0${digits.slice(4)}`;
  else if (/^\+?989\d{9}$/.test(digits)) digits = `0${digits.replace(/^\+?98/, "")}`;
  else if (/^9\d{9}$/.test(digits)) digits = `0${digits}`;
  return /^09\d{9}$/.test(digits) ? digits : null;
}

function landline(value) {
  const digits = normalizeDigits(value);
  return /^0[1-8]\d{9}$/.test(digits) ? digits : null;
}

function email(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (trimmed.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) ? trimmed : null;
}

/**
 * @param {unknown} input Parsed JSON body.
 * @returns {{valid: true, value: object} | {valid: false, errors: string[]}}
 */
export function validateLead(input) {
  const errors = [];
  const body = input !== null && typeof input === "object" && !Array.isArray(input) ? input : null;
  if (!body) return { valid: false, errors: ["body"] };

  const fullName = text(body.fullName, 3, LIMITS.fullName);
  const organization = text(body.organization, 2, LIMITS.organization);
  const role = text(body.role ?? "", 0, LIMITS.role);
  const message = text(body.message ?? "", 0, LIMITS.message);
  const normalizedMobile = mobile(body.mobile);
  const normalizedEmail = email(body.email ?? "");
  const normalizedPhone = landline(body.phone ?? "");

  if (!fullName) errors.push("fullName");
  if (!organization) errors.push("organization");
  if (role === null) errors.push("role");
  if (message === null) errors.push("message");
  if (!normalizedMobile) errors.push("mobile");
  if (body.email && !normalizedEmail) errors.push("email");
  if (body.phone && !normalizedPhone) errors.push("phone");
  if (body.consent !== true) errors.push("consent");

  if (errors.length) return { valid: false, errors };
  return {
    valid: true,
    value: {
      fullName,
      organization,
      role: role || null,
      mobile: normalizedMobile,
      email: normalizedEmail || null,
      phone: normalizedPhone || null,
      message: message || null,
    },
  };
}
