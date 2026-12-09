/** Stable tie-break for thumbnail sorts: series number, then series UID. */
export function bySeries(a, b): number {
  const seriesNumberA = parseInt(a?.SeriesNumber) || 0;
  const seriesNumberB = parseInt(b?.SeriesNumber) || 0;
  if (seriesNumberA !== seriesNumberB) {
    return seriesNumberA - seriesNumberB;
  }
  return String(a?.SeriesInstanceUID ?? '').localeCompare(String(b?.SeriesInstanceUID ?? ''));
}

const digits = value => String(value).replace(/\D/g, '');

/** YYYYMMDD (any separators, dots included) + HHMMSS[.frac] (colons allowed) → sortable number. */
function stamp(date, time): number | undefined {
  const day = digits(date ?? '');
  if (day.length !== 8 || time == null || time === '') {
    return undefined;
  }
  const [clock, fraction = ''] = String(time).trim().split('.');
  const value = Number(
    `${day}${digits(clock).slice(0, 6).padEnd(6, '0')}.${digits(fraction) || '0'}`
  );
  return Number.isFinite(value) ? value : undefined;
}

/**
 * When a display set's first image was taken, as YYYYMMDDHHMMSS.frac, from AcquisitionDateTime,
 * else acquisition, content, then series date and time. Undefined when none is recorded.
 */
export function acquiredAt(displaySet): number | undefined {
  const image = displaySet?.instances?.[0] ?? displaySet?.images?.[0] ?? displaySet?.instance;
  if (image?.AcquisitionDateTime) {
    // DT: YYYYMMDDHHMMSS.FFFFFF&ZZXX. Drop the UTC offset, then split date from time.
    const dt = String(image.AcquisitionDateTime)
      .trim()
      .replace(/[+-]\d{4}$/, '');
    const [whole, fraction] = dt.split('.');
    const wholeDigits = digits(whole);
    const value = stamp(
      wholeDigits.slice(0, 8),
      fraction ? `${wholeDigits.slice(8)}.${fraction}` : wholeDigits.slice(8)
    );
    if (value !== undefined) {
      return value;
    }
  }
  return (
    stamp(image?.AcquisitionDate, image?.AcquisitionTime) ??
    stamp(image?.ContentDate, image?.ContentTime) ??
    stamp(displaySet?.SeriesDate ?? image?.SeriesDate, displaySet?.SeriesTime ?? image?.SeriesTime)
  );
}

/** Thumbnail order by acquisition time; ties by series. */
export function compareAcquisitionTime(a, b): number {
  const timeA = acquiredAt(a) ?? Infinity;
  const timeB = acquiredAt(b) ?? Infinity;
  if (timeA === timeB) {
    return bySeries(a, b);
  }
  if (timeA === Infinity || timeB === Infinity) {
    return timeA === Infinity ? 1 : -1;
  }
  return timeA - timeB;
}
// Display sets with no recorded time stay at the end in either sort direction.
compareAcquisitionTime.keepLast = displaySet => acquiredAt(displaySet) === undefined;
