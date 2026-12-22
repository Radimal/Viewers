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

  it('keeps the priors from the searches that worked when another casing fails', async () => {
    dataSource.query.studies.search.mockImplementationOnce(async () => {
      throw new Error('502');
    });
    const studies = await getStudiesForPatientByMRN(dataSource, [{ mrn: 'AbC123' }]);
    expect(studies.map(s => s.studyInstanceUid).sort()).toEqual(['dx', 'us']);
  });

  it('fails when every search fails', async () => {
    const failing = {
      query: { studies: { search: async () => Promise.reject(new Error('down')) } },
    };
    await expect(getStudiesForPatientByMRN(failing, [{ mrn: 'AbC123' }])).rejects.toThrow('down');
  });

  it('returns the study as is when it has no PatientID', async () => {
    const qido = [{ mrn: '' }];
    expect(await getStudiesForPatientByMRN(dataSource, qido)).toBe(qido);
  });
});
