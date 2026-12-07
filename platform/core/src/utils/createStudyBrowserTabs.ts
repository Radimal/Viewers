import { useSystem } from '../contextProviders/SystemProvider';
import i18n from 'i18next';
import { normalizePatientName } from './normalizePatientName';

/**
 * Tab properties that drive which tab group is used for thumbnail display.
 */
export type TabProp = {
  name: string;
  label: string;
  studies: any[];
};

/**
 * Collection of tab properties with studies presorted depending on tab mod.
 * This is used in deciding what thumbnails to show.
 */
export type TabsProps = TabProp[];

/**
 *
 * @param {string[]} primaryStudyInstanceUIDs
 * @param {object[]} studyDisplayList
 * @param {string} studyDisplayList.studyInstanceUid
 * @param {string} studyDisplayList.date
 * @param {string} studyDisplayList.description
 * @param {string} studyDisplayList.modalities
 * @param {number} studyDisplayList.numInstances
 * @param {object[]} displaySets
 * @param {number} recentTimeframe - The number of milliseconds to consider a study recent
 * @returns {TabsProps} tabs - The prop object expected by the StudyBrowser component
 */

export function createStudyBrowserTabs(
  primaryStudyInstanceUIDs,
  studyDisplayList,
  displaySets,
  recentTimeframeMS = 31536000000
): TabsProps {
  const { servicesManager } = useSystem();
  const { displaySetService, customizationService } = servicesManager.services;

  const primaryStudies = [];
  const allStudies = [];

  studyDisplayList.forEach(study => {
    const displaySetsForStudy = displaySets.filter(
      ds => ds.StudyInstanceUID === study.studyInstanceUid
    );

    const sortCriteria = customizationService.getCustomization('sortingCriteria') as (
      a,
      b
    ) => number;
    const sortedDisplaySets = displaySetsForStudy.sort((a, b) => {
      const displaySetA = displaySetService.getDisplaySetByUID(a.displaySetInstanceUID);
      const displaySetB = displaySetService.getDisplaySetByUID(b.displaySetInstanceUID);
      return sortCriteria(displaySetA, displaySetB);
    });

    // return displaySetA.SeriesInstanceUID.localeCompare(displaySetB.SeriesInstanceUID);

    const tabStudy = Object.assign({}, study, {
      displaySets: sortedDisplaySets,
    });

    if (primaryStudyInstanceUIDs.includes(study.studyInstanceUid)) {
      primaryStudies.push(tabStudy);
    }
    allStudies.push(tabStudy);
  });

  // Radimal: the Recent/All tabs are scoped to the primary study's patient,
  // not everything QIDO returned. Match on normalized patientName when both
  // sides have one (token-sorted, so "Winnie ^Oliveria" and "Oliveria^Winnie"
  // match); fall back to institution + birth date only when a name is missing.
  const normalize = val => {
    if (val === undefined || val === null || val === '') {
      return '';
    }
    if (typeof val === 'object' && val.Alphabetic) {
      return String(val.Alphabetic).trim().toLowerCase();
    }
    return String(val).trim().toLowerCase();
  };

  const patientStudies = allStudies.filter(study => {
    if (primaryStudyInstanceUIDs.includes(study.studyInstanceUid)) {
      return true;
    }

    return primaryStudies.some(p => {
      // Gate on the raw names, not the normalized ones: a placeholder name such
      // as "^" or "*" normalizes to '' but is still a name, and must not fall
      // through to the looser institution + birth date check.
      if (normalize(study.patientName) && normalize(p.patientName)) {
        return normalizePatientName(study.patientName) === normalizePatientName(p.patientName);
      }

      return (
        normalize(study.institutionName) === normalize(p.institutionName) &&
        normalize(study.patientBirthDate) === normalize(p.patientBirthDate)
      );
    });
  });

  const primaryStudiesTimestamps = primaryStudies
    .filter(study => study.date)
    .map(study => new Date(study.date).getTime());

  const recentStudies =
    primaryStudiesTimestamps.length > 0
      ? patientStudies.filter(study => {
          const oldestPrimaryTimeStamp = Math.min(...primaryStudiesTimestamps);

          if (!study.date) {
            return false;
          }
          const studyTimeStamp = new Date(study.date).getTime();
          return oldestPrimaryTimeStamp - studyTimeStamp < recentTimeframeMS;
        })
      : [];

  // Radimal: newest first by date, then by DICOM StudyTime (HHmmss[.SSS]) so
  // same-day studies order correctly.
  const _byDateTime = (studyA, studyB) => {
    const dateA = Date.parse(studyA.date) || 0;
    const dateB = Date.parse(studyB.date) || 0;

    if (dateA !== dateB) {
      return dateB - dateA;
    }

    const timeA = studyA.time || '';
    const timeB = studyB.time || '';
    if (timeA !== timeB) {
      return timeB.localeCompare(timeA);
    }

    // Deterministic last resort so full ties can't shuffle with async
    // study-arrival order across reloads.
    return String(studyA.studyInstanceUid ?? '').localeCompare(String(studyB.studyInstanceUid ?? ''));
  };

  const tabs = [
    {
      name: 'primary',
      label: i18n.t('StudyBrowser:Primary'),
      studies: primaryStudies.sort(_byDateTime),
    },
    {
      name: 'recent',
      label: i18n.t('StudyBrowser:Recent'),
      studies: recentStudies.sort(_byDateTime),
    },
    {
      name: 'all',
      label: i18n.t('StudyBrowser:All'),
      studies: patientStudies.sort(_byDateTime),
    },
  ];

  return tabs;
}
