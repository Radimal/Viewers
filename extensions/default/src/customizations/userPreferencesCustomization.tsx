import React, { useMemo, useState, useEffect } from 'react';
import { useSystem, hotkeys as hotkeysModule, utils } from '@ohif/core';
import { UserPreferencesModal, FooterAction } from '@ohif/ui-next';
import { useTranslation } from 'react-i18next';
import i18n from '@ohif/i18n';
import {
  saveAnnotationColor,
  getAnnotationColor,
  DEFAULT_ANNOTATION_COLOR,
} from '@ohif/extension-cornerstone';

import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Checkbox } from '@ohif/ui-next';

const { availableLanguages, defaultLanguage, currentLanguage: currentLanguageFn } = i18n;

// Radimal: the measurement colors, as swatches matching the report's Regions
// of Interest picker (radimal-vet RegionOfInterest.tsx): pink (the default),
// blue, green and yellow, plus a neon purple the report doesn't have.
const MEASUREMENT_COLORS = [DEFAULT_ANNOTATION_COLOR, '#338ded', '#28a745', '#ffd54f', '#b026ff'];

interface HotkeyDefinition {
  keys: string;
  label: string;
}

interface HotkeyDefinitions {
  [key: string]: HotkeyDefinition;
}

const MODIFIER_OPTIONS = [
  { value: '16', label: 'Shift' },
  { value: '17', label: 'Ctrl' },
  { value: '18', label: 'Alt' },
  { value: '91', label: 'Meta' },
];

const DEFAULT_TOOL_BINDINGS_STORAGE_KEY = 'user-preferred-tool-bindings';

// Radimal: mouse-button tool assignment + zoom speed (fork parity).
// StackScroll and Length: 3.10 parity (wheel-zoom readers scroll on right-drag;
// 3.10 also offered Length on a button). PlanarRotate: free rotate (JR request).
const MOUSE_TOOL_OPTIONS = ['WindowLevel', 'Pan', 'Zoom', 'StackScroll', 'Length', 'PlanarRotate'];
const MOUSE_TOOL_LABELS = {
  WindowLevel: 'Window Level',
  StackScroll: 'Stack Scroll',
  PlanarRotate: 'Free Rotate',
};
const MOUSE_BUTTONS = [
  { key: 'left', label: 'Left Click', mouseButton: 1 },
  { key: 'middle', label: 'Middle Click', mouseButton: 4 },
  { key: 'right', label: 'Right Click', mouseButton: 2 },
];
const DEFAULT_MOUSE_TOOLS = { left: 'WindowLevel', middle: 'Pan', right: 'Zoom' };
const ZOOM_SPEED_OPTIONS = ['0.05', '0.1', '0.2', '0.3', '0.4'];

// Radimal: dropdown tools a user can pin to the primary toolbar row. The basic
// mode's registerModeToolbar reads the same key at mode entry.
const PINNED_TOOLS_KEY = 'pinnedToolbarTools';
const PINNABLE_SECTIONS = ['MeasurementTools', 'MoreTools'];
// Keep in sync with MAX_PINNED_TOOLS in modes/basic/src/modeCustomization.ts.
const MAX_PINNED_TOOLS = 10;

function getPinnedToolsPref(): string[] {
  try {
    const pinned = JSON.parse(localStorage.getItem(PINNED_TOOLS_KEY));
    return Array.isArray(pinned) ? pinned : [];
  } catch (e) {
    return [];
  }
}

function getZoomSpeedPref(): string {
  try {
    const saved = localStorage.getItem('zoomSpeed');
    return ZOOM_SPEED_OPTIONS.includes(saved) ? saved : '0.1';
  } catch (e) {
    return '0.1';
  }
}

/** Which of the three tools currently owns each mouse button in the default tool group. */
function getMouseToolAssignment(toolGroupService): Record<string, string> {
  const assignment = { ...DEFAULT_MOUSE_TOOLS };
  if (!toolGroupService) {
    return assignment;
  }
  MOUSE_TOOL_OPTIONS.forEach(toolName => {
    const bindings = toolGroupService.getToolBindings?.('default', toolName) || [];
    bindings.forEach(binding => {
      const button = MOUSE_BUTTONS.find(
        b => binding.mouseButton === b.mouseButton && binding.modifierKey == null
      );
      if (button) {
        assignment[button.key] = toolName;
      }
    });
  });
  return assignment;
}

/**
 * Persist + apply the button->tool assignment on the default tool group. Every
 * option is passed, so a tool left without a button loses its old one.
 */
function applyMouseToolAssignment(toolGroupService, assignment: Record<string, string>): void {
  toolGroupService?.assignMouseButtons(
    'default',
    Object.fromEntries(
      MOUSE_TOOL_OPTIONS.map(toolName => [
        toolName,
        MOUSE_BUTTONS.filter(b => assignment[b.key] === toolName).map(b => b.mouseButton),
      ])
    )
  );
}

/** 3.10 parity: wheel on Zoom puts slice scrolling on right-drag, and back. */
function swapRightDragForWheel(mouseTools: Record<string, string>, wheelTool: string) {
  const [from, to] = wheelTool === 'Zoom' ? ['Zoom', 'StackScroll'] : ['StackScroll', 'Zoom'];
  return mouseTools.right === from ? { ...mouseTools, right: to } : mouseTools;
}

function getToolModifier(
  toolGroupService: any,
  toolGroupId: string,
  toolName: string,
  mouseButton: number
): string | null {
  if (!toolGroupService) {
    return null;
  }
  const bindings = toolGroupService.getToolBindings(toolGroupId, toolName);
  if (!bindings?.length) {
    return null;
  }
  const modifierBinding = bindings.find(
    binding =>
      binding.mouseButton === mouseButton &&
      binding.modifierKey != null &&
      binding.numTouchPoints == null
  );

  return modifierBinding?.modifierKey != null ? String(modifierBinding.modifierKey) : null;
}

function getModifierFromBindings(
  bindings: Array<Record<string, unknown>> | undefined,
  mouseButton: number
): string | null {
  if (!bindings?.length) {
    return null;
  }

  const modifierBinding = bindings.find(
    binding =>
      binding.mouseButton === mouseButton &&
      binding.modifierKey != null &&
      binding.numTouchPoints == null
  );

  return modifierBinding?.modifierKey != null ? String(modifierBinding.modifierKey) : null;
}

function UserPreferencesModalDefault({ hide }: { hide: () => void }) {
  const { hotkeysManager, servicesManager } = useSystem();
  const { t, i18n: i18nextInstance } = useTranslation('UserPreferencesModal');
  const toolGroupService = (servicesManager as any)?.services?.toolGroupService;
  const toolbarService = (servicesManager as any)?.services?.toolbarService;

  // Pinned tools are already out of their dropdown, so list them too.
  const pinnableTools = useMemo(() => {
    const sections = toolbarService?.state?.buttonSections ?? {};
    const ids = [...PINNABLE_SECTIONS.flatMap(key => sections[key] ?? []), ...getPinnedToolsPref()];
    return [...new Set(ids)]
      .map(id => ({ id, label: toolbarService.getButton(id)?.props?.label }))
      .filter(tool => tool.label);
  }, [toolbarService]);

  const { hotkeyDefinitions = {}, hotkeyDefaults = {} } = hotkeysManager;

  const fallbackHotkeyDefinitions = useMemo(
    () =>
      hotkeysManager.getValidHotkeyDefinitions(
        hotkeysModule.defaults.hotkeyBindings
      ) as HotkeyDefinitions,
    [hotkeysManager]
  );

  useEffect(() => {
    if (!Object.keys(hotkeyDefaults).length) {
      hotkeysManager.setDefaultHotKeys(hotkeysModule.defaults.hotkeyBindings);
    }

    if (!Object.keys(hotkeyDefinitions).length) {
      hotkeysManager.setHotkeys(fallbackHotkeyDefinitions);
    }
  }, [hotkeysManager, hotkeyDefaults, hotkeyDefinitions, fallbackHotkeyDefinitions]);

  const resolvedHotkeyDefaults = Object.keys(hotkeyDefaults).length
    ? (hotkeyDefaults as HotkeyDefinitions)
    : fallbackHotkeyDefinitions;

  const initialHotkeyDefinitions = Object.keys(hotkeyDefinitions).length
    ? (hotkeyDefinitions as HotkeyDefinitions)
    : resolvedHotkeyDefaults;

  const currentLanguage = currentLanguageFn();

  const initialCrosshairModifier = useMemo(
    () => getToolModifier(toolGroupService, 'mpr', 'Crosshairs', 1),
    [toolGroupService]
  );
  const defaultCrosshairBindings = useMemo(
    () => toolGroupService?.getDefaultToolBindings?.('mpr', 'Crosshairs'),
    [toolGroupService]
  );

  const [state, setState] = useState({
    hotkeyDefinitions: initialHotkeyDefinitions,
    movedHotkeys: {} as Record<string, { from: string; by: string }>,
    languageValue: currentLanguage.value,
    crosshairModifier: initialCrosshairModifier,
    mouseTools: getMouseToolAssignment(toolGroupService),
    zoomSpeed: getZoomSpeedPref(),
    // Radimal wheel preferences (utils/wheelPreferences.js reads the same
    // localStorage keys at tool-group init; a reload applies the change).
    scrollWheelTool: utils.getScrollWheelTool(),
    invertScrollWheel: utils.getScrollWheelInversion(),
    invertZoom: utils.getZoomInversion(),
    // Read by the Zoom tool on every wheel event; off = 3.10's centre zoom.
    zoomTowardCursor: localStorage.getItem('zoomTowardCursor') === 'true',
    // Read by the StackScroll tool on every wheel event; off = wheel does nothing on one image.
    wheelStepsSeries: localStorage.getItem('wheelStepsSeries') === 'true',
    // Read by auto slice sync on every regroup; on = viewports link only via the sync button.
    disableAutoSync: localStorage.getItem('disableAutoSync') === 'true',
    pinnedTools: getPinnedToolsPref(),
    annotationColor: getAnnotationColor(),
    // Radimal (3.10 parity): auto-reopen the saved multi-monitor layout when a
    // study opens (ViewerLayout reads this key on primary-window start).
    openAdditionalWindowsOnStart: (() => {
      try {
        return !!JSON.parse(localStorage.getItem('openAdditionalWindowsOnStart'));
      } catch (e) {
        return false;
      }
    })(),
  });

  const onLanguageChangeHandler = (value: string) => {
    setState(state => ({ ...state, languageValue: value }));
  };

  // Radimal: a key can only do one thing. Whatever held the new key moves to
  // Shift+key (else a free key) and is flagged so the reader sees the change.
  const onHotkeyChangeHandler = (id: string, newKeys: string) => {
    setState(state => {
      const definitions = {
        ...state.hotkeyDefinitions,
        [id]: { ...state.hotkeyDefinitions[id], keys: newKeys },
      };
      const target = utils.hotkeyCombo(newKeys);
      const used = new Set(
        Object.values(definitions)
          .map(definition => utils.hotkeyCombo(definition.keys))
          .filter(Boolean)
      );
      const movedHotkeys = { ...state.movedHotkeys };
      delete movedHotkeys[id];
      Object.entries(definitions).forEach(([otherId, definition]) => {
        if (!target || otherId === id || utils.hotkeyCombo(definition.keys) !== target) {
          return;
        }
        const to = utils.freeHotkey(target, used);
        if (!to) {
          return;
        }
        used.add(to);
        definitions[otherId] = { ...definition, keys: [to] };
        movedHotkeys[otherId] = { from: target, by: definitions[id].label };
      });
      return { ...state, hotkeyDefinitions: definitions, movedHotkeys };
    });
  };

  const onResetHandler = () => {
    setState(state => ({
      ...state,
      languageValue: defaultLanguage.value,
      hotkeyDefinitions: resolvedHotkeyDefaults,
      movedHotkeys: {},
      crosshairModifier: getModifierFromBindings(defaultCrosshairBindings, 1),
    }));

    setState(state => ({
      ...state,
      mouseTools: { ...DEFAULT_MOUSE_TOOLS },
      zoomSpeed: '0.1',
      // 3.10 parity: reset covers the wheel too (Save then reloads to apply).
      scrollWheelTool: 'StackScroll',
      invertScrollWheel: false,
      invertZoom: false,
      zoomTowardCursor: false,
      wheelStepsSeries: false,
      disableAutoSync: false,
      annotationColor: null,
    }));
    MOUSE_TOOL_OPTIONS.forEach(toolName =>
      toolGroupService?.removePersistedToolBindings?.('default', toolName)
    );
    hotkeysManager.restoreDefaultBindings();
    if (toolGroupService && defaultCrosshairBindings?.length) {
      toolGroupService.setToolBindings('mpr', 'Crosshairs', defaultCrosshairBindings);
      toolGroupService.applyToolBindings('mpr', 'Crosshairs', {
        replaceExisting: true,
      });
    }
    toolGroupService?.removePersistedToolBindings('mpr', 'Crosshairs');
  };

  const displayNames = React.useMemo(() => {
    if (typeof Intl === 'undefined' || typeof Intl.DisplayNames !== 'function') {
      return null;
    }

    const locales = [state.languageValue, currentLanguage.value, i18nextInstance.language, 'en'];
    const uniqueLocales = Array.from(new Set(locales.filter(Boolean)));

    try {
      return new Intl.DisplayNames(uniqueLocales, { type: 'language', fallback: 'none' });
    } catch (error) {
      console.warn('Intl.DisplayNames not supported for locales', uniqueLocales, error);
    }

    return null;
  }, [state.languageValue, currentLanguage.value, i18nextInstance.language]);

  const getLanguageLabel = React.useCallback(
    (languageValue: string, fallbackLabel: string) => {
      const translationKey = `LanguageName.${languageValue}`;
      if (i18nextInstance.exists(translationKey, { ns: 'UserPreferencesModal' })) {
        return t(translationKey);
      }

      if (displayNames) {
        try {
          const localized = displayNames.of(languageValue);
          if (localized && localized.toLowerCase() !== languageValue.toLowerCase()) {
            return localized.charAt(0).toUpperCase() + localized.slice(1);
          }
        } catch (error) {
          console.debug(`Unable to resolve display name for ${languageValue}`, error);
        }
      }

      return fallbackLabel;
    },
    [displayNames, i18nextInstance, t]
  );

  return (
    <UserPreferencesModal>
      <UserPreferencesModal.Body>
        {/* Language Section */}
        <div className="mb-3 flex items-center space-x-14">
          <UserPreferencesModal.SubHeading>{t('Language')}</UserPreferencesModal.SubHeading>
          <Select
            defaultValue={state.languageValue}
            onValueChange={onLanguageChangeHandler}
          >
            <SelectTrigger
              className="w-60"
              aria-label="Language"
            >
              <SelectValue placeholder={t('Select language')} />
            </SelectTrigger>
            <SelectContent>
              {availableLanguages.map(lang => (
                <SelectItem
                  key={lang.value}
                  value={lang.value}
                >
                  {getLanguageLabel(lang.value, lang.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <UserPreferencesModal.SubHeading>{t('Hotkeys')}</UserPreferencesModal.SubHeading>
        <UserPreferencesModal.HotkeysGrid>
          {Object.entries(state.hotkeyDefinitions).map(([id, definition]) => {
            const moved = state.movedHotkeys[id];
            return (
              <div key={id}>
                <UserPreferencesModal.Hotkey
                  className={
                    moved
                      ? '[&_input]:border-yellow-500 [&_input]:ring-1 [&_input]:ring-yellow-500'
                      : undefined
                  }
                  label={t(definition.label)}
                  value={definition.keys}
                  onChange={newKeys => onHotkeyChangeHandler(id, newKeys)}
                  placeholder={definition.keys}
                  hotkeys={hotkeysModule}
                />
                {moved && (
                  <div className="mt-1 text-right text-xs text-yellow-500">
                    Moved off {moved.from.toUpperCase()}, now used by {t(moved.by)}
                  </div>
                )}
              </div>
            );
          })}
        </UserPreferencesModal.HotkeysGrid>

        <UserPreferencesModal.SubHeading>
          {t('MouseTools', { defaultValue: 'Mouse Buttons' })}
        </UserPreferencesModal.SubHeading>
        <UserPreferencesModal.HotkeysGrid>
          {MOUSE_BUTTONS.map(button => (
            <div
              key={button.key}
              className="flex items-center justify-between gap-2"
            >
              <span className="text-foreground text-base">{t(button.label)}</span>
              <Select
                value={state.mouseTools[button.key]}
                onValueChange={val =>
                  setState(s => ({ ...s, mouseTools: { ...s.mouseTools, [button.key]: val } }))
                }
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MOUSE_TOOL_OPTIONS.map(toolName => (
                    <SelectItem
                      key={toolName}
                      value={toolName}
                    >
                      {t(MOUSE_TOOL_LABELS[toolName] ?? toolName)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('OpenAdditionalWindowsOnStart', {
                defaultValue: 'Open Additional Windows On Start',
              })}
            </span>
            <Checkbox
              checked={state.openAdditionalWindowsOnStart}
              onCheckedChange={value =>
                setState(s => ({ ...s, openAdditionalWindowsOnStart: !!value }))
              }
              aria-label="Open Additional Windows On Start"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('ScrollWheelTool', { defaultValue: 'Scroll Wheel Tool' })}
            </span>
            <Select
              value={state.scrollWheelTool}
              onValueChange={val =>
                setState(s => ({
                  ...s,
                  scrollWheelTool: val,
                  mouseTools: swapRightDragForWheel(s.mouseTools, val),
                }))
              }
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="StackScroll">{t('Stack Scroll')}</SelectItem>
                <SelectItem value="Zoom">{t('Zoom')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('InvertScrollWheel', { defaultValue: 'Invert Scroll Wheel' })}
            </span>
            <Checkbox
              checked={state.invertScrollWheel}
              onCheckedChange={value => setState(s => ({ ...s, invertScrollWheel: !!value }))}
              aria-label="Invert Scroll Wheel"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('WheelStepsSeries', {
                defaultValue: 'Scroll Wheel Changes Series on Single Images',
              })}
            </span>
            <Checkbox
              checked={state.wheelStepsSeries}
              onCheckedChange={value => setState(s => ({ ...s, wheelStepsSeries: !!value }))}
              aria-label="Scroll Wheel Changes Series on Single Images"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('DisableAutoSync', {
                defaultValue: 'Turn Off Automatic Sync (Use the Sync Button Instead)',
              })}
            </span>
            <Checkbox
              checked={state.disableAutoSync}
              onCheckedChange={value => setState(s => ({ ...s, disableAutoSync: !!value }))}
              aria-label="Turn Off Automatic Sync"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('InvertZoom', { defaultValue: 'Invert Zoom (drag up to zoom in)' })}
            </span>
            <Checkbox
              checked={state.invertZoom}
              onCheckedChange={value => setState(s => ({ ...s, invertZoom: !!value }))}
              aria-label="Invert Zoom"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('ZoomSpeed', { defaultValue: 'Zoom Speed' })}
            </span>
            <Select
              value={state.zoomSpeed}
              onValueChange={val => setState(s => ({ ...s, zoomSpeed: val }))}
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ZOOM_SPEED_OPTIONS.map(speed => (
                  <SelectItem
                    key={speed}
                    value={speed}
                  >
                    {`${Math.round(parseFloat(speed) * 100)}%`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-foreground text-base">
              {t('ZoomTowardCursor', { defaultValue: 'Zoom Toward Cursor' })}
            </span>
            <Checkbox
              checked={state.zoomTowardCursor}
              onCheckedChange={value => setState(s => ({ ...s, zoomTowardCursor: !!value }))}
              aria-label="Zoom Toward Cursor"
            />
          </div>
        </UserPreferencesModal.HotkeysGrid>

        <UserPreferencesModal.SubHeading>
          {t('Measurements', { defaultValue: 'Measurements' })}
        </UserPreferencesModal.SubHeading>
        <UserPreferencesModal.HotkeysGrid>
          {/* Wider than one grid column; it is the only row here. */}
          <div className="flex items-center gap-4 md:col-span-2">
            <span className="text-foreground whitespace-nowrap text-base">
              {t('MeasurementColor', { defaultValue: 'Measurement Color' })}
            </span>
            {/* A stored color from outside this set (picked with the old color
                wheel) stays in use; then no swatch reads as active. */}
            <div className="flex shrink-0 gap-2">
              {MEASUREMENT_COLORS.map(swatch => {
                const isActive =
                  (state.annotationColor ?? DEFAULT_ANNOTATION_COLOR).toLowerCase() === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={`Measurement color ${swatch}`}
                    aria-pressed={isActive}
                    onClick={() =>
                      setState(s => ({
                        ...s,
                        // The default is stored as "no choice" so reset and default agree.
                        annotationColor: swatch === DEFAULT_ANNOTATION_COLOR ? null : swatch,
                      }))
                    }
                    className={`h-[26px] w-[26px] cursor-pointer rounded-md border-0 p-0 ${
                      isActive
                        ? 'ring-muted-foreground ring-offset-muted ring-1 ring-offset-2'
                        : 'ring-input ring-1 ring-inset'
                    }`}
                    style={{ background: swatch }}
                  />
                );
              })}
            </div>
          </div>
        </UserPreferencesModal.HotkeysGrid>

        {pinnableTools.length > 0 && (
          <>
            <UserPreferencesModal.SubHeading>
              {t('PinnedToolbarTools', {
                defaultValue: 'Pinned Toolbar Tools (max {{max}})',
                max: MAX_PINNED_TOOLS,
              })}
            </UserPreferencesModal.SubHeading>
            <UserPreferencesModal.HotkeysGrid>
              {pinnableTools.map(tool => (
                <div
                  key={tool.id}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-foreground text-base">{tool.label}</span>
                  <Checkbox
                    checked={state.pinnedTools.includes(tool.id)}
                    disabled={
                      !state.pinnedTools.includes(tool.id) &&
                      state.pinnedTools.length >= MAX_PINNED_TOOLS
                    }
                    onCheckedChange={value =>
                      setState(s => ({
                        ...s,
                        pinnedTools: value
                          ? [...s.pinnedTools, tool.id]
                          : s.pinnedTools.filter(id => id !== tool.id),
                      }))
                    }
                    aria-label={`Pin ${tool.label}`}
                  />
                </div>
              ))}
            </UserPreferencesModal.HotkeysGrid>
          </>
        )}

        {state.crosshairModifier != null && (
          <>
            <UserPreferencesModal.SubHeading>
              {t('ModifierKeys', { defaultValue: 'Modifier Keys' })}
            </UserPreferencesModal.SubHeading>
            <UserPreferencesModal.HotkeysGrid>
              <div className="flex items-center justify-between gap-2">
                <span className="text-foreground text-base">
                  {t('CrosshairsModifier', { defaultValue: 'Crosshairs' })}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground text-sm">
                    {t('PlusLeftClick', { defaultValue: 'Left Click +' })}
                  </span>
                  <Select
                    value={state.crosshairModifier}
                    onValueChange={val => setState(s => ({ ...s, crosshairModifier: val }))}
                  >
                    <SelectTrigger className="w-16">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MODIFIER_OPTIONS.map(opt => (
                        <SelectItem
                          key={opt.value}
                          value={opt.value}
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </UserPreferencesModal.HotkeysGrid>
          </>
        )}
      </UserPreferencesModal.Body>
      <FooterAction>
        <FooterAction.Left>
          <FooterAction.Auxiliary onClick={onResetHandler}>
            {t('Reset to defaults')}
          </FooterAction.Auxiliary>
        </FooterAction.Left>
        <FooterAction.Right>
          <FooterAction.Secondary
            onClick={() => {
              hotkeysModule.stopRecord();
              hotkeysModule.unpause();
              hide();
            }}
          >
            {t('Cancel')}
          </FooterAction.Secondary>
          <FooterAction.Primary
            onClick={() => {
              if (state.languageValue !== currentLanguage.value) {
                i18n.changeLanguage(state.languageValue);
                // Force page reload after language change to ensure all translations are applied
                window.location.reload();
                return; // Exit early since we're reloading
              }
              hotkeysManager.setHotkeys(state.hotkeyDefinitions);
              if (state.annotationColor !== getAnnotationColor()) {
                saveAnnotationColor(state.annotationColor);
              }

              // Radimal: mouse-button tools + zoom speed
              applyMouseToolAssignment(toolGroupService, state.mouseTools);
              const wheelChanged =
                state.scrollWheelTool !== utils.getScrollWheelTool() ||
                state.invertScrollWheel !== utils.getScrollWheelInversion() ||
                state.invertZoom !== utils.getZoomInversion();
              const pinnedChanged =
                JSON.stringify(state.pinnedTools) !== JSON.stringify(getPinnedToolsPref());
              try {
                localStorage.setItem('zoomSpeed', state.zoomSpeed);
                localStorage.setItem(
                  'openAdditionalWindowsOnStart',
                  JSON.stringify(state.openAdditionalWindowsOnStart)
                );
                localStorage.setItem('scrollWheelTool', state.scrollWheelTool);
                localStorage.setItem('invertScrollWheel', String(state.invertScrollWheel));
                localStorage.setItem('invertZoom', String(state.invertZoom));
                localStorage.setItem('zoomTowardCursor', String(state.zoomTowardCursor));
                localStorage.setItem('wheelStepsSeries', String(state.wheelStepsSeries));
                localStorage.setItem('disableAutoSync', String(state.disableAutoSync));
                localStorage.setItem(PINNED_TOOLS_KEY, JSON.stringify(state.pinnedTools));
              } catch (e) {
                /* storage unavailable */
              }
              // Persist crosshairs before any reload below, or the change is lost.
              if (toolGroupService && state.crosshairModifier != null) {
                const bindings = [{ mouseButton: 1, modifierKey: Number(state.crosshairModifier) }];
                toolGroupService.setToolBindings('mpr', 'Crosshairs', bindings);
                toolGroupService.applyToolBindings('mpr', 'Crosshairs', {
                  replaceExisting: true,
                });
                toolGroupService.persistToolBindings('mpr', 'Crosshairs', bindings);
              }

              if (wheelChanged || pinnedChanged) {
                // Wheel bindings and the toolbar layout are both built once at
                // mode entry; reload is how a change takes effect.
                window.location.reload();
                return;
              }

              hotkeysModule.stopRecord();
              hotkeysModule.unpause();
              hide();
            }}
          >
            {t('Save')}
          </FooterAction.Primary>
        </FooterAction.Right>
      </FooterAction>
    </UserPreferencesModal>
  );
}

export default {
  'ohif.userPreferencesModal': UserPreferencesModalDefault,
  'ohif.userPreferences.toolBindingsStorageKey': DEFAULT_TOOL_BINDINGS_STORAGE_KEY,
};
