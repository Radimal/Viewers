import { createStudyBrowserTabs } from './createStudyBrowserTabs';

jest.mock('../contextProviders/SystemProvider', () => ({
  useSystem: () => ({
    servicesManager: {
      services: {
        displaySetService: { getDisplaySetByUID: () => ({}) },
        customizationService: { getCustomization: () => () => 0 },
      },
    },
  }),
}));

const study = (uid, patientName, extra = {}) => ({
  studyInstanceUid: uid,
  date: '2026-12-01',
  patientName,
  institutionName: 'Bay State',
  patientBirthDate: '',
  ...extra,
});

const allTabUids = studies =>
  createStudyBrowserTabs(['primary'], studies, [])
    .find(tab => tab.name === 'all')
    .studies.map(s => s.studyInstanceUid);

describe('createStudyBrowserTabs patient scoping', () => {
  it('keeps the same animal across name formatting', () => {
    const uids = allTabUids([
      study('primary', 'Winnie ^Oliveria'),
      study('swapped', 'Oliveria^Winnie'),
    ]);
    expect(uids).toContain('swapped');
  });

  it('rejects a placeholder name against a real one, even at the same clinic', () => {
    for (const placeholder of ['^', '*', '-']) {
      expect(
        allTabUids([study('primary', 'Winnie^Oliveria'), study('other', placeholder)])
      ).not.toContain('other');
    }
  });

  it('rejects a differently named animal sharing the PatientID', () => {
    expect(
      allTabUids([study('primary', 'Winnie^Oliveria'), study('sibling', 'Max^Oliveria')])
    ).not.toContain('sibling');
  });

  it('falls back to institution + birth date only when a name is missing', () => {
    const uids = allTabUids([
      study('primary', 'Winnie^Oliveria'),
      study('unnamed-same-clinic', undefined),
      study('unnamed-other-clinic', '', { institutionName: 'Elsewhere' }),
    ]);
    expect(uids).toContain('unnamed-same-clinic');
    expect(uids).not.toContain('unnamed-other-clinic');
  });
});
