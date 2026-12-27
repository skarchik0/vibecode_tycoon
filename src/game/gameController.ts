import { ACHIEVEMENTS, type AchievementId } from './config/achievements';
import { EVENTS, EVENTS_BY_ID, type GameEventId } from './config/events';
import { MODELS, MODELS_BY_ID } from './config/models';
import { OFFICES, OFFICES_BY_ID } from './config/offices';
import { PROJECTS } from './config/projects';
import { WORKERS, type WorkerRoleId } from './config/workers';
import { audio } from './engine/audio';
import { OfficeScene, type SceneInteraction, type WorldPoint } from './engine/scene';
import { GameSimulation } from './engine/simulation';
import type { BugInstance, GameEvent } from './engine/simulationTypes';
import { SaveManager } from './platform/saveManager';
import { platform, type Lang } from './platform/yandexSdk';
import { BOSS_YELL_KEYS, formatMoney, t } from '../i18n/strings';
import {
  registerGameController,
  useGameStore,
  type FloatingTextItem,
  type FloatingVariant,
  type GameControllerBridge,
  type OfflineModalData,
  type ProjectSnapshot,
  type QuestSnapshot,
  type WorkerSnapshot,
} from '../store/useGameStore';

const SNAPSHOT_INTERVAL_SEC = 0.18;
const SCENE_SYNC_INTERVAL_SEC = 0.1;
const FLOATING_MAX = 25;
const FLOATING_TTL_MS = 1250;

const CRUNCH_DURATION_SEC = 8;
const CRUNCH_CLICK_GAIN = 12;
const CRUNCH_CRIT_GAIN = 24;
const CRUNCH_DECAY_PER_SEC = 14;
const CRUNCH_GRACE_MS = 650;

const IPO_BASE_MIN_CASH = 50_000;
const IPO_GROWTH_SWITCH_THRESHOLD = 2_000_000;
const IPO_SHARE_DIVISOR = 25_000;
const IPO_MULT_PER_SHARE = 0.25;

const MAX_BUGS = 8;
const OFFLINE_CAP_SEC = 4 * 3600;
const OFFLINE_EFFICIENCY = 0.5;
const FIRST_EVENT_MIN_SEC = 46;
const FIRST_EVENT_MAX_SEC = 56;
const NEXT_EVENT_MIN_SEC = 55;
const NEXT_EVENT_MAX_SEC = 80;

const LANG_STORAGE_KEY = 'vct_lang';
const QUEST_STORAGE_KEY = 'vct_quest_v1';

type QuestKind = 'clicks' | 'release' | 'buy_upgrade' | 'scold_afk' | 'squash_bugs';

interface QuestDef {
  readonly id: string;
  readonly kind: QuestKind;
  readonly titleKey: string;
  readonly baseTarget: number;
  readonly baseReward: number;
}

const QUEST_CYCLE: readonly QuestDef[] = [
  { id: 'clicks_15', kind: 'clicks', titleKey: 'quest.clicks_15', baseTarget: 15, baseReward: 60 },
  { id: 'release_2', kind: 'release', titleKey: 'quest.release_2', baseTarget: 2, baseReward: 140 },
  { id: 'buy_upgrade_1', kind: 'buy_upgrade', titleKey: 'quest.buy_upgrade_1', baseTarget: 1, baseReward: 180 },
  { id: 'scold_afk_2', kind: 'scold_afk', titleKey: 'quest.scold_afk_2', baseTarget: 2, baseReward: 220 },
  { id: 'squash_bugs_3', kind: 'squash_bugs', titleKey: 'quest.squash_bugs_3', baseTarget: 3, baseReward: 260 },
] as const;

interface QuestProgressState {
  index: number;
  cycle: number;
  current: number;
}

function loadSavedLang(): Lang {
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (raw === 'ru' || raw === 'en') return raw;
  } catch {
    /* ignore */
  }
  return platform.getLang();
}

function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
}

function loadQuestState(): QuestProgressState {
  try {
    const raw = window.localStorage.getItem(QUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<QuestProgressState>;
      if (
        typeof parsed.index === 'number' &&
        typeof parsed.cycle === 'number' &&
        typeof parsed.current === 'number' &&
        parsed.index >= 0 &&
        parsed.index < QUEST_CYCLE.length
      ) {
        return {
          index: Math.floor(parsed.index),
          cycle: Math.max(0, Math.floor(parsed.cycle)),
          current: Math.max(0, Math.floor(parsed.current)),
        };
      }
    }
  } catch {
    /* ignore */
  }
  return { index: 0, cycle: 0, current: 0 };
}

function saveQuestState(q: QuestProgressState): void {
  try {
    window.localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(q));
  } catch {
    /* ignore */
  }
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class GameController implements GameControllerBridge {
  private readonly sim: GameSimulation;
  private readonly scene: OfficeScene;
  private readonly saveManager: SaveManager;

  private lang: Lang;
  private rafId = 0;
  private running = false;
  private disposed = false;
  private tabHidden = false;
  private windowBlurred = false;
  private adBusy = false;
  private booted = false;
  private gameplayActive = false;
  private unsubscribeStore: (() => void) | null = null;
  private lastLeaderboardSubmitMs = 0;
  private lastLeaderboardScore = 0;

  private lastFrameMs = 0;
  private snapshotAcc = 0;
  private sceneSyncAcc = 0;
  private timeScale: 1 | 10 = 1;

  // Crunch combo
  private crunchCharge = 0;
  private crunchActive = false;
  private crunchTimeLeft = 0;
  private crunchMult = 1;
  private lastLaptopClickMs = 0;

  // Tracking maps
  private readonly projectInitialMrr = new Map<string, number>();
  private floatingTexts: FloatingTextItem[] = [];
  private floatingSeq = 1;
  private bugSeq = 1;
  private yellSeq = 0;
  private questState: QuestProgressState;
  private pendingOffline: OfflineModalData | null = null;

  constructor(container: HTMLElement) {
    this.lang = loadSavedLang();
    this.questState = loadQuestState();

    this.sim = new GameSimulation();
    this.ensureValidProjectTemplate();
    this.sim.state.nextEventTimer = randomBetween(FIRST_EVENT_MIN_SEC, FIRST_EVENT_MAX_SEC);

    this.scene = new OfficeScene(container, this.sim, {
      driveSimulation: false,
      manualLoop: true,
      onInteract: (info) => this.handleSceneInteract(info),
    });

    this.saveManager = new SaveManager(this.sim, {
      sdk: platform,
      autoStartOnLoad: false,
    });

    registerGameController(this);

    platform.setAdLifecycleHooks({
      onPause: () => {
        this.adBusy = true;
        useGameStore.getState().setUiState({ adBusy: true });
        this.stopLoop();
        audio.setPausedBySystem(true);
        this.syncGameplayState();
      },
      onResume: () => {
        if (this.disposed) return;
        this.adBusy = false;
        useGameStore.getState().setUiState({ adBusy: false });
        this.tryResumeFromBackground();
      },
    });

    let prevShopOpen = false;
    this.unsubscribeStore = useGameStore.subscribe((state) => {
      if (state.shopOpen !== prevShopOpen) {
        prevShopOpen = state.shopOpen;
        this.syncGameplayState();
      }
    });

    useGameStore.getState().setUiState({
      lang: this.lang,
      muted: audio.muted,
      shopOpen: false,
      offlineModal: null,
      eventModalDismissedId: null,
      devOpen: false,
      timeScale: 1,
      adBusy: false,
    });

    this.tabHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    this.attachLifecycleListeners();

    this.pushSnapshot(performance.now());
    void this.boot();
  }

  private async boot(): Promise<void> {
    try {
      await platform.init();
    } catch {
      /* continue with fallback */
    }
    if (this.disposed) return;

    // If user didn't explicitly toggle language yet, adopt SDK language
    try {
      const savedLang = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (savedLang !== 'ru' && savedLang !== 'en') {
        const sdkLang = platform.getLang();
        if (sdkLang !== this.lang) {
          this.lang = sdkLang;
          useGameStore.getState().setUiState({ lang: sdkLang });
        }
      }
    } catch {
      /* ignore */
    }

    try {
      const loadRes = await this.saveManager.load(Date.now());
      if (this.disposed) return;

      this.ensureValidProjectTemplate();
      this.syncProjectInitialMrr();

      if (this.sim.state.nextEventTimer <= 0) {
        const isFresh =
          this.sim.state.stats.totalEventsResolved === 0 &&
          this.sim.state.stats.totalEventsFailed === 0;
        this.sim.state.nextEventTimer = isFresh
          ? randomBetween(FIRST_EVENT_MIN_SEC, FIRST_EVENT_MAX_SEC)
          : randomBetween(NEXT_EVENT_MIN_SEC, NEXT_EVENT_MAX_SEC);
      }

      if (loadRes.loaded && loadRes.offlineSeconds > 60) {
        const capped = Math.min(loadRes.offlineSeconds, OFFLINE_CAP_SEC);
        const simEarned = loadRes.offlineProgress?.earned ?? 0;
        const calculatedEarned =
          simEarned > 0
            ? Math.round(simEarned)
            : Math.round(this.sim.state.mrr * this.sim.state.permanentMult * capped * OFFLINE_EFFICIENCY);
        if (calculatedEarned >= 10) {
          // If simulation already credited it, revert so claimOffline credits cleanly once (or 2x)
          if (simEarned > 0 && this.sim.state.cash >= simEarned) {
            this.sim.state.cash -= simEarned;
          }
          this.pendingOffline = {
            elapsedSec: capped,
            earned: calculatedEarned,
          };
          useGameStore.getState().setUiState({ offlineModal: this.pendingOffline });
        }
      }

      this.saveManager.startAutoSave();
    } catch {
      if (!this.disposed) {
        this.saveManager.startAutoSave();
      }
    }

    if (this.disposed) return;
    this.scene.syncWithSimulation();
    // Render one frame before signaling LoadingAPI.ready() so screen is never black
    this.scene.step(0);
    this.pushSnapshot(performance.now());
    platform.ready();
    platform.showBanner();
    this.booted = true;

    if (!this.shouldPauseLoop()) {
      this.startLoop();
    }
    this.syncGameplayState();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.booted = false;
    this.stopLoop();
    platform.gameplayStop();
    this.gameplayActive = false;
    platform.hideBanner();
    platform.setAdLifecycleHooks(null);
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    this.detachLifecycleListeners();
    registerGameController(null);
    this.saveManager.triggerAutoSave('pagehide');
    this.saveManager.dispose();
    this.scene.dispose();
  }

  // ==========================================================================
  // LIFECYCLE & MAIN LOOP
  // ==========================================================================

  private attachLifecycleListeners(): void {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('focus', this.onWindowFocus);
    window.addEventListener('pagehide', this.onPageHide);
  }

  private detachLifecycleListeners(): void {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('focus', this.onWindowFocus);
    window.removeEventListener('pagehide', this.onPageHide);
  }

  private readonly onPageHide = (): void => {
    this.pauseForBackground();
  };

  private readonly onVisibilityChange = (): void => {
    this.tabHidden = document.visibilityState === 'hidden';
    if (this.tabHidden) {
      this.pauseForBackground();
    } else {
      this.windowBlurred = false;
      this.tryResumeFromBackground();
    }
  };

  private readonly onWindowBlur = (): void => {
    this.windowBlurred = true;
    this.pauseForBackground();
  };

  private readonly onWindowFocus = (): void => {
    this.windowBlurred = false;
    this.tryResumeFromBackground();
  };

  private shouldPauseLoop(): boolean {
    return this.disposed || this.tabHidden || this.windowBlurred || this.adBusy;
  }

  private isModalPaused(): boolean {
    return (
      useGameStore.getState().shopOpen ||
      Boolean(this.pendingOffline) ||
      this.sim.state.cornerCutChoice.pending
    );
  }

  private syncGameplayState(): void {
    const active =
      this.booted && !this.shouldPauseLoop() && !this.isModalPaused();
    this.setGameplayActive(active);
  }

  private pauseForBackground(): void {
    this.stopLoop();
    audio.setPausedBySystem(true);
    this.saveManager.triggerAutoSave('visibilitychange');
    this.syncGameplayState();
  }

  private tryResumeFromBackground(): void {
    if (this.shouldPauseLoop()) return;
    audio.setPausedBySystem(false);
    this.startLoop();
    this.syncGameplayState();
  }

  private setGameplayActive(active: boolean): void {
    if (this.gameplayActive === active) return;
    this.gameplayActive = active;
    if (active) {
      platform.gameplayStart();
    } else {
      platform.gameplayStop();
    }
  }

  private startLoop(): void {
    if (this.running || this.shouldPauseLoop()) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.onFrame);
  }

  private stopLoop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly onFrame = (now: number): void => {
    if (!this.running || this.disposed) return;
    this.rafId = requestAnimationFrame(this.onFrame);

    const rawDt = Math.min(0.1, Math.max(0, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    const simDt = rawDt * this.timeScale;

    this.updateCrunch(rawDt, now);
    this.updateEvents(rawDt, simDt);

    this.sim.tick(simDt);

    const events = this.sim.flushEvents();
    if (events.length > 0) {
      this.handleSimEvents(events);
      this.saveManager.handleGameEvents(events);
    }

    this.sceneSyncAcc += rawDt;
    if (this.sceneSyncAcc >= SCENE_SYNC_INTERVAL_SEC) {
      this.sceneSyncAcc = 0;
      this.scene.syncWithSimulation();
    }

    this.scene.step(rawDt);

    this.snapshotAcc += rawDt;
    if (this.snapshotAcc >= SNAPSHOT_INTERVAL_SEC) {
      this.snapshotAcc = 0;
      this.pushSnapshot(now);
    }
  };

  // ==========================================================================
  // CRUNCH COMBO & EVENTS
  // ==========================================================================

  private updateCrunch(dt: number, now: number): void {
    if (this.crunchActive) {
      this.crunchTimeLeft = Math.max(0, this.crunchTimeLeft - dt);
      if (this.crunchTimeLeft > 0) {
        if (this.sim.state.speedBoostMult < this.crunchMult) {
          this.sim.state.speedBoostMult = this.crunchMult;
        }
        if (this.sim.state.speedBoostTimer < this.crunchTimeLeft) {
          this.sim.state.speedBoostTimer = this.crunchTimeLeft;
        }
      } else {
        this.crunchActive = false;
        this.crunchCharge = 0;
        this.crunchMult = 1;
      }
      return;
    }

    if (this.crunchCharge > 0 && now - this.lastLaptopClickMs > CRUNCH_GRACE_MS) {
      this.crunchCharge = Math.max(0, this.crunchCharge - CRUNCH_DECAY_PER_SEC * dt);
    }
  }

  private addCrunchCharge(isCrit: boolean): void {
    this.lastLaptopClickMs = performance.now();
    if (this.crunchActive) {
      // Crit during crunch upgrades multiplier to x3!
      if (isCrit && this.crunchMult < 3) {
        this.crunchMult = 3;
        this.sim.state.speedBoostMult = 3;
        this.spawnFloatingAt('laptop', t(this.lang, 'float.crunch', { mult: 3 }), '#facc15', 'crit');
      }
      return;
    }

    const gain = isCrit ? CRUNCH_CRIT_GAIN : CRUNCH_CLICK_GAIN;
    this.crunchCharge = Math.min(100, this.crunchCharge + gain);

    if (this.crunchCharge >= 100) {
      this.crunchActive = true;
      this.crunchTimeLeft = CRUNCH_DURATION_SEC;
      this.crunchMult = isCrit ? 3 : 2;
      this.sim.state.speedBoostMult = Math.max(this.sim.state.speedBoostMult, this.crunchMult);
      this.sim.state.speedBoostTimer = Math.max(this.sim.state.speedBoostTimer, CRUNCH_DURATION_SEC);

      audio.playCrit();
      this.scene.shakeCamera(0.18, 0.2);
      this.spawnFloatingAt(
        'laptop',
        t(this.lang, 'float.crunch', { mult: this.crunchMult }),
        '#facc15',
        'crit',
      );
    }
  }

  private updateEvents(rawDt: number, simDt: number): void {
    const active = this.sim.state.activeEvent;
    if (active && !active.resolved) {
      const cfg = EVENTS_BY_ID[active.type];
      active.timeLeft = Math.max(0, active.timeLeft - rawDt);

      if (cfg.kind === 'crisis' && cfg.activeSpeedMult < 1) {
        this.sim.state.eventPenaltyTimer = Math.max(this.sim.state.eventPenaltyTimer, 0.3);
        this.sim.state.eventPenaltyMult = Math.min(this.sim.state.eventPenaltyMult, cfg.activeSpeedMult);
      }

      if (active.timeLeft <= 0) {
        this.finishActiveEvent(false);
      }
      return;
    }

    // Don't spawn new random events while player has another modal pending or before first tap
    if (this.pendingOffline || this.sim.state.cornerCutChoice.pending) {
      return;
    }
    if (this.sim.state.stats.totalClicks < 1 && this.sim.state.workers.length === 0) {
      return;
    }

    this.sim.state.nextEventTimer -= simDt;
    if (this.sim.state.nextEventTimer <= 0) {
      const isFirstEvent =
        this.sim.state.stats.totalEventsResolved === 0 &&
        this.sim.state.stats.totalEventsFailed === 0;
      const nextId = isFirstEvent ? 'investor_drone' : this.pickRandomEventId();
      this.startEvent(nextId);
    }
  }

  private pickRandomEventId(): GameEventId {
    let totalWeight = 0;
    for (const ev of EVENTS) totalWeight += ev.weight;
    let roll = Math.random() * totalWeight;
    for (const ev of EVENTS) {
      roll -= ev.weight;
      if (roll <= 0) return ev.id;
    }
    return EVENTS[0].id;
  }

  private startEvent(type: GameEventId): void {
    const cfg = EVENTS_BY_ID[type];
    this.sim.state.activeEvent = {
      type,
      timeLeft: cfg.windowSec,
      resolved: false,
      data: {
        clicksDone: 0,
        clicksRequired: cfg.clicksRequired,
      },
    };
    this.sim.state.nextEventTimer = randomBetween(NEXT_EVENT_MIN_SEC, NEXT_EVENT_MAX_SEC);
    useGameStore.getState().setUiState({ eventModalDismissedId: null });

    if (cfg.kind === 'crisis') {
      audio.playAlarm();
      this.scene.shakeCamera(0.22, 0.24);
    } else {
      audio.playCrit();
    }

    this.scene.syncWithSimulation();
    this.pushSnapshot(performance.now());
  }

  private finishActiveEvent(success: boolean, byRewarded = false): void {
    const active = this.sim.state.activeEvent;
    if (!active) return;
    const cfg = EVENTS_BY_ID[active.type];

    this.sim.state.activeEvent = null;
    this.sim.state.nextEventTimer = randomBetween(NEXT_EVENT_MIN_SEC, NEXT_EVENT_MAX_SEC);

    if (success) {
      this.sim.state.stats.totalEventsResolved += 1;
      if (active.type === 'investor_drone') {
        const baseIncome = Math.max(15, this.sim.state.mrr * this.sim.state.permanentMult);
        const mult = byRewarded ? 2 : 1;
        const cashGrant = Math.round(baseIncome * cfg.rewardGrantSecOfIncome * mult);
        this.creditCash(cashGrant);
        this.sim.state.incomeBoostMult = Math.max(this.sim.state.incomeBoostMult, cfg.rewardIncomeBoostMult);
        this.sim.state.incomeBoostTimer = Math.max(this.sim.state.incomeBoostTimer, cfg.rewardIncomeBoostSec);

        audio.playRelease();
        this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 32);
        this.spawnFloatingAt(
          'room',
          t(this.lang, 'float.investor_win', { cash: formatMoney(cashGrant) }),
          '#22c55e',
          'bonus',
        );
      } else {
        this.sim.state.eventPenaltyTimer = 0;
        this.sim.state.eventPenaltyMult = 1;
        audio.playRelease();
        this.scene.emitConfetti(this.scene.getEntityWorldPos('server') ?? undefined, 24);
        this.spawnFloatingAt('server', t(this.lang, 'float.event_win'), '#22c55e', 'release');
      }
    } else {
      this.sim.state.stats.totalEventsFailed += 1;
      if (cfg.kind === 'crisis' && cfg.failPenaltySec > 0) {
        this.sim.state.eventPenaltyTimer = cfg.failPenaltySec;
        this.sim.state.eventPenaltyMult = cfg.failSpeedMult;
        audio.playBurnout();
        this.spawnFloatingAt('server', t(this.lang, 'float.event_fail'), '#ef4444', 'debt');
      }
    }

    this.scene.syncWithSimulation();
    this.pushSnapshot(performance.now());
  }

  // ==========================================================================
  // INTERACTIONS & SIMULATION EVENTS
  // ==========================================================================

  private handleSceneInteract(info: SceneInteraction): void {
    if (this.adBusy) return;

    if (info.interactType === 'laptop') {
      this.handleLaptopClick();
    } else if (info.interactType === 'worker') {
      this.scoldWorker(info.entityId);
    } else if (info.interactType === 'bug') {
      this.squashBug(info.entityId);
    } else if (info.interactType === 'server') {
      const ev = this.sim.state.activeEvent;
      if (ev && !ev.resolved && (ev.type === 'prod_down' || ev.type === 'rate_limit_429')) {
        this.handleEventAction('tap');
      } else {
        audio.playKeyClick();
      }
    } else if (info.interactType === 'drone') {
      const ev = this.sim.state.activeEvent;
      if (ev && !ev.resolved && ev.type === 'investor_drone') {
        this.handleEventAction('tap');
      }
    }
  }

  private handleLaptopClick(): void {
    const res = this.sim.clickLaptop();
    const events = this.sim.flushEvents();
    this.handleSimEvents(events);
    this.saveManager.handleGameEvents(events);

    this.addCrunchCharge(res.isCrit);
    this.advanceQuest('clicks', 1);
    this.pushSnapshot(performance.now());
  }

  private handleSimEvents(events: readonly GameEvent[]): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev) continue;

      switch (ev.type) {
        case 'click': {
          audio.playKeyClick();
          const amount = Math.max(1, Math.round(ev.progressAdded));
          this.spawnFloatingAt('laptop', `+${amount}`, '#7dd3fc', 'normal');
          break;
        }
        case 'crit': {
          audio.playCrit();
          this.scene.shakeCamera(0.16, 0.18);
          this.spawnFloatingAt(
            'laptop',
            t(this.lang, 'float.crit', { mult: ev.multiplier }),
            '#facc15',
            'crit',
          );
          break;
        }
        case 'hallucination': {
          audio.playBurnout();
          this.spawnBugInRoom();
          this.spawnFloatingAt('laptop', t(this.lang, 'float.glitch'), '#fb923c', 'debt');
          break;
        }
        case 'saas_release': {
          this.projectInitialMrr.set(ev.project.id, Math.max(0.1, ev.project.mrr));
          audio.playRelease();
          const isFirstRelease = this.sim.state.stats.totalProjectsReleased === 1;
          this.scene.emitConfetti(
            this.scene.getEntityWorldPos('laptop') ?? undefined,
            isFirstRelease ? 42 : 22,
          );
          this.spawnFloatingAt(
            'laptop',
            t(this.lang, 'float.release', { cash: formatMoney(ev.payout) }),
            '#4ade80',
            'release',
          );
          this.advanceQuest('release', 1);

          // Trigger a fun release fork every 3rd release when no other modal blocks
          if (
            this.sim.state.releasedProjectsInRun > 0 &&
            this.sim.state.releasedProjectsInRun % 3 === 0 &&
            !this.sim.state.cornerCutChoice.pending &&
            !this.sim.state.activeEvent &&
            !this.pendingOffline
          ) {
            this.sim.state.cornerCutChoice = {
              pending: true,
              projectId: ev.project.id,
              projectNameKey: ev.project.nameKey,
              basePayout: ev.payout,
              bugBonusPayout: Math.max(25, Math.round(ev.payout * 1.4)),
              techDebt: 3,
              mrrBonus: Math.max(1, Math.round(ev.project.mrr * 0.65 * 10) / 10),
              bugsToSpawn: 2,
            };
            this.syncGameplayState();
          }
          break;
        }
        case 'worker_yell': {
          audio.playScold();
          const phrase = this.nextBossYell();
          this.spawnFloatingAt('worker', phrase, '#facc15', 'yell', ev.workerId);
          break;
        }
        case 'worker_burnout': {
          audio.playBurnout();
          this.spawnFloatingAt(
            'worker',
            t(this.lang, 'float.burnout'),
            '#ef4444',
            'debt',
            ev.workerId,
          );
          break;
        }
        case 'worker_fire': {
          audio.playBurnout();
          this.spawnFloatingAt('room', t(this.lang, 'float.fired'), '#ef4444', 'debt');
          break;
        }
        default:
          break;
      }
    }
  }

  private spawnBugInRoom(): void {
    if (this.sim.state.bugs.length >= MAX_BUGS) return;
    const office = OFFICES_BY_ID[this.sim.state.currentOfficeId] ?? OFFICES[0];
    const halfW = Math.max(2.2, (office.gridCols * 2.4) / 2);
    const halfD = Math.max(2.0, (office.gridRows * 2.6) / 2);
    const bug: BugInstance = {
      id: `bug_${Date.now()}_${this.bugSeq++}`,
      x: randomBetween(-halfW + 0.6, halfW - 0.6),
      z: randomBetween(-halfD + 0.8, halfD - 0.6),
      createdAt: Date.now(),
    };
    this.sim.state.bugs.push(bug);
    this.sim.state.stats.totalBugsSpawned += 1;
    this.scene.syncWithSimulation();
  }

  private squashBug(bugId: string): void {
    const idx = this.sim.state.bugs.findIndex((b) => b.id === bugId);
    if (idx === -1) return;

    const bug = this.sim.state.bugs[idx];
    if (!bug) return;

    const handledBySim = this.sim.squashBug(bugId);
    const reward = Math.max(
      15,
      Math.round((this.sim.state.codePerClick * 8 + this.sim.state.mrr * 4) * this.sim.state.permanentMult),
    );
    if (!handledBySim) {
      this.sim.state.bugs.splice(idx, 1);
      this.sim.state.techDebt = Math.max(0, this.sim.state.techDebt - 1);
      this.sim.state.stats.totalBugsSquashed += 1;
      this.creditCash(reward);
    }

    audio.playBugSquash();
    this.scene.shakeCamera(0.12, 0.12);
    this.spawnFloatingAtWorld(
      { x: bug.x, y: 0.4, z: bug.z },
      t(this.lang, 'float.bug_fixed', { cash: formatMoney(reward) }),
      '#4ade80',
      'boost',
    );
    this.advanceQuest('squash_bugs', 1);
    this.scene.syncWithSimulation();
    this.pushSnapshot(performance.now());
  }

  // ==========================================================================
  // BRIDGE ACTIONS (UI -> CONTROLLER)
  // ==========================================================================

  public toggleMute(): void {
    const next = audio.toggleMute();
    useGameStore.getState().setUiState({ muted: next });
  }

  public setLang(lang: Lang): void {
    this.lang = lang;
    saveLang(lang);
    useGameStore.getState().setUiState({ lang });
    this.pushSnapshot(performance.now());
  }

  public buyOrSelectModel(modelId: string): void {
    const model = MODELS_BY_ID[modelId];
    if (!model) return;

    if (this.sim.state.ownedModelIds.includes(modelId)) {
      if (this.sim.state.currentModelId !== modelId) {
        this.sim.state.currentModelId = modelId;
        this.sim.state.codePerClick = model.codePerClick;
        audio.playKeyClick();
        this.scene.syncWithSimulation();
        this.saveManager.triggerAutoSave('purchase');
        this.pushSnapshot(performance.now());
      }
      return;
    }

    if (this.sim.buyModel(modelId)) {
      audio.playBuy();
      this.scene.emitConfetti(this.scene.getEntityWorldPos('laptop') ?? undefined, 22);
      this.advanceQuest('buy_upgrade', 1);
      this.scene.syncWithSimulation();
      this.pushSnapshot(performance.now());
    }
  }

  public buyDesk(): void {
    if (this.sim.buyDesk()) {
      audio.playBuy();
      this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 16);
      this.advanceQuest('buy_upgrade', 1);
      this.scene.syncWithSimulation();
      this.pushSnapshot(performance.now());
    }
  }

  public hireWorker(roleId: WorkerRoleId): void {
    if (this.sim.hireWorker(roleId)) {
      audio.playBuy();
      const newest = this.sim.state.workers[this.sim.state.workers.length - 1];
      this.scene.syncWithSimulation();
      const pos = newest ? this.scene.getEntityWorldPos('worker', newest.id) : null;
      this.scene.emitConfetti(pos ?? undefined, 22);
      this.advanceQuest('buy_upgrade', 1);
      this.pushSnapshot(performance.now());
    }
  }

  public scoldWorker(workerId: string): void {
    const before = this.sim.state.workers.find((w) => w.id === workerId);
    if (!before) return;

    const prevState = before.state;
    const worldPos = this.scene.getEntityWorldPos('worker', workerId) ?? { x: 0, y: 1.8, z: 0 };

    if (!this.sim.scoldWorker(workerId)) {
      // Worker is on a short burnout break; give gentle feedback without deleting them
      if (prevState === 'burnout') {
        this.spawnFloatingAtWorld(
          worldPos,
          t(this.lang, 'float.burnout'),
          '#ef4444',
          'debt',
        );
      }
      return;
    }

    const after = this.sim.state.workers.find((w) => w.id === workerId);
    audio.playScold();
    this.scene.shakeCamera(0.14, 0.16);
    this.spawnFloatingAtWorld(worldPos, this.nextBossYell(), '#facc15', 'yell');

    if (after && after.state === 'burnout' && prevState !== 'burnout') {
      audio.playBurnout();
      this.spawnFloatingAtWorld(
        { x: worldPos.x, y: worldPos.y + 0.35, z: worldPos.z },
        t(this.lang, 'float.burnout'),
        '#ef4444',
        'debt',
      );
    } else if (after && prevState === 'slacking' && after.state === 'boosted') {
      this.spawnFloatingAtWorld(
        { x: worldPos.x, y: worldPos.y + 0.38, z: worldPos.z },
        t(this.lang, 'float.boost'),
        '#4ade80',
        'boost',
      );
      this.advanceQuest('scold_afk', 1);
    }

    this.scene.syncWithSimulation();
    this.pushSnapshot(performance.now());
  }

  public fireWorker(workerId: string): void {
    const pos = this.scene.getEntityWorldPos('worker', workerId);
    if (this.sim.fireWorker(workerId)) {
      audio.playBurnout();
      if (pos) {
        this.spawnFloatingAtWorld(pos, t(this.lang, 'float.fired'), '#ef4444', 'debt');
      }
      this.scene.syncWithSimulation();
      this.saveManager.triggerAutoSave('purchase');
      this.pushSnapshot(performance.now());
    }
  }

  public scoldAll(useRewardedSkip = false): void {
    if (this.sim.state.workers.length === 0) return;

    const cd = this.sim.getScoldAllCooldown();
    if (cd > 0) {
      if (!useRewardedSkip) return;
      void this.runRewardedAd(() => {
        this.executeScoldAll(true);
      });
      return;
    }

    this.executeScoldAll(false);
  }

  private executeScoldAll(ignoreCooldown: boolean): void {
    const prevStates = new Map<string, string>();
    const prevPos = new Map<string, WorldPoint>();
    for (const w of this.sim.state.workers) {
      prevStates.set(w.id, w.state);
      const p = this.scene.getEntityWorldPos('worker', w.id);
      if (p) prevPos.set(w.id, p);
    }

    if (!this.sim.scoldAll(ignoreCooldown)) return;

    audio.playScold();
    this.scene.shakeCamera(0.2, 0.2);

    let wokeCount = 0;
    let burnoutTriggered = false;
    for (const [id, prev] of prevStates.entries()) {
      const after = this.sim.state.workers.find((w) => w.id === id);
      const pos = prevPos.get(id) ?? { x: 0, y: 1.8, z: 0 };
      if (!after) continue;
      if (after.state === 'burnout' && prev !== 'burnout') {
        burnoutTriggered = true;
        this.spawnFloatingAtWorld(pos, t(this.lang, 'float.burnout'), '#ef4444', 'debt');
      } else if (prev === 'slacking' && after.state === 'boosted') {
        wokeCount += 1;
        this.spawnFloatingAtWorld(pos, t(this.lang, 'float.boost'), '#4ade80', 'boost');
      }
    }

    this.spawnFloatingAt('room', this.nextBossYell(), '#facc15', 'yell');
    if (burnoutTriggered) audio.playBurnout();
    if (wokeCount > 0) this.advanceQuest('scold_afk', wokeCount);

    this.scene.syncWithSimulation();
    this.pushSnapshot(performance.now());
  }

  public buyOfficeUpgrade(upgradeId: string): void {
    if (this.sim.buyOfficeUpgrade(upgradeId)) {
      audio.playBuy();
      this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 22);
      this.advanceQuest('buy_upgrade', 1);
      this.scene.syncWithSimulation();
      this.pushSnapshot(performance.now());
    }
  }

  public moveToOffice(officeId: number): void {
    if (this.sim.state.currentOfficeId === officeId) return;
    const wasUnlocked = this.sim.state.unlockedOfficeIds.includes(officeId);
    if (this.sim.moveToOffice(officeId)) {
      audio.playRelease();
      this.scene.syncWithSimulation();
      this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 38);
      if (!wasUnlocked) {
        this.advanceQuest('buy_upgrade', 1);
        this.submitLeaderboardScore(true);
        void platform.showInterstitial();
      }
      this.saveManager.triggerAutoSave('purchase');
      this.pushSnapshot(performance.now());
    }
  }

  public refactorTechDebt(): void {
    const cost = this.getRefactorCost();
    if (this.sim.state.techDebt <= 0 && this.sim.state.bugs.length === 0) return;
    if (this.sim.state.cash < cost) return;

    this.sim.state.cash -= cost;
    this.sim.state.techDebt = 0;
    this.sim.state.bugs = [];

    audio.playRelease();
    this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 20);
    this.spawnFloatingAt('room', t(this.lang, 'float.refactor'), '#38bdf8', 'boost');
    this.scene.syncWithSimulation();
    this.saveManager.triggerAutoSave('purchase');
    this.pushSnapshot(performance.now());
  }

  public performIpo(): void {
    const shares = this.getIpoSharesPreview();
    if (shares <= 0) return;

    const totalShares = this.sim.state.ipoShares + shares;
    const nextMult = Number((1 + totalShares * IPO_MULT_PER_SHARE).toFixed(2));
    const preservedStats = {
      ...this.sim.state.stats,
      totalIpos: this.sim.state.stats.totalIpos + 1,
    };
    const preservedAchievements = [...this.sim.state.unlockedAchievementIds];

    this.sim.reset();
    this.sim.state.ipoShares = totalShares;
    this.sim.state.permanentMult = nextMult;
    this.sim.state.stats = preservedStats;
    this.sim.state.unlockedAchievementIds = preservedAchievements;
    this.ensureValidProjectTemplate();
    this.sim.state.nextEventTimer = randomBetween(FIRST_EVENT_MIN_SEC, FIRST_EVENT_MAX_SEC);

    this.projectInitialMrr.clear();
    this.crunchCharge = 0;
    this.crunchActive = false;
    this.crunchTimeLeft = 0;
    this.crunchMult = 1;

    audio.playCrit();
    this.scene.syncWithSimulation();
    this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 45);
    this.spawnFloatingAt('room', t(this.lang, 'float.ipo'), '#facc15', 'crit');
    this.saveManager.triggerAutoSave('ipo');
    this.submitLeaderboardScore(true);

    useGameStore.getState().closeShop();
    this.syncGameplayState();
    this.pushSnapshot(performance.now());
    void platform.showInterstitial();
  }

  public claimOffline(doubleWithAd: boolean): void {
    const data = this.pendingOffline;
    if (!data) return;

    if (doubleWithAd) {
      void this.runRewardedAd(() => {
        this.applyOfflineGrant(data.earned * 2);
      });
      return;
    }

    this.applyOfflineGrant(data.earned);
  }

  private applyOfflineGrant(amount: number): void {
    this.pendingOffline = null;
    useGameStore.getState().setUiState({ offlineModal: null });
    this.creditCash(amount);
    audio.playRelease();
    this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 28);
    this.spawnFloatingAt(
      'room',
      t(this.lang, 'float.bonus', { cash: formatMoney(amount) }),
      '#4ade80',
      'bonus',
    );
    this.saveManager.triggerAutoSave('manual');
    this.syncGameplayState();
    this.pushSnapshot(performance.now());
  }

  public chooseCornerCut(cutCorners: boolean): void {
    const choice = this.sim.state.cornerCutChoice;
    if (!choice.pending) return;

    this.sim.state.cornerCutChoice = {
      pending: false,
      projectNameKey: '',
      basePayout: 0,
      bugBonusPayout: 0,
      techDebt: 0,
      mrrBonus: 0,
    };

    if (cutCorners) {
      this.creditCash(choice.bugBonusPayout);
      this.sim.state.techDebt += choice.techDebt;
      this.sim.state.stats.totalCornerCuts += 1;
      const bugsCount = choice.bugsToSpawn ?? 2;
      for (let i = 0; i < bugsCount; i++) this.spawnBugInRoom();

      audio.playBuy();
      this.spawnFloatingAt(
        'laptop',
        `+$${formatMoney(choice.bugBonusPayout)}`,
        '#fb923c',
        'release',
      );
    } else {
      const target = choice.projectId
        ? this.sim.state.activeProjects.find((p) => p.id === choice.projectId)
        : this.sim.state.activeProjects[this.sim.state.activeProjects.length - 1];
      if (target) {
        target.mrr += choice.mrrBonus;
        this.projectInitialMrr.set(
          target.id,
          Math.max(this.projectInitialMrr.get(target.id) ?? 0, target.mrr),
        );
      }
      this.sim.state.mrr += choice.mrrBonus;
      audio.playRelease();
      this.scene.emitConfetti(this.scene.getEntityWorldPos('laptop') ?? undefined, 20);
      this.spawnFloatingAt('laptop', `+$${formatMoney(choice.mrrBonus)}/${t(this.lang, 'unit.sec')}`, '#38bdf8', 'boost');
    }

    this.scene.syncWithSimulation();
    this.syncGameplayState();
    this.pushSnapshot(performance.now());
  }

  public handleEventAction(action: 'tap' | 'switch_local' | 'rewarded'): void {
    const active = this.sim.state.activeEvent;
    if (!active || active.resolved) return;

    if (action === 'rewarded') {
      void this.runRewardedAd(() => {
        this.finishActiveEvent(true, true);
      });
      return;
    }

    if (action === 'switch_local' && active.type === 'rate_limit_429') {
      const localId = this.sim.state.ownedModelIds.includes('local_3b') ? 'local_3b' : 'notepad_01';
      const localModel = MODELS_BY_ID[localId];
      if (localModel) {
        this.sim.state.currentModelId = localModel.id;
        this.sim.state.codePerClick = localModel.codePerClick;
      }
      this.finishActiveEvent(true, false);
      return;
    }

    // tap
    active.data.clicksDone += 1;
    audio.playKeyClick();
    this.scene.shakeCamera(0.14, 0.1);
    if (active.data.clicksDone >= active.data.clicksRequired) {
      this.finishActiveEvent(true, false);
    } else {
      this.pushSnapshot(performance.now());
    }
  }

  // ==========================================================================
  // DEV ACTIONS (import.meta.env.DEV ONLY)
  // ==========================================================================

  public devAddMoney(amount: number): void {
    if (!import.meta.env.DEV) return;
    this.creditCash(amount);
    audio.playBuy();
    this.pushSnapshot(performance.now());
  }

  public devSetTimeScale(scale: 1 | 10): void {
    if (!import.meta.env.DEV) return;
    this.timeScale = scale;
    useGameStore.getState().setUiState({ timeScale: scale });
  }

  public devTriggerEvent(type: GameEventId): void {
    if (!import.meta.env.DEV) return;
    this.startEvent(type);
  }

  public devSpawnBug(): void {
    if (!import.meta.env.DEV) return;
    this.spawnBugInRoom();
    this.pushSnapshot(performance.now());
  }

  public devWipeSave(): void {
    if (!import.meta.env.DEV) return;
    void this.saveManager.wipeSave().then(() => {
      if (this.disposed) return;
      try {
        window.localStorage.removeItem(QUEST_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      this.questState = { index: 0, cycle: 0, current: 0 };
      this.projectInitialMrr.clear();
      this.floatingTexts = [];
      this.pendingOffline = null;
      this.crunchCharge = 0;
      this.crunchActive = false;
      this.crunchTimeLeft = 0;
      this.crunchMult = 1;
      this.ensureValidProjectTemplate();
      this.sim.state.nextEventTimer = randomBetween(NEXT_EVENT_MIN_SEC, NEXT_EVENT_MAX_SEC);
      useGameStore.getState().setUiState({
        offlineModal: null,
        eventModalDismissedId: null,
        shopOpen: false,
      });
      this.scene.syncWithSimulation();
      this.pushSnapshot(performance.now());
    });
  }

  // ==========================================================================
  // REWARDED AD HELPER
  // ==========================================================================

  private async runRewardedAd(onReward: () => void): Promise<void> {
    if (this.adBusy || this.disposed) return;
    await platform.showRewarded(() => {
      if (!this.disposed) {
        onReward();
      }
    });
  }

  private submitLeaderboardScore(force = false): void {
    if (!this.booted || this.disposed) return;
    const score = Math.floor(this.sim.state.stats.lifetimeCashEarned);
    if (!Number.isFinite(score) || score <= 0 || score <= this.lastLeaderboardScore) {
      return;
    }
    const now = Date.now();
    if (!force && now - this.lastLeaderboardSubmitMs < 30_000) {
      return;
    }
    this.lastLeaderboardSubmitMs = now;
    this.lastLeaderboardScore = score;
    void platform.setLeaderboardScore('totalEarned', score);
  }

  // ==========================================================================
  // MINI-QUESTS
  // ==========================================================================

  private getCurrentQuestSnapshot(): QuestSnapshot {
    const def = QUEST_CYCLE[this.questState.index] ?? QUEST_CYCLE[0];
    const targetScale = def.kind === 'clicks' ? 1 + Math.min(3, this.questState.cycle) : 1;
    const target = def.baseTarget * targetScale;
    const econScale = Math.round(
      (this.sim.state.mrr * 18 + this.sim.state.codePerClick * 22) * this.sim.state.permanentMult,
    );
    const reward = Math.max(def.baseReward * (this.questState.cycle + 1), econScale);
    return {
      id: def.id,
      titleKey: def.titleKey,
      current: Math.min(this.questState.current, target),
      target,
      reward,
    };
  }

  private advanceQuest(kind: QuestKind, delta: number): void {
    const def = QUEST_CYCLE[this.questState.index];
    if (!def || def.kind !== kind) return;

    const snap = this.getCurrentQuestSnapshot();
    this.questState.current += delta;

    if (this.questState.current >= snap.target) {
      this.creditCash(snap.reward);
      audio.playRelease();
      this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 28);
      this.spawnFloatingAt(
        'room',
        t(this.lang, 'float.bonus', { cash: formatMoney(snap.reward) }),
        '#facc15',
        'bonus',
      );

      this.questState.index += 1;
      if (this.questState.index >= QUEST_CYCLE.length) {
        this.questState.index = 0;
        this.questState.cycle += 1;
      }
      this.questState.current = 0;
    }

    saveQuestState(this.questState);
  }

  // ==========================================================================
  // SNAPSHOT & HELPERS
  // ==========================================================================

  private isAchievementSatisfied(id: AchievementId): boolean {
    const st = this.sim.state;
    switch (id) {
      case 'first_1k':
        return st.stats.lifetimeCashEarned >= 1000;
      case 'releases_10':
        return st.stats.totalProjectsReleased >= 10;
      case 'yells_10':
        return st.stats.totalYells >= 10;
      case 'bugs_100':
        return st.stats.totalBugsSquashed >= 100;
      case 'top_model':
        return st.stats.highestModelTier >= 8 || st.ownedModelIds.includes('singularity_5_agi');
    }
  }

  private checkAchievements(): void {
    const unlocked = this.sim.state.unlockedAchievementIds;
    let addedAny = false;
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const ach = ACHIEVEMENTS[i];
      if (!ach || unlocked.includes(ach.id)) continue;
      if (this.isAchievementSatisfied(ach.id)) {
        unlocked.push(ach.id);
        addedAny = true;
        audio.playCrit();
        this.scene.emitConfetti(this.scene.getEntityWorldPos('room') ?? undefined, 30);
        this.spawnFloatingAt(
          'room',
          t(this.lang, 'ach.unlocked', { name: t(this.lang, ach.nameKey) }),
          ach.color,
          'bonus',
        );
      }
    }
    if (addedAny) {
      this.scene.syncWithSimulation();
      this.saveManager.triggerAutoSave('purchase');
    }
  }

  private pushSnapshot(now: number): void {
    this.snapshotAcc = 0;
    this.checkAchievements();
    this.submitLeaderboardScore(false);
    const st = this.sim.state;
    const office = OFFICES_BY_ID[st.currentOfficeId] ?? OFFICES[0];
    const unlockedDesks = this.sim.getUnlockedDeskCount(st.currentOfficeId);
    const nextDeskCost = this.sim.getNextDeskCost(st.currentOfficeId);
    const refactorCost = this.getRefactorCost();
    const ipoPreviewShares = this.getIpoSharesPreview();
    const nextIpoMult = Number(
      (1 + (st.ipoShares + ipoPreviewShares) * IPO_MULT_PER_SHARE).toFixed(2),
    );

    // Prune expired floating texts
    if (this.floatingTexts.length > 0) {
      this.floatingTexts = this.floatingTexts.filter((item) => now - item.createdAt < FLOATING_TTL_MS);
    }

    // Project workers to 2D screen positions for FloatingText markers
    let hasSlackingWorker = false;
    const workers: WorkerSnapshot[] = st.workers.map((w) => {
      if (w.state === 'slacking') hasSlackingWorker = true;
      const world = this.scene.getEntityWorldPos('worker', w.id);
      const projected = world ? this.scene.projectToScreen(world) : { x: -100, y: -100 };
      const onScreen =
        world !== null &&
        projected.x >= -40 &&
        projected.x <= window.innerWidth + 40 &&
        projected.y >= -40 &&
        projected.y <= window.innerHeight + 40;
      return {
        id: w.id,
        roleId: w.roleId,
        deskSlotId: w.deskSlotId,
        state: w.state,
        slackReason: w.slackReason,
        stress: w.stress,
        boostTimer: w.boostTimer,
        burnoutTimer: w.burnoutTimer,
        screenX: Math.round(projected.x),
        screenY: Math.round(projected.y),
        onScreen,
      };
    });

    // Build active projects snapshot with retention percentage
    const activeProjects: ProjectSnapshot[] = st.activeProjects.map((p) => {
      const init = this.projectInitialMrr.get(p.id) ?? Math.max(p.mrr, 1);
      if (!this.projectInitialMrr.has(p.id)) {
        this.projectInitialMrr.set(p.id, init);
      }
      const lifePct = Math.max(1, Math.min(100, Math.round((p.mrr / init) * 100)));
      return {
        id: p.id,
        nameKey: p.nameKey,
        mrr: p.mrr * st.permanentMult,
        lifePct,
        createdByRole: p.createdByRole,
      };
    });

    // Affordability flags for shop pulsing badge & tab dots
    const canAffordModel = MODELS.some(
      (m) => !st.ownedModelIds.includes(m.id) && st.cash >= m.price,
    );
    const hasFreeDesk = st.workers.length < unlockedDesks;
    const canAffordDesk = unlockedDesks < office.maxDesks && st.cash >= nextDeskCost;
    const canAffordWorker =
      hasFreeDesk && WORKERS.some((w) => st.cash >= this.sim.getWorkerHireCost(w.id));
    const canAffordTeam = canAffordDesk || canAffordWorker;

    const canAffordOfficeUpgrade = office.upgrades.some(
      (u) => !st.purchasedUpgradeIds.includes(u.id) && st.cash >= u.cost,
    );
    const canAffordNextOffice = OFFICES.some(
      (o) => !st.unlockedOfficeIds.includes(o.id) && st.cash >= o.cost,
    );
    const canAffordOffice = canAffordOfficeUpgrade || canAffordNextOffice;
    const canIpo = ipoPreviewShares > 0;
    const canAffordAnyUpgrade = canAffordModel || canAffordTeam || canAffordOffice || canIpo;

    const laptopWorld = this.scene.getEntityWorldPos('laptop');
    const laptopPt = laptopWorld ? this.scene.projectToScreen(laptopWorld) : { x: -100, y: -100 };
    const laptopOnScreen =
      laptopWorld !== null &&
      laptopPt.x >= -20 &&
      laptopPt.x <= window.innerWidth + 20 &&
      laptopPt.y >= -20 &&
      laptopPt.y <= window.innerHeight + 20;

    useGameStore.getState().applySnapshot({
      cash: st.cash,
      runCashEarned: st.runCashEarned,
      mrr: st.mrr * st.permanentMult * (st.incomeBoostTimer > 0 ? st.incomeBoostMult : 1),
      codePerSec: st.codePerSec,
      codePerClick: st.codePerClick,
      currentModelId: st.currentModelId,
      ownedModelIds: [...st.ownedModelIds],
      currentOfficeId: st.currentOfficeId,
      unlockedOfficeIds: [...st.unlockedOfficeIds],
      purchasedUpgradeIds: [...st.purchasedUpgradeIds],
      unlockedDesks,
      maxDesks: office.maxDesks,
      nextDeskCost,
      currentProjectTemplateId: st.currentProjectTemplateId,
      projectProgress: st.projectProgress,
      projectCodeRequired: st.projectCodeRequired,
      releasedProjectsInRun: st.releasedProjectsInRun,
      activeProjects,
      workers,
      hiredCountByRole: { ...st.hiredCountByRole },
      bugsCount: st.bugs.length,
      techDebt: Math.round(st.techDebt * 10) / 10,
      refactorCost,
      scoldAllCooldown: Math.ceil(this.sim.getScoldAllCooldown()),
      hasSlackingWorker,
      crunchCharge: Math.round(this.crunchCharge),
      crunchActive: this.crunchActive,
      crunchTimeLeft: Math.max(0, Math.ceil(this.crunchTimeLeft)),
      crunchMult: this.crunchMult,
      incomeBoostTimer: Math.ceil(st.incomeBoostTimer),
      incomeBoostMult: st.incomeBoostMult,
      speedBoostTimer: Math.ceil(st.speedBoostTimer),
      speedBoostMult: st.speedBoostMult,
      eventPenaltyTimer: Math.ceil(st.eventPenaltyTimer),
      eventPenaltyMult: st.eventPenaltyMult,
      activeEvent: st.activeEvent
        ? {
            ...st.activeEvent,
            data: { ...st.activeEvent.data },
          }
        : null,
      cornerCutChoice: { ...st.cornerCutChoice },
      ipoShares: st.ipoShares,
      ipoPreviewShares,
      ipoMinCash: this.getIpoMinCash(),
      permanentMult: st.permanentMult,
      nextIpoMult,
      quest: this.getCurrentQuestSnapshot(),
      canAffordAnyUpgrade,
      canAffordModel,
      canAffordTeam,
      canAffordOffice,
      canIpo,
      totalClicks: st.stats.totalClicks,
      totalYells: st.stats.totalYells,
      unlockedAchievementIds: [...st.unlockedAchievementIds],
      laptopScreenX: Math.round(laptopPt.x),
      laptopScreenY: Math.round(laptopPt.y),
      laptopOnScreen,
      floatingTexts: [...this.floatingTexts],
    });
  }

  private getRefactorCost(): number {
    const debt = this.sim.state.techDebt + this.sim.state.bugs.length;
    if (debt <= 0) return 0;
    const model = MODELS_BY_ID[this.sim.state.currentModelId] ?? MODELS[0];
    return Math.max(40, Math.round(debt * 25 * (1 + model.tier * 0.75)));
  }

  private getIpoMinCash(): number {
    const salesCount = Math.max(0, Math.floor(this.sim.state.stats.totalIpos));
    let threshold = IPO_BASE_MIN_CASH;
    for (let i = 0; i < salesCount; i++) {
      const mult = threshold > IPO_GROWTH_SWITCH_THRESHOLD ? 1.5 : 2;
      const next = Math.round(threshold * mult);
      if (!Number.isFinite(next) || next >= Number.MAX_SAFE_INTEGER) {
        return Number.MAX_SAFE_INTEGER;
      }
      threshold = next;
    }
    return threshold;
  }

  private getIpoSharesPreview(): number {
    const fromSim = this.sim.getIpoSharesPreview();
    if (fromSim > 0) return fromSim;
    const minCash = this.getIpoMinCash();
    if (this.sim.state.runCashEarned < minCash) return 0;
    return Math.max(1, Math.floor(Math.sqrt(this.sim.state.runCashEarned / IPO_SHARE_DIVISOR)));
  }

  private creditCash(amount: number): void {
    if (amount <= 0 || !Number.isFinite(amount)) return;
    this.sim.state.cash += amount;
    this.sim.state.runCashEarned += amount;
    this.sim.state.stats.lifetimeCashEarned += amount;
  }

  private ensureValidProjectTemplate(): void {
    const exists = PROJECTS.some((p) => p.id === this.sim.state.currentProjectTemplateId);
    if (!exists) {
      this.rotateProjectTemplate();
    }
  }

  private rotateProjectTemplate(): void {
    const model = MODELS_BY_ID[this.sim.state.currentModelId] ?? MODELS[0];
    const eligible = PROJECTS.filter((p) => p.minModelTier <= model.tier);
    const pool = eligible.length > 0 ? eligible : PROJECTS;
    const filtered = pool.filter((p) => p.id !== this.sim.state.currentProjectTemplateId);
    const pickFrom = filtered.length > 0 ? filtered : pool;
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)] ?? PROJECTS[0];
    this.sim.state.currentProjectTemplateId = chosen.id;
  }

  private syncProjectInitialMrr(): void {
    for (const p of this.sim.state.activeProjects) {
      if (!this.projectInitialMrr.has(p.id)) {
        this.projectInitialMrr.set(p.id, Math.max(p.mrr, 1));
      }
    }
  }

  private nextBossYell(): string {
    const key = BOSS_YELL_KEYS[this.yellSeq % BOSS_YELL_KEYS.length] ?? BOSS_YELL_KEYS[0];
    this.yellSeq += 1;
    return t(this.lang, key);
  }

  private spawnFloatingAt(
    kind: 'laptop' | 'worker' | 'server' | 'drone' | 'room',
    text: string,
    color: string,
    variant: FloatingVariant,
    entityId?: string,
  ): void {
    const world = this.scene.getEntityWorldPos(kind, entityId);
    if (world) {
      this.spawnFloatingAtWorld(world, text, color, variant);
    } else {
      this.pushFloatingText(text, window.innerWidth * 0.5, window.innerHeight * 0.42, color, variant);
    }
  }

  private spawnFloatingAtWorld(
    world: WorldPoint,
    text: string,
    color: string,
    variant: FloatingVariant,
  ): void {
    const pt = this.scene.projectToScreen(world);
    const jitterX = (Math.random() - 0.5) * 34;
    const jitterY = (Math.random() - 0.5) * 16;
    this.pushFloatingText(text, pt.x + jitterX, pt.y + jitterY, color, variant);
  }

  private pushFloatingText(
    text: string,
    x: number,
    y: number,
    color: string,
    variant: FloatingVariant,
  ): void {
    const clampedX = Math.max(48, Math.min(window.innerWidth - 48, Math.round(x)));
    const clampedY = Math.max(96, Math.min(window.innerHeight - 130, Math.round(y)));
    const item: FloatingTextItem = {
      id: this.floatingSeq++,
      text,
      x: clampedX,
      y: clampedY,
      color,
      variant,
      createdAt: performance.now(),
    };
    this.floatingTexts.push(item);
    if (this.floatingTexts.length > FLOATING_MAX) {
      this.floatingTexts.splice(0, this.floatingTexts.length - FLOATING_MAX);
    }
  }
}
