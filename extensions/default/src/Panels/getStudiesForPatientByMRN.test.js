import getStudiesForPatientByMRN from './getStudiesForPatientByMRN';

const byId = {
  ABC123: [{ studyInstanceUid: 'us' }],
  abc123: [{ studyInstanceUid: 'dx' }],
  AbC123: [{ studyInstanceUid: 'dx' }],
};
const dataSource = {
  query: { studies: { search: jest.fn(async ({ patientId }) => byId[patientId] ?? []) } },
};

describe('getStudiesForPatientByMRN', () => {
  beforeEach(() => dataSource.query.studies.search.mockClear());

  it('finds priors filed under another casing of the PatientID, without duplicates', async () => {
    const studies = await getStudiesForPatientByMRN(dataSource, [{ mrn: 'AbC123' }]);
    expect(studies.map(s => s.studyInstanceUid).sort()).toEqual(['dx', 'us']);
    expect(dataSource.query.studies.search).toHaveBeenCalledTimes(3);
  });

  it('searches once when the casings are the same', async () => {
    await getStudiesForPatientByMRN(dataSource, [{ mrn: '12345' }]);
    expect(dataSource.query.studies.search).toHaveBeenCalledTimes(1);
  });

  it('returns the study as is when it has no PatientID', async () => {
    const qido = [{ mrn: '' }];
    expect(await getStudiesForPatientByMRN(dataSource, qido)).toBe(qido);
  });
});
