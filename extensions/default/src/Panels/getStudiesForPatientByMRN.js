async function getStudiesForPatientByMRN(dataSource, qidoForStudyUID) {
  if (!qidoForStudyUID?.length) {
    return [];
  }

  const mrn = qidoForStudyUID[0].mrn;

  // if not defined or empty, return the original qidoForStudyUID
  if (!mrn) {
    return qidoForStudyUID;
  }

  // Radimal: QIDO matches PatientID case-sensitively, and senders disagree on case (a clinic's
  // X-ray "abc123" and its ultrasound "ABC123"). Search each casing and merge; the study browser
  // then keeps only studies whose PatientName matches. ponytail: upper/lower only, not mixed case.
  const searches = [...new Set([mrn, mrn.toUpperCase(), mrn.toLowerCase()])].map(patientId =>
    dataSource.query.studies.search({
      patientId,
      disableWildcard: true,
      // Cap the prior-study list (T6). Without this the search inherits the
      // qido.js default of 101; QIDO has no server-side sort, so which 25
      // come back for a >25-study patient is up to the server.
      limit: 25,
      // Radimal: patient-scoped study-browser tabs match on
      // patientName / institution / birthDate — these fields must come
      // back on prior studies too, not just the primary study's query.
      includefield: [
        '00081030', // Study Description
        '00080060', // Modality
        '00080080', // Institution Name
        '00100030', // Patient's Birth Date
        '00101040', // Patient's Address
        '00100010', // Patient's Name
      ],
    })
  );
  // One failed casing must not hide the priors the others found; fail only if every search did.
  const results = await Promise.allSettled(searches);
  const found = results.filter(r => r.status === 'fulfilled');
  if (!found.length) {
    throw results[0].reason;
  }
  const studies = found.flatMap(r => r.value);
  return [...new Map(studies.map(study => [study.studyInstanceUid, study])).values()];
}

export default getStudiesForPatientByMRN;
