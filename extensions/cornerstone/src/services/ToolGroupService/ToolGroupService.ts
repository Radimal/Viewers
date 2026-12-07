import { ToolGroupManager, Enums, Types } from '@cornerstonejs/tools';
import { eventTarget } from '@cornerstonejs/core';

import { Types as OhifTypes, pubSubServiceInterface, utils } from '@ohif/core';
import getActiveViewportEnabledElement from '../../utils/getActiveViewportEnabledElement';

const EVENTS = {
  VIEWPORT_ADDED: 'event::cornerstone::toolgroupservice:viewportadded',
  TOOLGROUP_CREATED: 'event::cornerstone::toolgroupservice:toolgroupcreated',
  TOOL_ACTIVATED: 'event::cornerstone::toolgroupservice:toolactivated',
  PRIMARY_TOOL_ACTIVATED: 'event::cornerstone::toolgroupservice:primarytoolactivated',
};

type Tool = {
  toolName: string;
  bindings?: typeof Enums.MouseBindings | Enums.KeyboardBindings;
};

type Tools = {
  active: Tool[];
  passive?: Tool[];
  enabled?: Tool[];
  disabled?: Tool[];
};

type ToolBindings = Array<Record<string, unknown>>;
type PersistedToolBindings = Record<string, Record<string, ToolBindings>>;
type ApplyToolBindingsOptions = {
  replaceExisting?: boolean;
};

// Radimal: left/right/middle with no modifier — the buttons the preferences
// modal assigns. Modifier combos (e.g. Shift+click Crosshairs), touch and the
// wheel are owned elsewhere and never touched by button assignment.
const PLAIN_BUTTONS = [
  Enums.MouseBindings.Primary,
  Enums.MouseBindings.Secondary,
  Enums.MouseBindings.Auxiliary,
];
const isPlainButton = binding =>
  PLAIN_BUTTONS.includes(binding?.mouseButton) && binding.modifierKey == null;

// 3.10 parity: the reader's button choices (saved on 'default') also drive
// these groups, which share default's WL/Pan/Zoom-on-L/M/R layout. MPR's
// Crosshairs sits on a modifier combo, so plain-button assignment leaves it.
// volume3d is left out: its left button is the 3D rotate.
const MOUSE_PREF_SOURCE_GROUP = 'default';
const MOUSE_PREF_MIRROR_GROUPS = ['SRToolGroup', 'mpr'];

// 3.10 saved button choices here as [{ id, commandOptions: { toolName } }].
const LEGACY_BUTTONS_KEY = 'defaultToolBindings';
const LEGACY_BUTTONS_MIGRATED_KEY = 'defaultToolBindings-migrated';

export default class ToolGroupService {
  public static REGISTRATION = {
    name: 'toolGroupService',
    altName: 'ToolGroupService',
    create: ({ servicesManager }: OhifTypes.Extensions.ExtensionParams): ToolGroupService => {
      return new ToolGroupService(servicesManager);
    },
  };

  servicesManager: AppTypes.ServicesManager;
  cornerstoneViewportService: any;
  viewportGridService: any;
  uiNotificationService: any;
  customizationService: any;
  private toolGroupIds: Set<string> = new Set();
  private toolBindingsMap: Map<string, Map<string, Array<Record<string, unknown>>>> = new Map();
  private defaultToolBindingsMap: Map<string, Map<string, ToolBindings>> = new Map();
  /**
   * Service-specific
   */
  listeners: { [key: string]: Function[] };
  EVENTS: { [key: string]: string };

  constructor(servicesManager: AppTypes.ServicesManager) {
    const {
      cornerstoneViewportService,
      viewportGridService,
      uiNotificationService,
      customizationService,
    } =
      servicesManager.services;
    this.cornerstoneViewportService = cornerstoneViewportService;
    this.viewportGridService = viewportGridService;
    this.uiNotificationService = uiNotificationService;
    this.customizationService = customizationService;
    this.listeners = {};
    this.EVENTS = EVENTS;
    Object.assign(this, pubSubServiceInterface);

    this._init();
  }

  onModeExit() {
    this.destroy();
  }

  private _init() {
    eventTarget.addEventListener(Enums.Events.TOOL_ACTIVATED, this._onToolActivated);
  }

  /**
   * Retrieves a tool group from the ToolGroupManager by tool group ID.
   * If no tool group ID is provided, it retrieves the tool group of the active viewport.
   * @param toolGroupId - Optional ID of the tool group to retrieve.
   * @returns The tool group or undefined if it is not found.
   */
  public getToolGroup(toolGroupId?: string): Types.IToolGroup | void {
    let toolGroupIdToUse = toolGroupId;

    if (!toolGroupIdToUse) {
      // Use the active viewport's tool group if no tool group id is provided
      const enabledElement = getActiveViewportEnabledElement(this.viewportGridService);

      if (!enabledElement) {
        return;
      }

      const { renderingEngineId, viewportId } = enabledElement;
      const toolGroup = ToolGroupManager.getToolGroupForViewport(viewportId, renderingEngineId);

      if (!toolGroup) {
        console.warn(
          'No tool group found for viewportId:',
          viewportId,
          'and renderingEngineId:',
          renderingEngineId
        );
        return;
      }

      toolGroupIdToUse = toolGroup.id;
    }

    const toolGroup = ToolGroupManager.getToolGroup(toolGroupIdToUse);
    return toolGroup;
  }

  public getToolGroupIds(): string[] {
    return Array.from(this.toolGroupIds);
  }

  public getToolGroupForViewport(viewportId: string): Types.IToolGroup | void {
    const renderingEngine = this.cornerstoneViewportService.getRenderingEngine();
    return ToolGroupManager.getToolGroupForViewport(viewportId, renderingEngine.id);
  }

  public getActiveToolForViewport(viewportId: string): string {
    const toolGroup = this.getToolGroupForViewport(viewportId);
    if (!toolGroup) {
      return;
    }

    return toolGroup.getActivePrimaryMouseButtonTool();
  }

  public destroy(): void {
    ToolGroupManager.destroy();
    this.toolGroupIds = new Set();
    this.toolBindingsMap.clear();
    this.defaultToolBindingsMap.clear();

    eventTarget.removeEventListener(Enums.Events.TOOL_ACTIVATED, this._onToolActivated);
  }

  public destroyToolGroup(toolGroupId: string): void {
    ToolGroupManager.destroyToolGroup(toolGroupId);
    this.toolGroupIds.delete(toolGroupId);
  }

  public removeViewportFromToolGroup(
    viewportId: string,
    renderingEngineId: string,
    deleteToolGroupIfEmpty?: boolean
  ): void {
    const toolGroup = ToolGroupManager.getToolGroupForViewport(viewportId, renderingEngineId);

    if (!toolGroup) {
      return;
    }

    toolGroup.removeViewports(renderingEngineId, viewportId);

    const viewportIds = toolGroup.getViewportIds();

    if (viewportIds.length === 0 && deleteToolGroupIfEmpty) {
      ToolGroupManager.destroyToolGroup(toolGroup.id);
    }
  }

  public addViewportToToolGroup(
    viewportId: string,
    renderingEngineId: string,
    toolGroupId?: string
  ): void {
    if (!toolGroupId) {
      // If toolGroupId is not provided, add the viewport to all toolGroups
      const toolGroups = ToolGroupManager.getAllToolGroups();
      toolGroups.forEach(toolGroup => {
        toolGroup.addViewport(viewportId, renderingEngineId);
      });
    } else {
      let toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
      if (!toolGroup) {
        toolGroup = this.createToolGroup(toolGroupId);
      }

      toolGroup.addViewport(viewportId, renderingEngineId);
    }

    this._broadcastEvent(EVENTS.VIEWPORT_ADDED, {
      viewportId,
      toolGroupId,
    });
  }

  public createToolGroup(toolGroupId: string): Types.IToolGroup {
    if (this.getToolGroup(toolGroupId)) {
      throw new Error(`ToolGroup ${toolGroupId} already exists`);
    }

    // if the toolGroup doesn't exist, create it
    const toolGroup = ToolGroupManager.createToolGroup(toolGroupId);
    this.toolGroupIds.add(toolGroupId);

    this._broadcastEvent(EVENTS.TOOLGROUP_CREATED, {
      toolGroupId,
    });

    return toolGroup;
  }

  public addToolsToToolGroup(toolGroupId: string, tools: Array<Tool>, configs: any = {}): void {
    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
    // this.changeConfigurationIfNecessary(toolGroup, volumeId);
    this._addTools(toolGroup, tools, configs);
    this._setToolsMode(toolGroup, tools);
    this._loadPersistedBindings(toolGroupId);
  }

  public createToolGroupAndAddTools(toolGroupId: string, tools: Array<Tool>): Types.IToolGroup {
    const toolGroup = this.createToolGroup(toolGroupId);
    this.addToolsToToolGroup(toolGroupId, tools);
    return toolGroup;
  }
  /**
   * Get the tool's configuration based on the tool name and tool group id
   * @param toolGroupId - The id of the tool group that the tool instance belongs to.
   * @param toolName - The name of the tool
   * @returns The configuration of the tool.
   */
  public getToolConfiguration(toolGroupId: string, toolName: string) {
    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
    if (!toolGroup) {
      return null;
    }

    const tool = toolGroup.getToolInstance(toolName);
    if (!tool) {
      return null;
    }

    return tool.configuration;
  }

  /**
   * Set the tool instance configuration. This will update the tool instance configuration
   * on the toolGroup
   * @param toolGroupId - The id of the tool group that the tool instance belongs to.
   * @param toolName - The name of the tool
   * @param config - The configuration object that you want to set.
   */
  public setToolConfiguration(toolGroupId, toolName, config) {
    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
    const toolInstance = toolGroup.getToolInstance(toolName);
    toolInstance.configuration = config;
  }

  public getActivePrimaryMouseButtonTool(toolGroupId?: string): string {
    return this.getToolGroup(toolGroupId)?.getActivePrimaryMouseButtonTool();
  }

  public getToolBindings(
    toolGroupId: string,
    toolName: string
  ): ToolBindings | undefined {
    return this.toolBindingsMap.get(toolGroupId)?.get(toolName);
  }

  public setToolBindings(toolGroupId: string, toolName: string, bindings: ToolBindings): void {
    if (!this.toolBindingsMap.has(toolGroupId)) {
      this.toolBindingsMap.set(toolGroupId, new Map());
    }
    this.toolBindingsMap.get(toolGroupId).set(toolName, this._cloneToolBindings(bindings));
  }

  public getDefaultToolBindings(toolGroupId: string, toolName: string): ToolBindings | undefined {
    const defaultBindings = this.defaultToolBindingsMap.get(toolGroupId)?.get(toolName);
    return defaultBindings ? this._cloneToolBindings(defaultBindings) : undefined;
  }

  public persistToolBindings(toolGroupId: string, toolName: string, bindings: ToolBindings): void {
    const persistedBindings = this._readPersistedToolBindings();
    if (!persistedBindings[toolGroupId]) {
      persistedBindings[toolGroupId] = {};
    }

    persistedBindings[toolGroupId][toolName] = bindings;
    this._writePersistedToolBindings(persistedBindings);
  }

  public removePersistedToolBindings(toolGroupId: string, toolName?: string): void {
    const persistedBindings = this._readPersistedToolBindings();
    if (!persistedBindings[toolGroupId]) {
      return;
    }

    if (toolName) {
      delete persistedBindings[toolGroupId][toolName];
      if (!Object.keys(persistedBindings[toolGroupId]).length) {
        delete persistedBindings[toolGroupId];
      }
    } else {
      delete persistedBindings[toolGroupId];
    }

    this._writePersistedToolBindings(persistedBindings);
  }

  /**
   * Applies the currently tracked bindings to the runtime tool instance.
   *
   * Note: this method may activate tools that are currently Passive or Enabled.
   * Assigning bindings is treated as making the tool interactable.
   */
  public applyToolBindings(
    toolGroupId: string,
    toolName: string,
    options: ApplyToolBindingsOptions = {}
  ): void {
    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
    if (!toolGroup || !toolGroup.hasTool(toolName)) {
      return;
    }
    const bindings = this.getToolBindings(toolGroupId, toolName);
    if (!bindings) {
      return;
    }
    const { mode } = toolGroup.getToolOptions(toolName);
    if (
      mode === Enums.ToolModes.Active ||
      mode === Enums.ToolModes.Passive ||
      mode === Enums.ToolModes.Enabled
    ) {
      if (options.replaceExisting) {
        // Opt-in behavior for callers that need replacement semantics.
        toolGroup.setToolDisabled(toolName);
      }
      toolGroup.setToolActive(toolName, { bindings });
    }
  }

  /**
   * Radimal: gives each listed tool exactly these plain mouse buttons, keeping
   * its other bindings, applies that live and persists it. cs3d lets two active
   * tools share a button (the first added wins), so callers pass every
   * button-capable tool — an empty list takes a tool's buttons away.
   */
  public assignMouseButtons(toolGroupId: string, buttonsByTool: Record<string, number[]>): void {
    for (const [toolName, buttons] of Object.entries(buttonsByTool)) {
      const bindings = this._withPlainButtons(toolGroupId, toolName, buttons);
      this._setPlainButtonsLive(toolGroupId, toolName, buttons);
      this.persistToolBindings(toolGroupId, toolName, bindings);
    }
    // Mirror groups already open this session follow live; on load they read
    // the source group's saved choices (_loadPersistedBindings).
    if (toolGroupId === MOUSE_PREF_SOURCE_GROUP) {
      for (const mirrorId of MOUSE_PREF_MIRROR_GROUPS) {
        if (!ToolGroupManager.getToolGroup(mirrorId)) {
          continue;
        }
        for (const [toolName, buttons] of Object.entries(buttonsByTool)) {
          this._addMissingMirrorTool(mirrorId, toolName, buttons);
          this._withPlainButtons(mirrorId, toolName, buttons);
          this._setPlainButtonsLive(mirrorId, toolName, buttons);
        }
      }
    }
  }

  public getAllToolBindings(): Array<{
    toolGroupId: string;
    toolName: string;
    bindings: Array<Record<string, unknown>>;
  }> {
    const result = [];
    for (const [toolGroupId, toolMap] of this.toolBindingsMap) {
      for (const [toolName, bindings] of toolMap) {
        result.push({ toolGroupId, toolName, bindings });
      }
    }
    return result;
  }

  private _setToolsMode(toolGroup, tools) {
    const { active, passive, enabled, disabled } = tools;

    if (active) {
      active.forEach(({ toolName, bindings }) => {
        if (bindings) {
          this.setToolBindings(toolGroup.id, toolName, bindings);
          this._setDefaultToolBindingsIfMissing(toolGroup.id, toolName, bindings);
        }
        toolGroup.setToolActive(toolName, { bindings });
      });
    }

    if (passive) {
      passive.forEach(({ toolName, bindings }) => {
        if (bindings) {
          this.setToolBindings(toolGroup.id, toolName, bindings);
          this._setDefaultToolBindingsIfMissing(toolGroup.id, toolName, bindings);
        }
        toolGroup.setToolPassive(toolName);
      });
    }

    if (enabled) {
      enabled.forEach(({ toolName, bindings }) => {
        if (bindings) {
          this.setToolBindings(toolGroup.id, toolName, bindings);
          this._setDefaultToolBindingsIfMissing(toolGroup.id, toolName, bindings);
        }
        toolGroup.setToolEnabled(toolName);
      });
    }

    if (disabled) {
      disabled.forEach(({ toolName, bindings }) => {
        if (bindings) {
          this.setToolBindings(toolGroup.id, toolName, bindings);
          this._setDefaultToolBindingsIfMissing(toolGroup.id, toolName, bindings);
        }
        toolGroup.setToolDisabled(toolName);
      });
    }
  }

  private _setDefaultToolBindingsIfMissing(
    toolGroupId: string,
    toolName: string,
    bindings: ToolBindings
  ): void {
    if (!this.defaultToolBindingsMap.has(toolGroupId)) {
      this.defaultToolBindingsMap.set(toolGroupId, new Map());
    }

    const toolMap = this.defaultToolBindingsMap.get(toolGroupId);
    if (!toolMap.has(toolName)) {
      toolMap.set(toolName, this._cloneToolBindings(bindings));
    }
  }

  private _addTools(toolGroup, tools) {
    // Radimal: the Invert Zoom preference applies to every Zoom tool in every
    // tool group, so drag zoom has the same direction in all viewports and modes.
    const invertZoom = utils.getZoomInversion();
    const addTools = tools => {
      tools.forEach(({ toolName, parentTool, configuration }) => {
        if (invertZoom && (toolName === 'Zoom' || parentTool === 'Zoom')) {
          configuration = { ...configuration, invertDrag: true }; // mouse drag only (WheelZoomTool)
        }
        if (parentTool) {
          toolGroup.addToolInstance(toolName, parentTool, {
            ...configuration,
          });
        } else {
          toolGroup.addTool(toolName, { ...configuration });
        }
      });
    };

    if (tools.active) {
      addTools(tools.active);
    }

    if (tools.passive) {
      addTools(tools.passive);
    }

    if (tools.enabled) {
      addTools(tools.enabled);
    }

    if (tools.disabled) {
      addTools(tools.disabled);
    }
  }

  private _withPlainButtons(toolGroupId: string, toolName: string, buttons: number[]) {
    const bindings = [
      ...(this.getToolBindings(toolGroupId, toolName) || []).filter(b => !isPlainButton(b)),
      ...buttons.map(mouseButton => ({ mouseButton })),
    ];
    this.setToolBindings(toolGroupId, toolName, bindings);
    return bindings;
  }

  /**
   * Radimal (3.10 parity): SR and MPR groups lack some button tools (no
   * PlanarRotate; SR has SRLength, not Length). Add the reader's chosen tool,
   * or the button they gave it has no owner in that group.
   */
  private _addMissingMirrorTool(toolGroupId: string, toolName: string, buttons: unknown[]): void {
    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
    if (
      buttons.length &&
      MOUSE_PREF_MIRROR_GROUPS.includes(toolGroupId) &&
      toolGroup &&
      !toolGroup.hasTool(toolName)
    ) {
      toolGroup.addTool(toolName);
      // cs3d's addTool sets no mode, and getToolOptions is undefined until one is.
      toolGroup.setToolPassive(toolName);
    }
  }

  private _setPlainButtonsLive(toolGroupId: string, toolName: string, buttons: number[]): void {
    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);
    if (!toolGroup?.hasTool(toolName)) {
      return;
    }
    // Strips only plain buttons; the tool stays Active if touch/wheel remain.
    toolGroup.setToolPassive(toolName, {
      removeAllBindings: PLAIN_BUTTONS.map(mouseButton => ({ mouseButton })),
    });
    if (buttons.length) {
      toolGroup.setToolActive(toolName, {
        bindings: buttons.map(mouseButton => ({ mouseButton })),
      });
    }
  }

  /**
   * Radimal: one-time conversion of 3.10's mouse-button choices so readers keep
   * them when view.radimal.ai moves to 3.13. 3.10 applied them to every tool
   * group with WindowLevel/Pan/Zoom fallbacks; 3.13's preferences cover the
   * default group. The legacy key is left in place in case of a rollback.
   */
  private _migrateLegacyMouseButtons(toolGroupId: string): void {
    if (toolGroupId !== 'default') {
      return;
    }
    try {
      if (localStorage.getItem(LEGACY_BUTTONS_MIGRATED_KEY)) {
        return;
      }
      // Marked only once there is something to convert (as hotkeys do), so a
      // 3.13 visit before the 3.10 choices exist never blocks converting them.
      const legacy = JSON.parse(localStorage.getItem(LEGACY_BUTTONS_KEY));
      if (!Array.isArray(legacy)) {
        return;
      }
      localStorage.setItem(LEGACY_BUTTONS_MIGRATED_KEY, 'true');
      if (this._readPersistedToolBindings()[toolGroupId]) {
        return;
      }
      const toolFor = id => legacy.find(b => b?.id === id)?.commandOptions?.toolName;
      const assignment = [
        [Enums.MouseBindings.Primary, toolFor('leftMouseButton') || 'WindowLevel'],
        [Enums.MouseBindings.Secondary, toolFor('rightMouseButton') || 'Pan'],
        [Enums.MouseBindings.Auxiliary, toolFor('middleMouseButton') || 'Zoom'],
      ];
      const buttonsByTool = { WindowLevel: [], Pan: [], Zoom: [], StackScroll: [], Length: [] };
      assignment.forEach(([button, toolName]) => buttonsByTool[toolName]?.push(button));

      for (const [toolName, buttons] of Object.entries(buttonsByTool)) {
        this.persistToolBindings(
          toolGroupId,
          toolName,
          this._withPlainButtons(toolGroupId, toolName, buttons)
        );
      }
    } catch {
      // corrupt legacy value: keep 3.13 defaults
    }
  }

  private _loadPersistedBindings(toolGroupId: string): void {
    this._migrateLegacyMouseButtons(toolGroupId);
    const persisted = this._readPersistedToolBindings();
    // Mirror groups take the reader's button choices from the source group,
    // with anything saved for the group itself (e.g. mpr Crosshairs) on top.
    const toolGroupBindings = MOUSE_PREF_MIRROR_GROUPS.includes(toolGroupId)
      ? { ...persisted[MOUSE_PREF_SOURCE_GROUP], ...persisted[toolGroupId] }
      : persisted[toolGroupId];
    if (!toolGroupBindings || !Object.keys(toolGroupBindings).length) {
      return;
    }

    const toolGroup = ToolGroupManager.getToolGroup(toolGroupId);

    const isWheel = binding => binding?.mouseButton === Enums.MouseBindings.Wheel;

    for (const [toolName, bindings] of Object.entries(toolGroupBindings)) {
      // Radimal: wheel ownership is decided at mode entry (applyWheelPreferences),
      // not by persisted button bindings — keep the tool's current wheel binding.
      const wheelBindings = (this.getToolBindings(toolGroupId, toolName) || []).filter(isWheel);
      this.setToolBindings(toolGroupId, toolName, [
        ...(bindings as ToolBindings).filter(b => !isWheel(b)),
        ...wheelBindings,
      ]);

      this._addMissingMirrorTool(
        toolGroupId,
        toolName,
        (bindings as ToolBindings).filter(isPlainButton)
      );
      if (!toolGroup || !toolGroup.hasTool(toolName)) {
        continue;
      }

      // A saved button activates a Passive tool too (e.g. Length on a button).
      const { mode } = toolGroup.getToolOptions(toolName) ?? {};
      if (
        mode === Enums.ToolModes.Active ||
        (mode === Enums.ToolModes.Passive && (bindings as ToolBindings).some(isPlainButton))
      ) {
        this.applyToolBindings(toolGroupId, toolName, { replaceExisting: true });
      }
    }

    // A saved button belongs to that tool alone: take it off tools that got it
    // at mode entry (e.g. StackScroll's right-drag under wheel = Zoom vs a
    // saved right-click Zoom).
    const claimed = new Set(
      Object.values(toolGroupBindings)
        .flat()
        .filter(isPlainButton)
        .map(b => b.mouseButton)
    );
    for (const [toolName, bindings] of this.toolBindingsMap.get(toolGroupId) || []) {
      const plain = bindings.filter(isPlainButton).map(b => b.mouseButton as number);
      if (toolGroupBindings[toolName] || !plain.some(button => claimed.has(button))) {
        continue;
      }
      const kept = plain.filter(button => !claimed.has(button));
      this._withPlainButtons(toolGroupId, toolName, kept);
      this._setPlainButtonsLive(toolGroupId, toolName, kept);
    }
  }

  private _readPersistedToolBindings(): PersistedToolBindings {
    try {
      const stored = localStorage.getItem(this._getToolBindingsStorageKey());
      if (!stored) {
        return {};
      }

      const parsed = JSON.parse(stored);
      if (!parsed || typeof parsed !== 'object') {
        return {};
      }

      return parsed as PersistedToolBindings;
    } catch {
      // ignore corrupt localStorage
      return {};
    }
  }

  private _writePersistedToolBindings(bindings: PersistedToolBindings): void {
    const storageKey = this._getToolBindingsStorageKey();
    if (!Object.keys(bindings).length) {
      localStorage.removeItem(storageKey);
      return;
    }

    localStorage.setItem(storageKey, JSON.stringify(bindings));
  }

  private _cloneToolBindings(bindings: ToolBindings): ToolBindings {
    return bindings.map(binding => ({ ...binding }));
  }

  private _getToolBindingsStorageKey(): string {
    const customizationValue = this.customizationService?.getCustomization(
      'ohif.userPreferences.toolBindingsStorageKey'
    );

    return typeof customizationValue === 'string' && customizationValue.length > 0
      ? customizationValue
      : 'user-preferred-tool-bindings';
  }

  private _onToolActivated = (evt: Types.EventTypes.ToolActivatedEventType) => {
    const { toolGroupId, toolName, toolBindingsOptions } = evt.detail;
    const isPrimaryTool = toolBindingsOptions.bindings?.some(
      binding => binding.mouseButton === Enums.MouseBindings.Primary
    );

    const callbackProps = {
      toolGroupId,
      toolName,
      toolBindingsOptions,
    };

    this._broadcastEvent(EVENTS.TOOL_ACTIVATED, callbackProps);

    if (isPrimaryTool) {
      this._broadcastEvent(EVENTS.PRIMARY_TOOL_ACTIVATED, callbackProps);
    }
  };
}
