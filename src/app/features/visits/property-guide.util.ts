export { hasRichContent as guideHasBody, richContentHtml as guideBodyHtml } from '../../shared/rich-text/rich-content.util';
/**
 * Labels for standard entries' fields, mirroring PROPERTY_GUIDE_STANDARD in Manila.Platform (libs/shared stays.ts).
 * A key not listed here (a field added there later) falls back to its words: "quietHours" → "Quiet hours".
 */
const GUIDE_FIELD_LABELS: Readonly<Record<string, string>> = {
  network: 'Network name',
  password: 'Password',
  steps: 'Steps',
  where: 'Where to park',
  cars: 'How many cars',
  quietHours: 'Quiet hours',
  pets: 'Pets',
  smoking: 'Smoking',
  maxGuests: 'Most guests',
  other: 'Other rules',
  pickupDay: 'Pickup day',
  bins: 'Where the bins go',
  name: 'Name',
  phone: 'Phone',
  textOk: 'Texting OK?',
};

/** A standard entry's filled-in fields as label and value, in the order they were stored. */
export function guideFields(fields: Record<string, string> | null | undefined): { key: string; label: string; value: string }[] {
  return Object.entries(fields ?? {})
    .filter(([, v]) => typeof v === 'string' && v.trim())
    .map(([key, value]) => {
      const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
      return { key, label: GUIDE_FIELD_LABELS[key] ?? words.charAt(0).toUpperCase() + words.slice(1), value: value.trim() };
    });
}
