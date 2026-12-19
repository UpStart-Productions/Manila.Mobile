/**
 * Typed field formatting aligned with Manila Platform (@upstart/back-office/shared forms.ts,
 * admin money-input and phone-input). Use via shared field components — not copy-pasted per screen.
 */
import type { FormField, FormFileRef } from './models';
import { formatBusinessMoment, formatDay } from './dates';

/** US phone: up to 10 digits; leading 1 dropped. */
export function phoneDigits(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('1')) d = d.slice(1);
  return d.slice(0, 10);
}

/** (503) 555-1234 while typing (partial allowed). */
export function formatPhoneDigits(digits: string): string {
  const d = phoneDigits(digits);
  if (d.length <= 3) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** Stored value: formatted when complete, otherwise trimmed raw (optional field). */
export function phoneForSave(raw: string): string | undefined {
  const d = phoneDigits(raw);
  if (!d) return undefined;
  if (d.length === 10) return formatPhoneDigits(d);
  return raw.trim() || undefined;
}

export function phoneProblem(raw: string): string | null {
  const d = phoneDigits(raw);
  if (!d) return null;
  return d.length === 10 ? null : 'Enter a 10-digit phone number';
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const v = normalizeEmail(email);
  return v.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export function emailProblem(raw: string): string | null {
  const v = normalizeEmail(raw);
  if (!v) return null;
  return isValidEmail(v) ? null : 'Enter a valid email address';
}

/** Display currency (read-only labels). */
export function formatCurrency(value: unknown): string {
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n)) return String(value ?? '');
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function roundMoney(n: number, maxFractionDigits = 2): number {
  const scale = 10 ** maxFractionDigits;
  return Math.round(n * scale) / scale;
}

/** Digits and at most one decimal point while typing (admin money-input). */
export function sanitizeMoneyDraft(raw: string, maxFractionDigits = 2): string {
  let s = raw.replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  if (dot !== -1) {
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '');
    const frac = s.slice(dot + 1);
    if (frac.length > maxFractionDigits) {
      s = s.slice(0, dot + 1 + maxFractionDigits);
    }
  }
  return s;
}

export function parseMoneyDraft(
  raw: string,
  opts: { min?: number; max?: number; maxFractionDigits?: number } = {},
): number | null {
  const min = opts.min ?? 0;
  const maxFractionDigits = opts.maxFractionDigits ?? 2;
  const t = raw.trim();
  if (!t || t === '.') return null;
  let n = Number(t);
  if (!Number.isFinite(n)) return null;
  if (n < min) n = min;
  if (opts.max != null && n > opts.max) n = opts.max;
  return roundMoney(n, maxFractionDigits);
}

export function formatMoneyAmount(n: number | null, fractionDigits = 2): string {
  if (n == null || Number.isNaN(n)) return '';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    useGrouping: false,
  }).format(n);
}

/**
 * An answer as text for a read-only checklist (same as Platform's formatFormValue): option labels, Yes/No for a
 * toggle, a readable date, $ amounts, SSNs masked, photo names. Empty → ''.
 */
export function formAnswerText(field: FormField, value: unknown): string {
  if (field.type === 'CONTENT' || value === null || value === undefined || value === '') return '';
  const label = (id: unknown) => field.options.find((o) => o.id === id)?.label ?? String(id);
  switch (field.type) {
    case 'SINGLE_SELECT':
    case 'BUTTON_BAR':
      return label(value);
    case 'MEASUREMENT':
      return `${value}${field.measurement?.unit ? ` ${field.measurement.unit}` : ''}`;
    case 'ATTESTATION': {
      if (value === true) return 'Confirmed';
      const a = value as { confirmed?: boolean; name?: string; at?: string };
      if (!a || a.confirmed !== true) return '';
      const when = a.at ? formatBusinessMoment(a.at, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
      return `Confirmed by ${a.name ?? 'someone'}${when ? ` on ${when}` : ''}`;
    }
    case 'MULTI_SELECT':
      return Array.isArray(value) ? value.map(label).join(', ') : label(value);
    case 'CHECKBOX':
      return value === true ? 'Yes' : '';
    case 'TOGGLE':
      return value === true ? 'Yes' : value === false ? 'No' : '';
    case 'DATE': {
      // A date answer is a day ("YYYY-MM-DD"): shown by that day, never shifted by a time zone.
      return formatDay(String(value), { month: 'short', day: 'numeric', year: 'numeric' }) || String(value);
    }
    case 'CURRENCY':
      return formatCurrency(value);
    case 'SSN': {
      const d = String(value).replace(/\D/g, '');
      return d.length >= 4 ? `***-**-${d.slice(-4)}` : '';
    }
    case 'FILE':
    case 'PHOTO':
      return Array.isArray(value) ? (value as FormFileRef[]).map((f) => f?.name).filter(Boolean).join(', ') : '';
    case 'GROUP':
      return Array.isArray(value) && value.length ? 'Answered (see Manila on the web)' : '';
    default:
      return String(value);
  }
}

/** "95 to 104 °F", "at least 1 ppm", "up to 120 °F", or '' (Platform measurementRangeText). */
export function measurementRangeText(m: FormField['measurement']): string {
  if (!m) return '';
  const u = m.unit ? ` ${m.unit}` : '';
  const has = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
  if (has(m.min) && has(m.max)) return `${m.min} to ${m.max}${u}`;
  if (has(m.min)) return `at least ${m.min}${u}`;
  if (has(m.max)) return `up to ${m.max}${u}`;
  return '';
}

/** Button bar / Measurement: the answer can fail. */
export function isFailable(field: FormField): boolean {
  return field.type === 'BUTTON_BAR' || field.type === 'MEASUREMENT';
}

/** A failing answer (Platform formAnswerFails): a button marked as failing, or a reading outside the OK range. Empty never fails. */
export function answerFails(field: FormField, value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  if (field.type === 'BUTTON_BAR') return !!field.options.find((o) => o.id === value)?.fails;
  if (field.type === 'MEASUREMENT' && field.measurement) {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return false;
    const { min, max } = field.measurement;
    return (typeof min === 'number' && n < min) || (typeof max === 'number' && n > max);
  }
  return false;
}