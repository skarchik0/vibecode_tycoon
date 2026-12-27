import type { WorkerRoleId } from '../config/workers';
import type { GameSimulation } from '../engine/simulation';
import type { GameEvent, OfflineProgressResult, SimulationState } from '../engine/simulationTypes';
import { platform, type PlatformSDK } from './yandexSdk';

const SAVE_VERSION = 1;
const LOCAL_SAVE_KEY = 'vct_save_v1';
const MOCK_SDK_SAVE_KEY = 'vct_mock_save';
const AUTOSAVE_INTERVAL_MS = 15_000;
const OFFLINE_MIN_SECONDS = 60;

export type SaveSource = 'platform' | 'local' | 'none';
export type SaveReason = 'interval' | 'purchase' | 'ipo' | 'visibilitychange' | 'pagehide' | 'manual';

export interface LoadSaveResult {
  loaded: boolean;
  source: SaveSource;
  lastSaveTimestamp: number;
  offlineSeconds: number;
  offlineProgress: OfflineProgressResult | null;
}

export interface SaveManagerOptions {
  sdk?: PlatformSDK;
  localStorageKey?: string;
  autosaveIntervalMs?: number;
  /** Start periodic & lifecycle autosaves immediately after `load()` (default: true). */
  autoStartOnLoad?: boolean;
}

interface ParsedCandidate {
  source: 'platform' | 'local';
  lastSaveTimestamp: number;
  serialized: string;
  stateRecord: Record<string, unknown>;
}

type SimulationWithOfflineCalc = GameSimulation & {
  calculateOfflineProgress?: (offlineSeconds: number) => OfflineProgressResult | number | void;
};

type HookedSimMethods = {
  buyModel: GameSimulation['buyModel'];
  buyDesk: GameSimulation['buyDesk'];
  buyOfficeUpgrade: GameSimulation['buyOfficeUpgrade'];
  buyOffice: GameSimulation['buyOffice'];
  hireWorker: GameSimulation['hireWorker'];
  performIpo: GameSimulation['performIpo'];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export class SaveManager {
  private readonly simulation: GameSimulation;
  private readonly sdk: PlatformSDK;
  private readonly localKey: string;
  private readonly autosaveIntervalMs: number;
  private readonly autoStartOnLoad: boolean;

  private autosaveTimerId: number | null = null;
  private listenersAttached = false;
  private origMethods: HookedSimMethods | null = null;
  private isLoaded = false;
  private suppressAutoSave = false;
  private disposed = false;

  private inFlightCloudSave: Promise<void> | null = null;
  private pendingCloudPayload: Record<string, unknown> | null = null;

  constructor(simulation: GameSimulation, options: SaveManagerOptions = {}) {
    this.simulation = simulation;
    this.sdk = options.sdk ?? platform;
    this.localKey = options.localStorageKey ?? LOCAL_SAVE_KEY;
    this.autosaveIntervalMs = options.autosaveIntervalMs ?? AUTOSAVE_INTERVAL_MS;
    this.autoStartOnLoad = options.autoStartOnLoad ?? true;
  }

  /**
   * Reads both PlatformSDK and localStorage, picks the fresher snapshot by `lastSaveTimestamp`,
   * hydrates simulation state, and calculates offline progress if elapsed > 60 seconds.
   */
  public async load(nowMs: number = Date.now()): Promise<LoadSaveResult> {
    const [platformRaw, localRaw] = await Promise.all([
      this.readPlatformRaw(),
      Promise.resolve(this.readLocalRaw()),
    ]);

    const platformCandidate = this.parseCandidate(platformRaw, 'platform');
    const localCandidate = this.parseCandidate(localRaw, 'local');
    const chosen = this.pickFresherCandidate(platformCandidate, localCandidate);

    this.suppressAutoSave = false;

    if (!chosen) {
      this.isLoaded = true;
      if (this.autoStartOnLoad) {
        this.startAutoSave();
      }
      return {
        loaded: false,
        source: 'none',
        lastSaveTimestamp: this.simulation.state.lastSaveTimestamp,
        offlineSeconds: 0,
        offlineProgress: null,
      };
    }

    const savedTimestamp = chosen.lastSaveTimestamp;
    const offlineSeconds = Math.max(0, (nowMs - savedTimestamp) / 1000);

    this.applyCandidateToSimulation(chosen, savedTimestamp);

    let offlineProgress: OfflineProgressResult | null = null;
    if (offlineSeconds > OFFLINE_MIN_SECONDS) {
      offlineProgress = this.runOfflineProgress(offlineSeconds, nowMs);
    }

    this.simulation.state.lastSaveTimestamp = nowMs;
    this.isLoaded = true;

    if (this.autoStartOnLoad) {
      this.startAutoSave();
    }

    return {
      loaded: true,
      source: chosen.source,
      lastSaveTimestamp: savedTimestamp,
      offlineSeconds,
      offlineProgress,
    };
  }

  /** Saves immediately to localStorage (sync) and PlatformSDK (async, coalesced). */
  public async save(_reason: SaveReason = 'manual'): Promise<boolean> {
    if (this.disposed) return false;
    this.suppressAutoSave = false;
    this.isLoaded = true;

    const payload = this.buildSavePayload();
    if (!payload) return false;

    const localOk = this.writeLocalRaw(payload);
    const cloudOk = await this.writePlatformRaw(payload);
    return localOk || cloudOk;
  }

  /** Synchronous local write + fire-and-forget cloud write for lifecycle/purchase hooks. */
  public triggerAutoSave(reason: SaveReason): void {
    if (this.disposed || !this.isLoaded || this.suppressAutoSave) {
      return;
    }
    const payload = this.buildSavePayload();
    if (!payload) return;

    this.writeLocalRaw(payload);
    void this.writePlatformRaw(payload);
    void reason;
  }

  /** Inspects simulation events and triggers autosave on purchases / office changes / IPO. */
  public handleGameEvents(events: readonly GameEvent[]): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev) continue;
      if (ev.type === 'ipo') {
        this.suppressAutoSave = false;
        this.triggerAutoSave('ipo');
        return;
      }
      if (ev.type === 'purchase' || ev.type === 'office_change') {
        this.suppressAutoSave = false;
        this.triggerAutoSave('purchase');
        return;
      }
    }
  }

  /** Starts the 15s interval, purchase/IPO hooks, `visibilitychange` and `pagehide` listeners. */
  public startAutoSave(): void {
    if (this.disposed) return;

    if (this.autosaveTimerId === null && typeof window !== 'undefined') {
      this.autosaveTimerId = window.setInterval(() => {
        this.triggerAutoSave('interval');
      }, this.autosaveIntervalMs);
    }

    if (!this.listenersAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('pagehide', this.handlePageHide);
      this.listenersAttached = true;
    }

    this.hookSimulationEconomy();
  }

  public stopAutoSave(): void {
    if (this.autosaveTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.autosaveTimerId);
      this.autosaveTimerId = null;
    }

    if (this.listenersAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('pagehide', this.handlePageHide);
      this.listenersAttached = false;
    }

    this.unhookSimulationEconomy();
  }

  /** Dev-mode reset: clears localStorage + cloud save and resets `GameSimulation`. */
  public async wipeSave(): Promise<void> {
    this.suppressAutoSave = true;
    this.pendingCloudPayload = null;

    const storage = getSafeLocalStorage();
    if (storage) {
      try {
        storage.removeItem(this.localKey);
      } catch {
        /* ignore */
      }
      try {
        storage.removeItem(MOCK_SDK_SAVE_KEY);
      } catch {
        /* ignore */
      }
    }

    try {
      await this.sdk.saveData({
        version: SAVE_VERSION,
        __wiped: true,
        lastSaveTimestamp: 0,
      });
    } catch {
      /* ignore */
    }

    try {
      this.simulation.reset();
    } catch {
      /* ignore */
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopAutoSave();
    this.pendingCloudPayload = null;
  }

  // ==========================================================================
  // INTERNALS
  // ==========================================================================

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.triggerAutoSave('visibilitychange');
    }
  };

  private readonly handlePageHide = (): void => {
    this.triggerAutoSave('pagehide');
  };

  private hookSimulationEconomy(): void {
    if (this.origMethods) return;
    const sim = this.simulation;
    const orig: HookedSimMethods = {
      buyModel: sim.buyModel.bind(sim),
      buyDesk: sim.buyDesk.bind(sim),
      buyOfficeUpgrade: sim.buyOfficeUpgrade.bind(sim),
      buyOffice: sim.buyOffice.bind(sim),
      hireWorker: sim.hireWorker.bind(sim),
      performIpo: sim.performIpo.bind(sim),
    };
    this.origMethods = orig;

    const onActionSuccess = (reason: 'purchase' | 'ipo'): void => {
      this.suppressAutoSave = false;
      this.isLoaded = true;
      this.triggerAutoSave(reason);
    };

    sim.buyModel = (tierId: string): boolean => {
      const ok = orig.buyModel(tierId);
      if (ok) onActionSuccess('purchase');
      return ok;
    };

    sim.buyDesk = (): boolean => {
      const ok = orig.buyDesk();
      if (ok) onActionSuccess('purchase');
      return ok;
    };

    sim.buyOfficeUpgrade = (upgradeId: string): boolean => {
      const ok = orig.buyOfficeUpgrade(upgradeId);
      if (ok) onActionSuccess('purchase');
      return ok;
    };

    sim.buyOffice = (officeId: number): boolean => {
      const ok = orig.buyOffice(officeId);
      if (ok) onActionSuccess('purchase');
      return ok;
    };

    sim.hireWorker = (roleId: WorkerRoleId): boolean => {
      const ok = orig.hireWorker(roleId);
      if (ok) onActionSuccess('purchase');
      return ok;
    };

    sim.performIpo = (): boolean => {
      const ok = orig.performIpo();
      if (ok) onActionSuccess('ipo');
      return ok;
    };
  }

  private unhookSimulationEconomy(): void {
    if (!this.origMethods) return;
    const sim = this.simulation;
    sim.buyModel = this.origMethods.buyModel;
    sim.buyDesk = this.origMethods.buyDesk;
    sim.buyOfficeUpgrade = this.origMethods.buyOfficeUpgrade;
    sim.buyOffice = this.origMethods.buyOffice;
    sim.hireWorker = this.origMethods.hireWorker;
    sim.performIpo = this.origMethods.performIpo;
    this.origMethods = null;
  }

  private buildSavePayload(): Record<string, unknown> | null {
    try {
      const now = Date.now();
      this.simulation.state.lastSaveTimestamp = now;
      const serialized = this.simulation.serialize();
      return {
        version: SAVE_VERSION,
        lastSaveTimestamp: now,
        serialized,
      };
    } catch {
      return null;
    }
  }

  private async readPlatformRaw(): Promise<Record<string, unknown> | null> {
    try {
      const data = await this.sdk.loadData();
      return isRecord(data) ? data : null;
    } catch {
      return null;
    }
  }

  private readLocalRaw(): Record<string, unknown> | null {
    const storage = getSafeLocalStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(this.localKey);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private writeLocalRaw(payload: Record<string, unknown>): boolean {
    const storage = getSafeLocalStorage();
    if (!storage) return false;
    try {
      storage.setItem(this.localKey, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  private async writePlatformRaw(payload: Record<string, unknown>): Promise<boolean> {
    this.pendingCloudPayload = payload;
    if (this.inFlightCloudSave) {
      try {
        await this.inFlightCloudSave;
        return true;
      } catch {
        return false;
      }
    }

    let ok = true;
    this.inFlightCloudSave = (async () => {
      while (this.pendingCloudPayload) {
        const next = this.pendingCloudPayload;
        this.pendingCloudPayload = null;
        try {
          await this.sdk.saveData(next);
        } catch {
          ok = false;
        }
      }
    })();

    try {
      await this.inFlightCloudSave;
    } finally {
      this.inFlightCloudSave = null;
    }
    return ok;
  }

  private parseCandidate(
    raw: Record<string, unknown> | null,
    source: 'platform' | 'local',
  ): ParsedCandidate | null {
    if (!raw || raw.__wiped === true) {
      return null;
    }

    try {
      let stateRecord: Record<string, unknown> | null = null;
      let serialized = '';

      if (typeof raw.serialized === 'string') {
        serialized = raw.serialized;
        const parsedInner: unknown = JSON.parse(serialized);
        if (isRecord(parsedInner)) {
          stateRecord = isRecord(parsedInner.state) ? parsedInner.state : parsedInner;
        }
      } else if (isRecord(raw.state)) {
        stateRecord = raw.state;
        serialized = JSON.stringify(raw.state);
      } else if (typeof raw.cash === 'number' && typeof raw.currentModelId === 'string') {
        stateRecord = raw;
        serialized = JSON.stringify(raw);
      }

      if (!stateRecord || !serialized) {
        return null;
      }

      const topTs = typeof raw.lastSaveTimestamp === 'number' ? raw.lastSaveTimestamp : NaN;
      const innerTs =
        typeof stateRecord.lastSaveTimestamp === 'number' ? stateRecord.lastSaveTimestamp : NaN;
      const timestamp = Number.isFinite(topTs) ? topTs : innerTs;

      if (!Number.isFinite(timestamp) || timestamp <= 0) {
        return null;
      }

      return {
        source,
        lastSaveTimestamp: timestamp,
        serialized,
        stateRecord,
      };
    } catch {
      return null;
    }
  }

  private pickFresherCandidate(
    a: ParsedCandidate | null,
    b: ParsedCandidate | null,
  ): ParsedCandidate | null {
    if (a && b) {
      return b.lastSaveTimestamp > a.lastSaveTimestamp ? b : a;
    }
    return a ?? b;
  }

  private applyCandidateToSimulation(candidate: ParsedCandidate, savedTimestamp: number): void {
    let deserialized = false;
    try {
      deserialized = this.simulation.deserialize(candidate.serialized);
    } catch {
      deserialized = false;
    }

    if (!deserialized) {
      this.hydrateStateFallback(candidate.stateRecord);
    }

    this.simulation.state.lastSaveTimestamp = savedTimestamp;
  }

  private hydrateStateFallback(rec: Record<string, unknown>): void {
    const base = this.simulation.state;
    const nextStats = isRecord(rec.stats)
      ? { ...base.stats, ...(rec.stats as Partial<SimulationState['stats']>) }
      : base.stats;
    const nextCornerCut = isRecord(rec.cornerCutChoice)
      ? {
          ...base.cornerCutChoice,
          ...(rec.cornerCutChoice as Partial<SimulationState['cornerCutChoice']>),
        }
      : base.cornerCutChoice;

    const merged: SimulationState = {
      ...base,
      ...(rec as Partial<SimulationState>),
      stats: nextStats,
      cornerCutChoice: nextCornerCut,
    };
    this.simulation.state = merged;
  }

  private runOfflineProgress(offlineSeconds: number, nowMs: number): OfflineProgressResult {
    const simCompat = this.simulation as SimulationWithOfflineCalc;
    try {
      if (typeof simCompat.calculateOfflineProgress === 'function') {
        const res = simCompat.calculateOfflineProgress(offlineSeconds);
        if (res && typeof res === 'object' && 'earned' in res) {
          return res;
        }
        return {
          elapsedSec: offlineSeconds,
          cappedSec: offlineSeconds,
          earned: typeof res === 'number' ? res : 0,
          releasedCount: 0,
        };
      }
      return this.simulation.applyOfflineProgress(nowMs);
    } catch {
      return {
        elapsedSec: offlineSeconds,
        cappedSec: 0,
        earned: 0,
        releasedCount: 0,
      };
    }
  }
}
