import normalizePatientName from './normalizePatientName';

describe('normalizePatientName', function () {
  it('matches the same name across formatting differences', function () {
    const expected = normalizePatientName('Winnie^Oliveria');
    expect(normalizePatientName('Winnie ^Oliveria')).toBe(expected);
    expect(normalizePatientName('winnie^oliveria')).toBe(expected);
    expect(normalizePatientName('Oliveria^Winnie')).toBe(expected);
    expect(normalizePatientName('  Oliveria, Winnie  ')).toBe(expected);
    expect(normalizePatientName({ Alphabetic: 'OLIVERIA^WINNIE^^' })).toBe(expected);
  });

  it('does not fuzzy-match spelling differences', function () {
    expect(normalizePatientName('Winnie^Oliveira')).not.toBe(
      normalizePatientName('Winnie^Oliveria')
    );
  });

  it('keeps different animals distinct', function () {
    expect(normalizePatientName('Max^Smith')).not.toBe(normalizePatientName('Bella^Smith'));
  });

  it('returns an empty string for missing names', function () {
    expect(normalizePatientName(undefined)).toBe('');
    expect(normalizePatientName(null)).toBe('');
    expect(normalizePatientName('')).toBe('');
    expect(normalizePatientName('^ ,')).toBe('');
    expect(normalizePatientName({})).toBe('');
  });
});
