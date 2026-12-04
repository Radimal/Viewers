/**
 * Radimal: normalize a DICOM PatientName so the same animal matches across
 * senders that format it differently ("Winnie ^Oliveria", "Oliveria^Winnie",
 * "winnie^oliveria"). Lowercases, splits on any non-alphanumeric separator
 * (^, whitespace, commas, ...), drops empty tokens and sorts the rest.
 *
 * Spelling is not fuzzy-matched: "Oliveira" and "Oliveria" stay distinct, so
 * PatientID collisions between different animals are still kept apart.
 */
export function normalizePatientName(val: unknown): string {
  if (val === undefined || val === null || val === '') {
    return '';
  }
  // DICOM JSON PN values arrive as { Alphabetic: 'Family^Given' }.
  const raw = typeof val === 'object' ? (val as { Alphabetic?: unknown }).Alphabetic : val;

  return String(raw ?? '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');
}

export default normalizePatientName;
