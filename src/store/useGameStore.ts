import { create } from 'zustand';
import type { GameEventId } from '../game/config/events';
import type { WorkerRoleId } from '../game/config/workers';
import type {
  ActiveEvent,
  CornerCutChoice,
  SlackReason,
  WorkerState,
} from '../game/engine/simulationTypes';
import type { Lang } from '../game/platform/yandexSdk';

export type ShopTabId = 'models' | 'team' | 'projects' | 'office' | 'ipo';

export type FloatingVariant = 'normal' | 'crit' | 'yell' | 'release' | 'boost' | 'bonus' | 'debt';

export interface FloatingTextItem {
  readonly id: number;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly variant: FloatingVariant;
  readonly createdAt: number;
}

export interface WorkerSnapshot {
  readonly id: string;
  readonly roleId: WorkerRoleId;
  readonly deskSlotId: number;
  readonly state: WorkerState;
  readonly slackReason: SlackReason | null;
  readonly stress: number;
  readonly boostTimer: number;
  readonly burnoutTimer: number;
  readonly screenX: number;
  readonly screenY: number;
  readonly onScreen: boolean;
}

export interface ProjectSnapshot {
  readonly id: string;
  readonly nameKey: string;
  readonly mrr: number;
  readonly lifePct: number;
  readonly createdByRole: WorkerRoleId | 'player';
}

export interface QuestSnapshot {
  readonly id: string;
  readonly titleKey: string;
  readonly current: number;
  readonly target: number;
  readonly reward: number;
}

export interface OfflineModalData {
  readonly elapsedSec: number;
  readonly earned: number;
}

export interface GameControllerBridge {
  toggleMute(): void;
  setLang(lang: Lang): void;
  buyOrSelectModel(modelId: string): void;
  buyDesk(): void;
  hireWorker(roleId: WorkerRoleId): void;
  scoldWorker(workerId: string): void;
  fireWorker(workerId: string): void;
  scoldAll(useRewardedSkip?: boolean): void;
  buyOfficeUpgrade(upgradeId: string): void;
  moveToOffice(officeId: number): void;
  refactorTechDebt(): void;
  performIpo(): void;
  claimOffline(doubleWithAd: boolean): void;
  chooseCornerCut(cutCorners: boolean): void;
  handleEventAction(action: 'tap' | 'switch_local' | 'rewarded'): void;
  devAddMoney(amount: number): void;
  devSetTimeScale(scale: 1 | 10): void;
  devTriggerEvent(type: GameEventId): void;
  devSpawnBug(): void;
  devWipeSave(): void;
}

export interface GameSnapshotPatch {
  cash: number;
  runCashEarned: number;
  mrr: number;
  codePerSec: number;
  codePerClick: number;
  currentModelId: string;
  ownedModelIds: readonly string[];
  currentOfficeId: number;
  unlockedOfficeIds: readonly number[];
  purchasedUpgradeIds: readonly string[];
  unlockedDesks: number;
  maxDesks: number;
  nextDeskCost: number;
  currentProjectTemplateId: string;
  projectProgress: number;
  projectCodeRequired: number;
  releasedProjectsInRun: number;
  activeProjects: readonly ProjectSnapshot[];
  workers: readonly WorkerSnapshot[];
  hiredCountByRole: Readonly<Partial<Record<WorkerRoleId, number>>>;
  bugsCount: number;
  techDebt: number;
  refactorCost: number;
  scoldAllCooldown: number;
  hasSlackingWorker: boolean;
  crunchCharge: number;
  crunchActive: boolean;
  crunchTimeLeft: number;
  crunchMult: number;
  incomeBoostTimer: number;
  incomeBoostMult: number;
  speedBoostTimer: number;
  speedBoostMult: number;
  eventPenaltyTimer: number;
  eventPenaltyMult: number;
  activeEvent: ActiveEvent | null;
  cornerCutChoice: CornerCutChoice;
  ipoShares: number;
  ipoPreviewShares: number;
  ipoMinCash: number;
  permanentMult: number;
  nextIpoMult: number;
  quest: QuestSnapshot | null;
  canAffordAnyUpgrade: boolean;
  canAffordModel: boolean;
  canAffordTeam: boolean;
  canAffordOffice: boolean;
  canIpo: boolean;
  totalClicks: number;
  totalYells: number;
  unlockedAchievementIds: readonly string[];
  laptopScreenX: number;
  laptopScreenY: number;
  laptopOnScreen: boolean;
  floatingTexts: readonly FloatingTextItem[];
}

export interface GameStoreState extends GameSnapshotPatch {
  // UI & platform flags
  lang: Lang;
  muted: boolean;
  shopOpen: boolean;
  shopTab: ShopTabId;
  eventModalDismissedId: string | null;
  offlineModal: OfflineModalData | null;
  devOpen: boolean;
  timeScale: 1 | 10;
  adBusy: boolean;

  // Store-level UI mutators
  applySnapshot: (patch: Partial<GameSnapshotPatch>) => void;
  setUiState: (patch: Partial<Pick<
    GameStoreState,
    | 'lang'
    | 'muted'
    | 'shopOpen'
    | 'shopTab'
    | 'eventModalDismissedId'
    | 'offlineModal'
    | 'devOpen'
    | 'timeScale'
    | 'adBusy'
  >>) => void;
  openShop: (tab?: ShopTabId) => void;
  closeShop: () => void;
  setShopTab: (tab: ShopTabId) => void;
  openEventModal: () => void;
  dismissEventModal: () => void;
  toggleDevPanel: () => void;

  // Proxy actions into GameController
  toggleMute: () => void;
  toggleLang: () => void;
  buyOrSelectModel: (modelId: string) => void;
  buyDesk: () => void;
  hireWorker: (roleId: WorkerRoleId) => void;
  scoldWorker: (workerId: string) => void;
  fireWorker: (workerId: string) => void;
  scoldAll: (useRewardedSkip?: boolean) => void;
  buyOfficeUpgrade: (upgradeId: string) => void;
  moveToOffice: (officeId: number) => void;
  refactorTechDebt: () => void;
  performIpo: () => void;
  claimOffline: (doubleWithAd: boolean) => void;
  chooseCornerCut: (cutCorners: boolean) => void;
  handleEventAction: (action: 'tap' | 'switch_local' | 'rewarded') => void;
  devAddMoney: (amount: number) => void;
  devSetTimeScale: (scale: 1 | 10) => void;
  devTriggerEvent: (type: GameEventId) => void;
  devSpawnBug: () => void;
  devWipeSave: () => void;
}

let controllerBridge: GameControllerBridge | null = null;

export function registerGameController(bridge: GameControllerBridge | null): void {
  controllerBridge = bridge;
}

const EMPTY_CORNER_CUT: CornerCutChoice = {
  pending: false,
  projectNameKey: '',
  basePayout: 0,
  bugBonusPayout: 0,
  techDebt: 0,
  mrrBonus: 0,
};

export const useGameStore = create<GameStoreState>((set, get) => ({
  cash: 0,
  runCashEarned: 0,
  mrr: 0,
  codePerSec: 0,
  codePerClick: 1,
  currentModelId: 'notepad_01',
  ownedModelIds: ['notepad_01'],
  currentOfficeId: 0,
  unlockedOfficeIds: [0],
  purchasedUpgradeIds: [],
  unlockedDesks: 2,
  maxDesks: 3,
  nextDeskCost: 150,
  currentProjectTemplateId: 'tinder_lost_socks',
  projectProgress: 0,
  projectCodeRequired: 20,
  releasedProjectsInRun: 0,
  activeProjects: [],
  workers: [],
  hiredCountByRole: {},
  bugsCount: 0,
  techDebt: 0,
  refactorCost: 0,
  scoldAllCooldown: 0,
  hasSlackingWorker: false,
  crunchCharge: 0,
  crunchActive: false,
  crunchTimeLeft: 0,
  crunchMult: 1,
  incomeBoostTimer: 0,
  incomeBoostMult: 1,
  speedBoostTimer: 0,
  speedBoostMult: 1,
  eventPenaltyTimer: 0,
  eventPenaltyMult: 1,
  activeEvent: null,
  cornerCutChoice: EMPTY_CORNER_CUT,
  ipoShares: 0,
  ipoPreviewShares: 0,
  ipoMinCash: 50_000,
  permanentMult: 1,
  nextIpoMult: 1,
  quest: null,
  canAffordAnyUpgrade: false,
  canAffordModel: false,
  canAffordTeam: false,
  canAffordOffice: false,
  canIpo: false,
  totalClicks: 0,
  totalYells: 0,
  unlockedAchievementIds: [],
  laptopScreenX: 0,
  laptopScreenY: 0,
  laptopOnScreen: false,
  floatingTexts: [],

  lang: 'ru',
  muted: false,
  shopOpen: false,
  shopTab: 'models',
  eventModalDismissedId: null,
  offlineModal: null,
  devOpen: false,
  timeScale: 1,
  adBusy: false,

  applySnapshot: (patch) => set(patch),
  setUiState: (patch) => set(patch),

  openShop: (tab) =>
    set((s) => ({
      shopOpen: true,
      shopTab: tab ?? s.shopTab,
    })),
  closeShop: () => set({ shopOpen: false }),
  setShopTab: (tab) => set({ shopTab: tab }),
  openEventModal: () => set({ eventModalDismissedId: null }),
  dismissEventModal: () => {
    const ev = get().activeEvent;
    set({ eventModalDismissedId: ev ? `${ev.type}` : null });
  },
  toggleDevPanel: () => {
    if (!import.meta.env.DEV) return;
    set((s) => ({ devOpen: !s.devOpen }));
  },

  toggleMute: () => controllerBridge?.toggleMute(),
  toggleLang: () => {
    const next: Lang = get().lang === 'ru' ? 'en' : 'ru';
    controllerBridge?.setLang(next);
  },
  buyOrSelectModel: (modelId) => controllerBridge?.buyOrSelectModel(modelId),
  buyDesk: () => controllerBridge?.buyDesk(),
  hireWorker: (roleId) => controllerBridge?.hireWorker(roleId),
  scoldWorker: (workerId) => controllerBridge?.scoldWorker(workerId),
  fireWorker: (workerId) => controllerBridge?.fireWorker(workerId),
  scoldAll: (useRewardedSkip) => controllerBridge?.scoldAll(useRewardedSkip),
  buyOfficeUpgrade: (upgradeId) => controllerBridge?.buyOfficeUpgrade(upgradeId),
  moveToOffice: (officeId) => controllerBridge?.moveToOffice(officeId),
  refactorTechDebt: () => controllerBridge?.refactorTechDebt(),
  performIpo: () => controllerBridge?.performIpo(),
  claimOffline: (doubleWithAd) => controllerBridge?.claimOffline(doubleWithAd),
  chooseCornerCut: (cutCorners) => controllerBridge?.chooseCornerCut(cutCorners),
  handleEventAction: (action) => controllerBridge?.handleEventAction(action),
  devAddMoney: (amount) => {
    if (!import.meta.env.DEV) return;
    controllerBridge?.devAddMoney(amount);
  },
  devSetTimeScale: (scale) => {
    if (!import.meta.env.DEV) return;
    controllerBridge?.devSetTimeScale(scale);
  },
  devTriggerEvent: (type) => {
    if (!import.meta.env.DEV) return;
    controllerBridge?.devTriggerEvent(type);
  },
  devSpawnBug: () => {
    if (!import.meta.env.DEV) return;
    controllerBridge?.devSpawnBug();
  },
  devWipeSave: () => {
    if (!import.meta.env.DEV) return;
    controllerBridge?.devWipeSave();
  },
}));
