import type { EventResolutionAction, GameEventId } from '../config/events';
import type { ProjectCategory } from '../config/projects';
import type { WorkerRoleId } from '../config/workers';

export type WorkerState = 'coding' | 'slacking' | 'boosted' | 'burnout';

export type SlackReason = 'sleep' | 'phone' | 'coffee' | 'rust';

export interface WorkerInstance {
  id: string;
  roleId: WorkerRoleId;
  deskSlotId: number;
  state: WorkerState;
  slackReason: SlackReason | null;
  boostTimer: number;
  burnoutTimer: number;
  /** Stress percentage clamped to 0..100 */
  stress: number;
  burnoutCount: number;
  codeContrib: number;
}

export type ProjectCreatorRole = WorkerRoleId | 'player';

export interface ActiveProject {
  id: string;
  templateId?: string;
  nameKey: string;
  category?: ProjectCategory;
  mrr: number;
  churnRate: number;
  createdByRole: ProjectCreatorRole;
}

export interface BugInstance {
  id: string;
  x: number;
  z: number;
  createdAt: number;
}

export interface ActiveEventData {
  clicksDone: number;
  clicksRequired: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  resolvedBy?: EventResolutionAction;
  succeeded?: boolean;
  rewardCash?: number;
}

export interface ActiveEvent {
  type: GameEventId;
  timeLeft: number;
  resolved: boolean;
  data: ActiveEventData;
}

export interface CornerCutChoice {
  pending: boolean;
  projectId?: string;
  projectNameKey: string;
  basePayout: number;
  bugBonusPayout: number;
  techDebt: number;
  mrrBonus: number;
  baseMrr?: number;
  bugsToSpawn?: number;
}

export interface ClickEffectResult {
  progressAdded: number;
  isCrit: boolean;
  isHallucination: boolean;
  releasedProject?: ActiveProject;
}

export type PurchaseCategory = 'model' | 'worker' | 'office_upgrade';

export type WorkerFireReason = 'manual' | 'burnout' | 'office_move' | 'ipo';

export type GameEvent =
  | {
      type: 'click';
      progressAdded: number;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'crit';
      progressAdded: number;
      multiplier: number;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'hallucination';
      techDebtAdded: number;
      bugId?: string;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'saas_release';
      project: ActiveProject;
      payout: number;
      cutCorners: boolean;
    }
  | {
      type: 'worker_yell';
      workerId: string;
      deskSlotId: number;
      stress: number;
      phraseKey?: string;
      autoByTeamlead?: boolean;
    }
  | {
      type: 'worker_burnout';
      workerId: string;
      deskSlotId: number;
      burnoutCount: number;
    }
  | {
      type: 'worker_fire';
      workerId: string;
      roleId: WorkerRoleId;
      deskSlotId: number;
      reason: WorkerFireReason;
    }
  | {
      type: 'bug_spawn';
      bug: BugInstance;
    }
  | {
      type: 'bug_squash';
      bugId: string;
      x: number;
      z: number;
      rewardCash: number;
      techDebtReduced: number;
    }
  | {
      type: 'purchase';
      category: PurchaseCategory;
      itemId: string;
      cost: number;
    }
  | {
      type: 'office_change';
      fromOfficeId: number;
      toOfficeId: number;
      cost: number;
    }
  | {
      type: 'event_start';
      eventType: GameEventId;
      windowSec: number;
    }
  | {
      type: 'event_end';
      eventType: GameEventId;
      success: boolean;
      resolvedBy?: EventResolutionAction;
      rewardCash?: number;
      penaltySec?: number;
    }
  | {
      type: 'ipo';
      sharesGained: number;
      totalShares: number;
      permanentMult: number;
    };

export type GameEventType = GameEvent['type'];

export type GameEventListener = (event: GameEvent) => void;

export interface SimulationStats {
  totalClicks: number;
  totalCrits: number;
  totalHallucinations: number;
  totalCodeWritten: number;
  totalProjectsReleased: number;
  totalCornerCuts: number;
  lifetimeCashEarned: number;
  peakMrr: number;
  totalWorkersHired: number;
  totalYells: number;
  totalBurnouts: number;
  totalWorkersFired: number;
  totalBugsSpawned: number;
  totalBugsSquashed: number;
  totalEventsResolved: number;
  totalEventsFailed: number;
  highestOfficeId: number;
  highestModelTier: number;
  totalIpos: number;
  playTimeSec: number;
}

export interface SimulationState {
  cash: number;
  runCashEarned: number;
  mrr: number;
  codePerSec: number;
  codePerClick: number;

  currentModelId: string;
  ownedModelIds: string[];

  currentOfficeId: number;
  unlockedOfficeIds: number[];
  purchasedUpgradeIds: string[];
  unlockedDesksByOffice?: Record<number, number>;

  currentProjectTemplateId: string;
  projectProgress: number;
  projectCodeRequired: number;
  releasedProjectsInRun: number;
  activeProjects: ActiveProject[];
  cornerCutChoice: CornerCutChoice;

  workers: WorkerInstance[];
  hiredCountByRole: Record<WorkerRoleId, number>;

  bugs: BugInstance[];
  techDebt: number;

  activeEvent: ActiveEvent | null;
  nextEventTimer: number;
  eventPenaltyTimer: number;
  eventPenaltyMult: number;

  incomeBoostTimer: number;
  incomeBoostMult: number;
  speedBoostTimer: number;
  speedBoostMult: number;

  ipoShares: number;
  permanentMult: number;
  unlockedAchievementIds: string[];
  stats: SimulationStats;
  lastSaveTimestamp: number;
}

export interface OfflineProgressResult {
  elapsedSec: number;
  cappedSec: number;
  earned: number;
  releasedCount: number;
}
