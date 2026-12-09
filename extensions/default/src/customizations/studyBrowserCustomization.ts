import { utils } from '@ohif/core';
import i18n from '@ohif/i18n';
import { hasCase } from '../utils/radimalCaseStatus';
import { isCPURenderedViewport } from '../utils/layerConfigurationUtils';
const { formatDate } = utils;

// Hide View Report for studies known to have no reporter case. Unknown status
// (lookup still in flight) keeps the item — the command's own no-report
// notification covers that window, and MoreDropdownMenu re-renders when the
// status resolves (RadimalCaseIndicator triggers the lookup per row).
const whenStudyHasReport = ({ StudyInstanceUID, displaySetInstanceUID, servicesManager }) => {
  const studyUID =
    StudyInstanceUID ??
    servicesManager?.services?.displaySetService?.getDisplaySetByUID(displaySetInstanceUID)
      ?.StudyInstanceUID;
  return hasCase(studyUID) !== false;
};

// Stable tie-break shared by the sorts below (vet series routinely share InstanceNumber 1).
const bySeries = (a, b) => {
  const seriesNumberA = parseInt(a?.SeriesNumber) || 0;
  const seriesNumberB = parseInt(b?.SeriesNumber) || 0;
  if (seriesNumberA !== seriesNumberB) {
    return seriesNumberA - seriesNumberB;
  }
  return String(a?.SeriesInstanceUID ?? '').localeCompare(String(b?.SeriesInstanceUID ?? ''));
};

/**
 * When a display set's first image was taken, as a sortable number (YYYYMMDDHHMMSS.ffffff), from
 * the acquisition, then content, then series date/time. Infinity when none is recorded.
 */
export function acquiredAt(displaySet): number {
  const image = displaySet?.instances?.[0] ?? displaySet?.images?.[0] ?? displaySet?.instance;
  const pairs = [
    [image?.AcquisitionDate, image?.AcquisitionTime],
    [image?.ContentDate, image?.ContentTime],
    [displaySet?.SeriesDate ?? image?.SeriesDate, displaySet?.SeriesTime ?? image?.SeriesTime],
  ];
  const dateTime = image?.AcquisitionDateTime
    ? String(image.AcquisitionDateTime)
    : pairs.filter(([date, time]) => date && time).map(([date, time]) => `${date}${time}`)[0];
  if (!dateTime) {
    return Infinity;
  }
  // Drop separators (some writers use 2026-11-18 / 17:30:00), keep any fraction, pad HHMMSS.
  const [whole, fraction = ''] = dateTime.replace(/[^0-9.]/g, '').split('.');
  const value = Number(`${whole.slice(0, 14).padEnd(14, '0')}.${fraction || '0'}`);
  return Number.isFinite(value) ? value : Infinity;
}

export default {
  // Radimal: View Report opens the reporter consultation PDF. This entry
  // also activates the study-row ⋯ menu (invisible upstream while empty).
  'studyBrowser.studyMenuItems': [
    {
      id: 'viewReport',
      label: i18n.t('StudyBrowser:View Report'),
      iconName: 'RadimalPdf',
      commands: 'viewReport',
      visible: whenStudyHasReport,
    },
  ],
  'studyBrowser.thumbnailMenuItems': [
    {
      id: 'viewReport',
      label: i18n.t('StudyBrowser:View Report'),
      iconName: 'RadimalPdf',
      commands: 'viewReport',
      visible: whenStudyHasReport,
    },
    {
      id: 'tagBrowser',
      label: i18n.t('StudyBrowser:Tag Browser'),
      iconName: 'DicomTagBrowser',
      commands: 'openDICOMTagViewer',
    },
    {
      id: 'addAsLayer',
      label: i18n.t('StudyBrowser:Add as Layer'),
      iconName: 'ViewportViews',
      commands: 'addDisplaySetAsLayer',
      // Layers need GPU (volume) rendering; hide on a CPU-rendered viewport.
      visible: ({ servicesManager }) =>
        !servicesManager ||
        !isCPURenderedViewport(
          servicesManager.services.viewportGridService?.getActiveViewportId(),
          servicesManager
        ),
    },
  ],
  'studyBrowser.sortFunctions': [
    // Radimal: first entry is the default selection in StudyBrowserSort.
    // Ties fall through to SeriesNumber then SeriesInstanceUID so the order
    // is stable across reloads (vet series routinely share InstanceNumber 1).
    {
      label: i18n.t('StudyBrowser:Instance Number'),
      sortFunction: (a, b) => {
        const instanceA = parseInt(a?.images?.[0]?.InstanceNumber) || 0;
        const instanceB = parseInt(b?.images?.[0]?.InstanceNumber) || 0;
        if (instanceA !== instanceB) {
          return instanceA - instanceB;
        }
        return bySeries(a, b);
      },
    },
    {
      // Radimal: the order the images were taken in. Images with no recorded time go last.
      label: i18n.t('StudyBrowser:Acquisition Time'),
      sortFunction: (a, b) => {
        const timeA = acquiredAt(a);
        const timeB = acquiredAt(b);
        if (timeA !== timeB) {
          return timeA === Infinity ? 1 : timeB === Infinity ? -1 : timeA - timeB;
        }
        return bySeries(a, b);
      },
    },
    {
      label: i18n.t('StudyBrowser:Series Number'),
      sortFunction: (a, b) => {
        return a?.SeriesNumber - b?.SeriesNumber;
      },
    },
    {
      label: i18n.t('StudyBrowser:Series Date'),
      sortFunction: (a, b) => {
        const dateA = new Date(formatDate(a?.SeriesDate));
        const dateB = new Date(formatDate(b?.SeriesDate));
        return dateB.getTime() - dateA.getTime();
      },
    },
  ],
  'studyBrowser.viewPresets': [
    {
      id: 'list',
      iconName: 'ListView',
      selected: false,
    },
    {
      id: 'thumbnails',
      iconName: 'ThumbnailView',
      selected: true,
    },
  ],
  'studyBrowser.studyMode': 'all',
  'studyBrowser.thumbnailDoubleClickCallback': {
    callbacks: [
      ({ activeViewportId, servicesManager, commandsManager, isHangingProtocolLayout }) =>
        async displaySetInstanceUID => {
          const { hangingProtocolService, uiNotificationService } = servicesManager.services;
          let updatedViewports = [];
          const viewportId = activeViewportId;

          try {
            updatedViewports = hangingProtocolService.getViewportsRequireUpdate(
              viewportId,
              displaySetInstanceUID,
              isHangingProtocolLayout
            );
          } catch (error) {
            console.warn(error);
            uiNotificationService.show({
              title: i18n.t('StudyBrowser:Thumbnail Double Click'),
              message: i18n.t(
                'StudyBrowser:The selected display sets could not be added to the viewport.'
              ),
              type: 'error',
              duration: 3000,
            });
          }

          commandsManager.run('setDisplaySetsForViewports', {
            viewportsToUpdate: updatedViewports,
          });
        },
    ],
  },
};
