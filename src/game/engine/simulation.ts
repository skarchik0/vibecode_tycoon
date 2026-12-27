import type { EventResolutionAction, GameEventId } from '../config/events';
import { MODELS, MODELS_BY_ID, type ModelConfig } from '../config/models';
import { OFFICES, OFFICES_BY_ID, type OfficeConfig, type OfficeUpgradeConfig } from '../config/offices';
import { PROJECTS, PROJECTS_BY_ID, type ProjectTemplate } from '../config/projects';
import { WORKERS_BY_ID, type WorkerConfig, type WorkerRoleId } from '../config/workers';
import type {
  ActiveProject,
  ClickEffectResult,
  GameEvent,
  OfflineProgressResult,
  SimulationState,
} from './simulationTypes';

const MAX_DT_SECONDS = 0.1;
const CRIT_MULTIPLIER = 5;
const HALLUCINATION_SLOW_DURATION_SEC = 3;
const HALLUCINATION_SLOW_MULT = 0.5;
const HALLUCINATION_TECH_DEBT = 1;
const MIN_PROJECT_MRR = 0.01;
const DEFAULT_PROJECT_CODE_REQUIRED = 20;
const DEFAULT_PROJECT_BASE_PAYOUT = 25;
const DEFAULT_PROJECT_BASE_MRR = 2;
const DEFAULT_PROJECT_CHURN_RATE = 0.005;
const MAX_ACTIVE_PROJECTS = 60;
const MAX_RELEASES_PER_TICK = 25;
const MAX_CONSECUTIVE_HALLUCINATIONS = 2;

// Worker FSM constants
const SLACK_SPEED_MULT = 0.25;
const BOOST_SPEED_MULT = 2.5;
const BOOST_DURATION_SEC = 12;
const BURNOUT_DURATION_SEC = 12;
const MAX_STRESS = 100;
const SLACK_YELL_STRESS = 8;
const NORMAL_YELL_STRESS = 32;
const BURNOUT_STRESS_DECAY_MULT = 4;
const SLACK_STRESS_DECAY_MULT = 0.5;
const AUTO_YELL_RADIUS = 2;
const AUTO_YELL_SAFE_STRESS_LIMIT = 70;
const AUTO_YELL_COOLDOWN_SEC = 4;
const SCOLD_ALL_COOLDOWN_SEC = 15;
const QA_HALLUCINATION_FACTOR = 0.65;
const MIN_HALLUCINATION_FACTOR = 0.15;
const MAX_BURNOUT_REDUCTION = 0.75;
const DESK_BASE_COST = 150;
const DESK_COST_GROWTH = 1.45;
const OFFICE_STARTER_DESKS = 2;

const SLACK_REASONS = ['sleep', 'phone', 'coffee', 'rust'] as const;
type SlackReason = (typeof SLACK_REASONS)[number];

type SimWorker = SimulationState['workers'][number];

export class GameSimulation {
  public state: SimulationState;

  private eventQueue: GameEvent[] = [];
  private projectSeq = 0;
  private workerSeq = 0;
  private hallucinationSlowTimer = 0;
  private scoldAllCooldownTimer = 0;
  private consecutiveHallucinations = 0;
  private teamleadAutoYellTimers = new Map<string, number>();
  private unlockedDesksByOffice = new Map<number, number>();
  private roleCodeContributions = new Map<WorkerRoleId, number>();

  constructor(initialState?: SimulationState) {
    this.state = initialState ?? this.createInitialState();
    this.syncUnlockedDesksMapFromState();
  }

  private createInitialState(): SimulationState {
    const initialModel = MODELS[0];
    const initialProject = PROJECTS[0];
    return {
      cash: 0,
      runCashEarned: 0,
      mrr: 0,
      codePerSec: 0,
      codePerClick: initialModel.codePerClick,

      currentModelId: initialModel.id,
      ownedModelIds: [initialModel.id],

      currentOfficeId: 0,
      unlockedOfficeIds: [0],
      purchasedUpgradeIds: [],
      unlockedDesksByOffice: { 0: OFFICE_STARTER_DESKS },

      currentProjectTemplateId: initialProject.id,
      projectProgress: 0,
      projectCodeRequired: initialProject.baseCodeCost || DEFAULT_PROJECT_CODE_REQUIRED,
      releasedProjectsInRun: 0,
      activeProjects: [],
      cornerCutChoice: {
        pending: false,
        projectNameKey: '',
        basePayout: 0,
        bugBonusPayout: 0,
        techDebt: 0,
        mrrBonus: 0,
      },

      workers: [],
      hiredCountByRole: {} as Record<WorkerRoleId, number>,

      bugs: [],
      techDebt: 0,

      activeEvent: null,
      nextEventTimer: 0,
      eventPenaltyTimer: 0,
      eventPenaltyMult: 1,

      incomeBoostTimer: 0,
      incomeBoostMult: 1,
      speedBoostTimer: 0,
      speedBoostMult: 1,

      ipoShares: 0,
      permanentMult: 1,
      unlockedAchievementIds: [],
      stats: {
        totalClicks: 0,
        totalCrits: 0,
        totalHallucinations: 0,
        totalCodeWritten: 0,
        totalProjectsReleased: 0,
        totalCornerCuts: 0,
        lifetimeCashEarned: 0,
        peakMrr: 0,
        totalWorkersHired: 0,
        totalYells: 0,
        totalBurnouts: 0,
        totalWorkersFired: 0,
        totalBugsSpawned: 0,
        totalBugsSquashed: 0,
        totalEventsResolved: 0,
        totalEventsFailed: 0,
        highestOfficeId: 0,
        highestModelTier: initialModel.tier,
        totalIpos: 0,
        playTimeSec: 0,
      },
      lastSaveTimestamp: Date.now(),
    };
  }

  public tick(dtSeconds: number): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return;
    }
    const dt = Math.min(dtSeconds, MAX_DT_SECONDS);

    this.state.stats.playTimeSec += dt;

    if (this.hallucinationSlowTimer > 0) {
      this.hallucinationSlowTimer = Math.max(0, this.hallucinationSlowTimer - dt);
    }
    if (this.scoldAllCooldownTimer > 0) {
      this.scoldAllCooldownTimer = Math.max(0, this.scoldAllCooldownTimer - dt);
    }
    if (this.state.incomeBoostTimer > 0) {
      this.state.incomeBoostTimer = Math.max(0, this.state.incomeBoostTimer - dt);
      if (this.state.incomeBoostTimer === 0) {
        this.state.incomeBoostMult = 1;
      }
    }
    if (this.state.speedBoostTimer > 0) {
      this.state.speedBoostTimer = Math.max(0, this.state.speedBoostTimer - dt);
      if (this.state.speedBoostTimer === 0) {
        this.state.speedBoostMult = 1;
      }
    }
    if (this.state.eventPenaltyTimer > 0) {
      this.state.eventPenaltyTimer = Math.max(0, this.state.eventPenaltyTimer - dt);
      if (this.state.eventPenaltyTimer === 0) {
        this.state.eventPenaltyMult = 1;
      }
    }

    const bonuses = this.getOfficeUpgradeBonuses();
    const office = this.getCurrentOffice();

    // Tick worker FSM and compute total code/sec
    const hasActiveRustRewriter = this.tickWorkers(dt, office, bonuses);

    // Passive MRR and churn over activeProjects[]
    let totalMrr = 0;
    const survivingProjects: ActiveProject[] = [];

    for (let i = 0; i < this.state.activeProjects.length; i++) {
      const project = this.state.activeProjects[i];
      if (project.mrr <= MIN_PROJECT_MRR) {
        continue;
      }

      const effectiveChurn =
        hasActiveRustRewriter && project.createdByRole === 'rust_rewriter'
          ? project.churnRate * 0.5
          : project.churnRate;
      const churnFactor = Math.max(0, 1 - effectiveChurn * dt);
      project.mrr *= churnFactor;

      if (project.mrr > MIN_PROJECT_MRR) {
        totalMrr += project.mrr;
        survivingProjects.push(project);
      }
    }

    if (survivingProjects.length !== this.state.activeProjects.length) {
      this.state.activeProjects = survivingProjects;
    }

    this.state.mrr = totalMrr;
    if (totalMrr > this.state.stats.peakMrr) {
      this.state.stats.peakMrr = totalMrr;
    }

    if (totalMrr > 0 && Number.isFinite(totalMrr)) {
      const incomeMult = this.state.incomeBoostTimer > 0 ? this.state.incomeBoostMult : 1;
      const earned = totalMrr * this.state.permanentMult * incomeMult * dt;
      if (Number.isFinite(earned) && earned > 0) {
        this.state.cash = Math.max(0, this.state.cash + earned);
        this.state.runCashEarned = Math.max(0, this.state.runCashEarned + earned);
        this.state.stats.lifetimeCashEarned = Math.max(
          0,
          this.state.stats.lifetimeCashEarned + earned,
        );
      }
    }

    if (!Number.isFinite(this.state.cash) || this.state.cash < 0) {
      this.state.cash = 0;
    }

    // Apply worker code generation to current project
    if (this.state.codePerSec > 0 && Number.isFinite(this.state.codePerSec)) {
      const progressAdded = this.state.codePerSec * dt;
      if (Number.isFinite(progressAdded) && progressAdded > 0) {
        this.state.stats.totalCodeWritten += progressAdded;
        this.state.projectProgress += progressAdded;
      }

      let releases = 0;
      while (
        this.state.projectProgress >= this.state.projectCodeRequired &&
        releases < MAX_RELEASES_PER_TICK
      ) {
        const model = this.getCurrentModel();
        const attributedRole = this.consumeDominantContributorRole();
        this.releaseCurrentProject(model, attributedRole);
        releases += 1;
      }
    }
  }

  public clickLaptop(): ClickEffectResult {
    const model = this.getCurrentModel();
    const baseCode = model.codePerClick;
    this.state.codePerClick = baseCode;

    const slowdownMult = this.hallucinationSlowTimer > 0 ? HALLUCINATION_SLOW_MULT : 1;
    const penaltyMult = this.state.eventPenaltyTimer > 0 ? this.state.eventPenaltyMult : 1;
    const speedMult = this.state.speedBoostTimer > 0 ? this.state.speedBoostMult : 1;
    const qaAuraMult = this.getQaHallucinationMult();

    const rawHallucination = Math.random() < model.hallucinationChance * qaAuraMult;
    const isHallucination =
      rawHallucination && this.consecutiveHallucinations < MAX_CONSECUTIVE_HALLUCINATIONS;
    const isCrit = !isHallucination && Math.random() < model.viralCritChance;

    let progressAdded = 0;

    if (isHallucination) {
      this.consecutiveHallucinations += 1;
      this.hallucinationSlowTimer = HALLUCINATION_SLOW_DURATION_SEC;
      const debtAdded = Math.max(0.25, HALLUCINATION_TECH_DEBT * qaAuraMult);
      this.state.techDebt += debtAdded;
      this.state.stats.totalHallucinations += 1;

      this.emitEvent({
        type: 'hallucination',
        techDebtAdded: debtAdded,
      });
    } else if (isCrit) {
      this.consecutiveHallucinations = 0;
      progressAdded = Math.max(
        0.5,
        baseCode * CRIT_MULTIPLIER * slowdownMult * penaltyMult * speedMult,
      );
      this.state.stats.totalCrits += 1;

      this.emitEvent({
        type: 'crit',
        progressAdded,
        multiplier: CRIT_MULTIPLIER,
      });
    } else {
      this.consecutiveHallucinations = 0;
      progressAdded = Math.max(0.5, baseCode * slowdownMult * penaltyMult * speedMult);

      this.emitEvent({
        type: 'click',
        progressAdded,
      });
    }

    if (!Number.isFinite(progressAdded)) {
      progressAdded = Math.max(0.5, baseCode);
    }

    this.state.stats.totalClicks += 1;
    this.state.stats.totalCodeWritten += progressAdded;
    this.state.projectProgress += progressAdded;

    let releasedProject: ActiveProject | undefined;
    if (this.state.projectProgress >= this.state.projectCodeRequired) {
      releasedProject = this.releaseCurrentProject(model, 'player');
    }

    return {
      progressAdded,
      isCrit,
      isHallucination,
      releasedProject,
    };
  }

  public flushEvents(): GameEvent[] {
    if (this.eventQueue.length === 0) {
      return [];
    }
    const events = this.eventQueue;
    this.eventQueue = [];
    return events;
  }

  private getCurrentModel(): ModelConfig {
    return MODELS_BY_ID[this.state.currentModelId] ?? MODELS[0];
  }

  private getCurrentOffice(): OfficeConfig {
    return OFFICES_BY_ID[this.state.currentOfficeId] ?? OFFICES_BY_ID[0];
  }

  private getOfficeUpgradeBonuses(): {
    codeSpeedBonus: number;
    burnoutReduction: number;
    saasPriceBonus: number;
  } {
    let codeSpeedBonus = 0;
    let burnoutReduction = 0;
    let saasPriceBonus = 0;

    if (this.state.purchasedUpgradeIds.length === 0) {
      return { codeSpeedBonus, burnoutReduction, saasPriceBonus };
    }

    const purchased = new Set(this.state.purchasedUpgradeIds);
    for (const office of Object.values(OFFICES_BY_ID)) {
      for (const upgrade of office.upgrades) {
        if (purchased.has(upgrade.id)) {
          codeSpeedBonus += upgrade.codeSpeedBonus;
          burnoutReduction += upgrade.burnoutReduction;
          saasPriceBonus += upgrade.saasPriceBonus;
        }
      }
    }

    return {
      codeSpeedBonus,
      burnoutReduction: Math.min(MAX_BURNOUT_REDUCTION, burnoutReduction),
      saasPriceBonus,
    };
  }

  private getQaHallucinationMult(): number {
    let qaCount = 0;
    for (let i = 0; i < this.state.workers.length; i++) {
      const worker = this.state.workers[i];
      if (worker.roleId === 'qa_architect' && worker.state !== 'burnout') {
        qaCount += 1;
      }
    }
    if (qaCount === 0) {
      return 1;
    }
    return Math.max(MIN_HALLUCINATION_FACTOR, Math.pow(QA_HALLUCINATION_FACTOR, qaCount));
  }

  private tickWorkers(
    dt: number,
    office: OfficeConfig,
    bonuses: { codeSpeedBonus: number; burnoutReduction: number; saasPriceBonus: number },
  ): boolean {
    const workers = this.state.workers;
    if (workers.length === 0) {
      this.state.codePerSec = 0;
      return false;
    }

    const slowdownMult = this.hallucinationSlowTimer > 0 ? HALLUCINATION_SLOW_MULT : 1;
    const penaltyMult = this.state.eventPenaltyTimer > 0 ? this.state.eventPenaltyMult : 1;
    const speedBoostMult = this.state.speedBoostTimer > 0 ? this.state.speedBoostMult : 1;
    const globalMult =
      (1 + bonuses.codeSpeedBonus) * slowdownMult * penaltyMult * speedBoostMult;
    const stressDecayBonus = 1 + bonuses.burnoutReduction;

    let totalCodePerSec = 0;
    let hasActiveRustRewriter = false;

    for (let i = 0; i < workers.length; i++) {
      const worker = workers[i];
      const cfg: WorkerConfig | undefined = WORKERS_BY_ID[worker.roleId];
      if (!cfg) {
        continue;
      }

      // Teamlead auto-yell cooldown decay
      if (worker.roleId === 'teamlead_megaphone' && worker.state !== 'burnout') {
        const prevCd = this.teamleadAutoYellTimers.get(worker.id) ?? 0;
        if (prevCd > 0) {
          this.teamleadAutoYellTimers.set(worker.id, Math.max(0, prevCd - dt));
        } else {
          const yelled = this.tryTeamleadAutoYell(worker, office, bonuses.burnoutReduction);
          if (yelled) {
            this.teamleadAutoYellTimers.set(worker.id, AUTO_YELL_COOLDOWN_SEC);
          }
        }
      }

      if (worker.state === 'burnout') {
        worker.burnoutTimer = Math.max(0, worker.burnoutTimer - dt);
        worker.stress = Math.max(
          0,
          worker.stress - cfg.stressDecay * BURNOUT_STRESS_DECAY_MULT * stressDecayBonus * dt,
        );
        if (worker.burnoutTimer <= 0) {
          worker.state = 'coding';
          worker.burnoutTimer = 0;
          worker.stress = Math.min(worker.stress, 20);
          worker.slackReason = null;
        }
        continue;
      }

      if (worker.roleId === 'rust_rewriter') {
        hasActiveRustRewriter = true;
      }

      let stateMult = 1;
      if (worker.state === 'boosted') {
        stateMult = BOOST_SPEED_MULT;
        worker.boostTimer = Math.max(0, worker.boostTimer - dt);
        worker.stress = Math.max(0, worker.stress - cfg.stressDecay * 0.25 * stressDecayBonus * dt);
        if (worker.boostTimer <= 0) {
          worker.state = 'coding';
          worker.boostTimer = 0;
        }
      } else if (worker.state === 'slacking') {
        stateMult = SLACK_SPEED_MULT;
        worker.stress = Math.max(
          0,
          worker.stress - cfg.stressDecay * SLACK_STRESS_DECAY_MULT * stressDecayBonus * dt,
        );
      } else {
        // coding
        worker.stress = Math.max(0, worker.stress - cfg.stressDecay * stressDecayBonus * dt);
        if (Math.random() < cfg.slackChancePerSec * dt) {
          worker.state = 'slacking';
          worker.slackReason = this.pickRandomSlackReason();
        }
      }

      const workerOutput = cfg.baseCodePerSec * stateMult * globalMult;
      worker.codeContrib += workerOutput * dt;
      totalCodePerSec += workerOutput;

      const prevContrib = this.roleCodeContributions.get(worker.roleId) ?? 0;
      this.roleCodeContributions.set(worker.roleId, prevContrib + workerOutput * dt);
    }

    this.state.codePerSec = totalCodePerSec;
    return hasActiveRustRewriter;
  }

  private tryTeamleadAutoYell(
    teamlead: SimWorker,
    office: OfficeConfig,
    burnoutReduction: number,
  ): boolean {
    const teamleadSlot = office.deskSlots[teamlead.deskSlotId];

    for (let i = 0; i < this.state.workers.length; i++) {
      const target = this.state.workers[i];
      if (target.id === teamlead.id || target.state !== 'slacking') {
        continue;
      }
      if (target.stress >= AUTO_YELL_SAFE_STRESS_LIMIT) {
        continue;
      }

      const targetSlot = office.deskSlots[target.deskSlotId];
      const inRadius =
        teamleadSlot && targetSlot
          ? Math.max(
              Math.abs(teamleadSlot.col - targetSlot.col),
              Math.abs(teamleadSlot.row - targetSlot.row),
            ) <= AUTO_YELL_RADIUS
          : Math.abs(teamlead.deskSlotId - target.deskSlotId) <= AUTO_YELL_RADIUS;

      if (!inRadius) {
        continue;
      }

      const targetCfg = WORKERS_BY_ID[target.roleId];
      if (!targetCfg) {
        continue;
      }

      const stressGain = SLACK_YELL_STRESS * targetCfg.burnoutRate * (1 - burnoutReduction);
      if (target.stress + stressGain >= AUTO_YELL_SAFE_STRESS_LIMIT) {
        continue;
      }

      target.state = 'boosted';
      target.boostTimer = BOOST_DURATION_SEC;
      target.slackReason = null;
      target.stress = Math.min(AUTO_YELL_SAFE_STRESS_LIMIT - 1, target.stress + stressGain);
      this.state.stats.totalYells += 1;

      this.emitEvent({
        type: 'worker_yell',
        workerId: target.id,
        deskSlotId: target.deskSlotId,
        stress: target.stress,
        autoByTeamlead: true,
      });

      return true;
    }

    return false;
  }

  private pickRandomSlackReason(): SlackReason {
    const idx = Math.floor(Math.random() * SLACK_REASONS.length);
    return SLACK_REASONS[idx];
  }

  private consumeDominantContributorRole(): WorkerRoleId | 'player' {
    let bestRole: WorkerRoleId | 'player' = 'player';
    let bestAmount = 0;

    for (const [role, amount] of this.roleCodeContributions.entries()) {
      if (amount > bestAmount) {
        bestAmount = amount;
        bestRole = role;
      }
    }

    this.roleCodeContributions.clear();
    return bestRole;
  }

  private pickNextProjectTemplate(model: ModelConfig): ProjectTemplate {
    const eligible = PROJECTS.filter((p) => p.minModelTier <= model.tier);
    const recentFloor = Math.max(0, model.tier - 1);
    const tierFocused = eligible.filter((p) => p.minModelTier >= recentFloor);
    const basePool = tierFocused.length > 0 ? tierFocused : eligible.length > 0 ? eligible : PROJECTS;
    const withoutCurrent = basePool.filter((p) => p.id !== this.state.currentProjectTemplateId);
    const pool = withoutCurrent.length > 0 ? withoutCurrent : basePool;
    return pool[Math.floor(Math.random() * pool.length)] ?? PROJECTS[0];
  }

  private releaseCurrentProject(
    model: ModelConfig,
    createdByRole: WorkerRoleId | 'player' = 'player',
  ): ActiveProject {
    const completedTpl = PROJECTS_BY_ID[this.state.currentProjectTemplateId];
    const completedReq = Math.max(1, this.state.projectCodeRequired || DEFAULT_PROJECT_CODE_REQUIRED);
    this.state.projectProgress = Math.max(0, this.state.projectProgress - completedReq);

    const bonuses = this.getOfficeUpgradeBonuses();
    const saasBonusMult = 1 + bonuses.saasPriceBonus;
    const permMult = Number.isFinite(this.state.permanentMult) && this.state.permanentMult > 0
      ? this.state.permanentMult
      : 1;

    const basePayout = completedTpl?.basePayout ?? DEFAULT_PROJECT_BASE_PAYOUT;
    const baseMrr = completedTpl?.baseMrr ?? DEFAULT_PROJECT_BASE_MRR;

    const projectId = `proj_${++this.projectSeq}`;
    const projectMrrRaw = baseMrr * model.saasPayoutMult * saasBonusMult * permMult;
    const projectMrr = Number.isFinite(projectMrrRaw) && projectMrrRaw > 0 ? projectMrrRaw : DEFAULT_PROJECT_BASE_MRR;
    const payoutRaw = Math.round(basePayout * model.saasPayoutMult * saasBonusMult * permMult);
    const payout = Number.isFinite(payoutRaw) && payoutRaw > 0 ? payoutRaw : DEFAULT_PROJECT_BASE_PAYOUT;

    const project: ActiveProject = {
      id: projectId,
      templateId: this.state.currentProjectTemplateId,
      nameKey: completedTpl?.nameKey ?? `projects.${this.state.currentProjectTemplateId}.name`,
      category: completedTpl?.category,
      mrr: projectMrr,
      churnRate: DEFAULT_PROJECT_CHURN_RATE,
      createdByRole,
    };

    this.state.activeProjects.push(project);
    if (this.state.activeProjects.length > MAX_ACTIVE_PROJECTS) {
      let minIdx = 0;
      let minMrr = this.state.activeProjects[0]?.mrr ?? Infinity;
      for (let i = 1; i < this.state.activeProjects.length; i++) {
        const m = this.state.activeProjects[i]?.mrr ?? Infinity;
        if (m < minMrr) {
          minMrr = m;
          minIdx = i;
        }
      }
      this.state.activeProjects.splice(minIdx, 1);
    }

    let sumMrr = 0;
    for (let i = 0; i < this.state.activeProjects.length; i++) {
      sumMrr += this.state.activeProjects[i]?.mrr ?? 0;
    }
    this.state.mrr = Number.isFinite(sumMrr) ? sumMrr : 0;
    if (this.state.mrr > this.state.stats.peakMrr) {
      this.state.stats.peakMrr = this.state.mrr;
    }

    this.state.cash = Math.max(0, this.state.cash + payout);
    this.state.runCashEarned = Math.max(0, this.state.runCashEarned + payout);
    this.state.stats.lifetimeCashEarned = Math.max(0, this.state.stats.lifetimeCashEarned + payout);
    this.state.releasedProjectsInRun += 1;
    this.state.stats.totalProjectsReleased += 1;

    const nextTpl = this.pickNextProjectTemplate(model);
    this.state.currentProjectTemplateId = nextTpl.id;
    this.state.projectCodeRequired = Math.max(1, nextTpl.baseCodeCost || DEFAULT_PROJECT_CODE_REQUIRED);

    this.emitEvent({
      type: 'saas_release',
      project,
      payout,
      cutCorners: false,
    });

    return project;
  }

  private emitEvent(event: GameEvent): void {
    this.eventQueue.push(event);
  }

  // --- Economy: Models, Desks, Workers, Upgrades, Offices ---

  public buyModel(tierId: string): boolean {
    const model = MODELS_BY_ID[tierId];
    if (!model) {
      return false;
    }

    if (this.state.ownedModelIds.includes(model.id)) {
      return false;
    }

    if (!Number.isFinite(model.price) || model.price < 0 || this.state.cash < model.price) {
      return false;
    }

    this.state.cash = Math.max(0, this.state.cash - model.price);
    this.state.ownedModelIds.push(model.id);
    this.state.currentModelId = model.id;
    this.state.codePerClick = model.codePerClick;
    this.state.stats.highestModelTier = Math.max(this.state.stats.highestModelTier, model.tier);

    return true;
  }

  private syncUnlockedDesksMapFromState(): void {
    this.unlockedDesksByOffice.clear();
    const record = this.state.unlockedDesksByOffice;
    if (record && typeof record === 'object') {
      for (const [k, v] of Object.entries(record)) {
        const officeId = Number(k);
        if (Number.isInteger(officeId) && OFFICES_BY_ID[officeId] && Number.isFinite(v) && v >= 0) {
          this.unlockedDesksByOffice.set(officeId, Math.floor(v));
        }
      }
    }
    this.persistUnlockedDesksToState();
  }

  private persistUnlockedDesksToState(): void {
    const out: Record<number, number> = {};
    for (const [officeId, count] of this.unlockedDesksByOffice.entries()) {
      out[officeId] = count;
    }
    this.state.unlockedDesksByOffice = out;
  }

  private setUnlockedDeskCount(officeId: number, count: number): void {
    const office = OFFICES_BY_ID[officeId];
    if (!office) return;
    const clamped = Math.min(office.maxDesks, Math.max(OFFICE_STARTER_DESKS, Math.floor(count)));
    this.unlockedDesksByOffice.set(officeId, clamped);
    this.persistUnlockedDesksToState();
  }

  public getUnlockedDeskCount(officeId: number = this.state.currentOfficeId): number {
    const office = OFFICES_BY_ID[officeId];
    if (!office) {
      return 0;
    }
    const stored = this.unlockedDesksByOffice.get(officeId) ?? 0;
    const activeCountIfCurrent = officeId === this.state.currentOfficeId ? this.state.workers.length : 0;
    return Math.min(office.maxDesks, Math.max(OFFICE_STARTER_DESKS, stored, activeCountIfCurrent));
  }

  public getNextDeskCost(officeId: number = this.state.currentOfficeId): number {
    const unlocked = this.getUnlockedDeskCount(officeId);
    const officeScale = 1 + officeId * 0.5;
    return Math.round(DESK_BASE_COST * officeScale * Math.pow(DESK_COST_GROWTH, Math.max(0, unlocked - OFFICE_STARTER_DESKS)));
  }

  public buyDesk(): boolean {
    const office = this.getCurrentOffice();
    const currentUnlocked = this.getUnlockedDeskCount(office.id);
    if (currentUnlocked >= office.maxDesks) {
      return false;
    }

    const cost = this.getNextDeskCost(office.id);
    if (!Number.isFinite(cost) || this.state.cash < cost) {
      return false;
    }

    this.state.cash = Math.max(0, this.state.cash - cost);
    this.setUnlockedDeskCount(office.id, currentUnlocked + 1);
    return true;
  }

  public buyOfficeUpgrade(upgradeId: string): boolean {
    if (this.state.purchasedUpgradeIds.includes(upgradeId)) {
      return false;
    }

    const office = this.getCurrentOffice();
    const upgrade: OfficeUpgradeConfig | undefined = office.upgrades.find(
      (u) => u.id === upgradeId,
    );
    if (!upgrade) {
      return false;
    }

    if (!Number.isFinite(upgrade.cost) || this.state.cash < upgrade.cost) {
      return false;
    }

    this.state.cash = Math.max(0, this.state.cash - upgrade.cost);
    this.state.purchasedUpgradeIds.push(upgrade.id);
    return true;
  }

  private relocateWorkersAndBugsToOffice(officeId: number): void {
    const office = OFFICES_BY_ID[officeId];
    if (!office) return;

    const needed = Math.max(this.getUnlockedDeskCount(officeId), this.state.workers.length);
    this.setUnlockedDeskCount(officeId, needed);

    const usedSlots = new Set<number>();
    for (let i = 0; i < this.state.workers.length; i++) {
      const worker = this.state.workers[i];
      if (
        worker.deskSlotId >= 0 &&
        worker.deskSlotId < office.maxDesks &&
        !usedSlots.has(worker.deskSlotId)
      ) {
        usedSlots.add(worker.deskSlotId);
      } else {
        let assigned = 0;
        while (assigned < office.maxDesks && usedSlots.has(assigned)) {
          assigned += 1;
        }
        worker.deskSlotId = Math.min(Math.max(0, assigned), Math.max(0, office.maxDesks - 1));
        usedSlots.add(worker.deskSlotId);
      }
    }

    const halfW = Math.max(2.2, (office.gridCols * 2.4) / 2);
    const halfD = Math.max(2.0, (office.gridRows * 2.6) / 2);
    for (let i = 0; i < this.state.bugs.length; i++) {
      const bug = this.state.bugs[i];
      bug.x = Math.max(-halfW + 0.6, Math.min(halfW - 0.6, Number.isFinite(bug.x) ? bug.x : 0));
      bug.z = Math.max(-halfD + 0.8, Math.min(halfD - 0.6, Number.isFinite(bug.z) ? bug.z : 0));
    }
  }

  public buyOffice(officeId: number): boolean {
    const office = OFFICES_BY_ID[officeId];
    if (!office) {
      return false;
    }

    if (this.state.unlockedOfficeIds.includes(officeId)) {
      return false;
    }

    if (!Number.isFinite(office.cost) || this.state.cash < office.cost) {
      return false;
    }

    if (this.state.workers.length > office.maxDesks) {
      return false;
    }

    this.state.cash = Math.max(0, this.state.cash - office.cost);
    this.state.unlockedOfficeIds.push(officeId);
    this.state.currentOfficeId = officeId;
    this.state.stats.highestOfficeId = Math.max(this.state.stats.highestOfficeId, officeId);
    this.relocateWorkersAndBugsToOffice(officeId);

    return true;
  }

  public moveToOffice(officeId: number): boolean {
    const office = OFFICES_BY_ID[officeId];
    if (!office) {
      return false;
    }

    if (!this.state.unlockedOfficeIds.includes(officeId)) {
      return this.buyOffice(officeId);
    }

    if (this.state.workers.length > office.maxDesks) {
      return false;
    }

    this.state.currentOfficeId = officeId;
    this.relocateWorkersAndBugsToOffice(officeId);
    return true;
  }

  public getWorkerHireCost(roleId: WorkerRoleId): number {
    const cfg = WORKERS_BY_ID[roleId];
    if (!cfg) {
      return Infinity;
    }
    const hired = this.state.hiredCountByRole[roleId] ?? 0;
    return Math.round(cfg.baseCost * Math.pow(cfg.costGrowth, hired));
  }

  public hireWorker(roleId: WorkerRoleId): boolean {
    const cfg = WORKERS_BY_ID[roleId];
    if (!cfg) {
      return false;
    }

    const freeDeskIndex = this.findFreeDeskIndex();
    if (freeDeskIndex === -1) {
      return false;
    }

    const cost = this.getWorkerHireCost(roleId);
    if (!Number.isFinite(cost) || this.state.cash < cost) {
      return false;
    }

    this.state.cash = Math.max(0, this.state.cash - cost);

    const workerId = `worker_${++this.workerSeq}`;
    const newWorker: SimWorker = {
      id: workerId,
      roleId,
      deskSlotId: freeDeskIndex,
      state: 'coding',
      slackReason: null,
      boostTimer: 0,
      burnoutTimer: 0,
      stress: 0,
      burnoutCount: 0,
      codeContrib: 0,
    };

    this.state.workers.push(newWorker);
    this.state.hiredCountByRole[roleId] = (this.state.hiredCountByRole[roleId] ?? 0) + 1;
    this.state.stats.totalWorkersHired += 1;

    return true;
  }

  private findFreeDeskIndex(): number {
    const maxDesks = this.getUnlockedDeskCount(this.state.currentOfficeId);
    const occupied = new Set<number>();
    for (let i = 0; i < this.state.workers.length; i++) {
      occupied.add(this.state.workers[i].deskSlotId);
    }

    for (let idx = 0; idx < maxDesks; idx++) {
      if (!occupied.has(idx)) {
        return idx;
      }
    }
    return -1;
  }

  public scoldWorker(workerId: string): boolean {
    const workerIndex = this.state.workers.findIndex((w) => w.id === workerId);
    if (workerIndex === -1) {
      return false;
    }

    const worker = this.state.workers[workerIndex];
    const cfg = WORKERS_BY_ID[worker.roleId];
    if (!cfg) {
      return false;
    }

    // Worker already on a short burnout break — never auto-delete on repeated yell
    if (worker.state === 'burnout') {
      return false;
    }

    const { burnoutReduction } = this.getOfficeUpgradeBonuses();
    this.state.stats.totalYells += 1;

    if (worker.state === 'slacking') {
      worker.state = 'boosted';
      worker.boostTimer = BOOST_DURATION_SEC;
      worker.slackReason = null;
      const stressGain = SLACK_YELL_STRESS * cfg.burnoutRate * (1 - burnoutReduction);
      worker.stress = Math.min(MAX_STRESS, worker.stress + stressGain);
    } else {
      // coding or boosted -> heavy stress hit
      const stressGain = NORMAL_YELL_STRESS * cfg.burnoutRate * (1 - burnoutReduction);
      worker.stress = Math.min(MAX_STRESS, worker.stress + stressGain);
    }

    if (worker.stress >= MAX_STRESS) {
      // Always take a short break instead of punishing the player by deleting an expensive worker
      worker.burnoutCount += 1;
      worker.state = 'burnout';
      worker.burnoutTimer = BURNOUT_DURATION_SEC;
      worker.slackReason = null;
      this.state.stats.totalBurnouts += 1;
    }

    return true;
  }

  public yellAtWorker(workerId: string): boolean {
    return this.scoldWorker(workerId);
  }

  public getScoldAllCooldown(): number {
    return this.scoldAllCooldownTimer;
  }

  public scoldAll(ignoreCooldown = false): boolean {
    if (!ignoreCooldown && this.scoldAllCooldownTimer > 0) {
      return false;
    }
    if (this.state.workers.length === 0) {
      return false;
    }

    const ids: string[] = [];
    for (let i = 0; i < this.state.workers.length; i++) {
      const w = this.state.workers[i];
      if (w && w.state !== 'burnout') {
        ids.push(w.id);
      }
    }
    if (ids.length === 0) {
      return false;
    }

    for (let i = 0; i < ids.length; i++) {
      this.scoldWorker(ids[i]);
    }

    this.scoldAllCooldownTimer = SCOLD_ALL_COOLDOWN_SEC;
    return true;
  }

  public fireWorker(workerId: string): boolean {
    const idx = this.state.workers.findIndex((w) => w.id === workerId);
    if (idx === -1) {
      return false;
    }
    this.removeWorkerAt(idx);
    this.state.stats.totalWorkersFired += 1;
    return true;
  }

  private removeWorkerAt(index: number): void {
    const [removed] = this.state.workers.splice(index, 1);
    if (removed) {
      this.teamleadAutoYellTimers.delete(removed.id);
    }
  }

  // --- Stubs for upcoming step (2C-3) ---

  public squashBug(_bugId: string): boolean {
    return false;
  }

  public chooseCornerCut(_cutCorners: boolean): void {
    // Implemented in next step
  }

  public triggerEvent(_eventType?: GameEventId): void {
    // Implemented in next step
  }

  public handleEventClick(): boolean {
    return false;
  }

  public resolveEvent(_action?: EventResolutionAction): void {
    // Implemented in next step
  }

  public applyIncomeBoost(_mult: number, _durationSec: number): void {
    // Implemented in next step
  }

  public applySpeedBoost(_mult: number, _durationSec: number): void {
    // Implemented in next step
  }

  public getIpoSharesPreview(): number {
    return 0;
  }

  public performIpo(): boolean {
    return false;
  }

  public serialize(): string {
    this.persistUnlockedDesksToState();
    return JSON.stringify(this.state);
  }

  public deserialize(raw: string): boolean {
    if (typeof raw !== 'string' || raw.length === 0) {
      return false;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return false;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return false;
    }
    const rec = parsed as Partial<SimulationState> & Record<string, unknown>;
    if (rec.state && typeof rec.state === 'object' && !Array.isArray(rec.state)) {
      return this.deserialize(JSON.stringify(rec.state));
    }

    const finiteNonNeg = (v: unknown, fallback = 0): number =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
    const finiteMin = (v: unknown, min: number, fallback: number): number =>
      typeof v === 'number' && Number.isFinite(v) && v >= min ? v : fallback;

    const fresh = this.createInitialState();
    const rawStats =
      rec.stats && typeof rec.stats === 'object' && !Array.isArray(rec.stats)
        ? (rec.stats as Partial<SimulationState['stats']>)
        : {};
    const rawCorner =
      rec.cornerCutChoice && typeof rec.cornerCutChoice === 'object' && !Array.isArray(rec.cornerCutChoice)
        ? (rec.cornerCutChoice as Partial<SimulationState['cornerCutChoice']>)
        : {};

    const validModelId =
      typeof rec.currentModelId === 'string' && MODELS_BY_ID[rec.currentModelId]
        ? rec.currentModelId
        : fresh.currentModelId;
    const ownedModels = Array.isArray(rec.ownedModelIds)
      ? Array.from(new Set(rec.ownedModelIds.filter((id): id is string => typeof id === 'string' && !!MODELS_BY_ID[id])))
      : [...fresh.ownedModelIds];
    if (!ownedModels.includes(MODELS[0].id)) ownedModels.unshift(MODELS[0].id);
    if (!ownedModels.includes(validModelId)) ownedModels.push(validModelId);

    const validOfficeId =
      typeof rec.currentOfficeId === 'number' && OFFICES_BY_ID[rec.currentOfficeId]
        ? rec.currentOfficeId
        : 0;
    const unlockedOffices = Array.isArray(rec.unlockedOfficeIds)
      ? Array.from(new Set(rec.unlockedOfficeIds.filter((id): id is number => typeof id === 'number' && !!OFFICES_BY_ID[id])))
      : [0];
    if (!unlockedOffices.includes(0)) unlockedOffices.unshift(0);
    if (!unlockedOffices.includes(validOfficeId)) unlockedOffices.push(validOfficeId);

    const modelCfg = MODELS_BY_ID[validModelId] ?? MODELS[0];
    const templateId =
      typeof rec.currentProjectTemplateId === 'string' && PROJECTS_BY_ID[rec.currentProjectTemplateId]
        ? rec.currentProjectTemplateId
        : fresh.currentProjectTemplateId;
    const tpl = PROJECTS_BY_ID[templateId] ?? PROJECTS[0];

    const workers: SimWorker[] = Array.isArray(rec.workers)
      ? rec.workers
          .filter((w): w is SimWorker => !!w && typeof w === 'object' && typeof w.id === 'string' && !!WORKERS_BY_ID[w.roleId])
          .map((w) => ({
            id: w.id,
            roleId: w.roleId,
            deskSlotId: Math.max(0, Math.floor(finiteNonNeg(w.deskSlotId, 0))),
            state: w.state === 'coding' || w.state === 'slacking' || w.state === 'boosted' || w.state === 'burnout' ? w.state : 'coding',
            slackReason: w.slackReason ?? null,
            boostTimer: finiteNonNeg(w.boostTimer, 0),
            burnoutTimer: finiteNonNeg(w.burnoutTimer, 0),
            stress: Math.min(MAX_STRESS, finiteNonNeg(w.stress, 0)),
            burnoutCount: Math.floor(finiteNonNeg(w.burnoutCount, 0)),
            codeContrib: finiteNonNeg(w.codeContrib, 0),
          }))
      : [];

    const activeProjects: ActiveProject[] = Array.isArray(rec.activeProjects)
      ? rec.activeProjects
          .filter((p): p is ActiveProject => !!p && typeof p === 'object' && typeof p.id === 'string' && Number.isFinite(p.mrr) && p.mrr > 0)
          .slice(-MAX_ACTIVE_PROJECTS)
      : [];

    const bugs = Array.isArray(rec.bugs)
      ? rec.bugs
          .filter((b): b is SimulationState['bugs'][number] => !!b && typeof b === 'object' && typeof b.id === 'string')
          .map((b) => ({
            id: b.id,
            x: Number.isFinite(b.x) ? b.x : 0,
            z: Number.isFinite(b.z) ? b.z : 0,
            createdAt: finiteNonNeg(b.createdAt, Date.now()),
          }))
      : [];

    const hiredCountByRole: Record<WorkerRoleId, number> = {} as Record<WorkerRoleId, number>;
    if (rec.hiredCountByRole && typeof rec.hiredCountByRole === 'object') {
      for (const [role, count] of Object.entries(rec.hiredCountByRole)) {
        if (WORKERS_BY_ID[role as WorkerRoleId]) {
          hiredCountByRole[role as WorkerRoleId] = Math.floor(finiteNonNeg(count, 0));
        }
      }
    }

    this.state = {
      ...fresh,
      cash: finiteNonNeg(rec.cash, 0),
      runCashEarned: finiteNonNeg(rec.runCashEarned, 0),
      mrr: finiteNonNeg(rec.mrr, 0),
      codePerSec: finiteNonNeg(rec.codePerSec, 0),
      codePerClick: finiteMin(rec.codePerClick, 1, modelCfg.codePerClick),
      currentModelId: validModelId,
      ownedModelIds: ownedModels,
      currentOfficeId: validOfficeId,
      unlockedOfficeIds: unlockedOffices,
      purchasedUpgradeIds: Array.isArray(rec.purchasedUpgradeIds)
        ? rec.purchasedUpgradeIds.filter((id): id is string => typeof id === 'string')
        : [],
      unlockedDesksByOffice:
        rec.unlockedDesksByOffice && typeof rec.unlockedDesksByOffice === 'object'
          ? (rec.unlockedDesksByOffice as Record<number, number>)
          : { ...fresh.unlockedDesksByOffice },
      currentProjectTemplateId: templateId,
      projectProgress: finiteNonNeg(rec.projectProgress, 0),
      projectCodeRequired: finiteMin(rec.projectCodeRequired, 1, tpl.baseCodeCost),
      releasedProjectsInRun: Math.floor(finiteNonNeg(rec.releasedProjectsInRun, 0)),
      activeProjects,
      cornerCutChoice: {
        ...fresh.cornerCutChoice,
        ...rawCorner,
        pending: Boolean(rawCorner.pending),
        basePayout: finiteNonNeg(rawCorner.basePayout, 0),
        bugBonusPayout: finiteNonNeg(rawCorner.bugBonusPayout, 0),
        techDebt: finiteNonNeg(rawCorner.techDebt, 0),
        mrrBonus: finiteNonNeg(rawCorner.mrrBonus, 0),
      },
      workers,
      hiredCountByRole,
      bugs,
      techDebt: finiteNonNeg(rec.techDebt, 0),
      activeEvent: null,
      nextEventTimer: finiteNonNeg(rec.nextEventTimer, 0),
      eventPenaltyTimer: finiteNonNeg(rec.eventPenaltyTimer, 0),
      eventPenaltyMult: finiteMin(rec.eventPenaltyMult, 0.1, 1),
      incomeBoostTimer: finiteNonNeg(rec.incomeBoostTimer, 0),
      incomeBoostMult: finiteMin(rec.incomeBoostMult, 1, 1),
      speedBoostTimer: finiteNonNeg(rec.speedBoostTimer, 0),
      speedBoostMult: finiteMin(rec.speedBoostMult, 1, 1),
      ipoShares: Math.floor(finiteNonNeg(rec.ipoShares, 0)),
      permanentMult: finiteMin(rec.permanentMult, 1, 1),
      unlockedAchievementIds: Array.isArray(rec.unlockedAchievementIds)
        ? Array.from(new Set(rec.unlockedAchievementIds.filter((id): id is string => typeof id === 'string')))
        : [],
      stats: {
        totalClicks: Math.floor(finiteNonNeg(rawStats.totalClicks, 0)),
        totalCrits: Math.floor(finiteNonNeg(rawStats.totalCrits, 0)),
        totalHallucinations: Math.floor(finiteNonNeg(rawStats.totalHallucinations, 0)),
        totalCodeWritten: finiteNonNeg(rawStats.totalCodeWritten, 0),
        totalProjectsReleased: Math.floor(finiteNonNeg(rawStats.totalProjectsReleased, 0)),
        totalCornerCuts: Math.floor(finiteNonNeg(rawStats.totalCornerCuts, 0)),
        lifetimeCashEarned: finiteNonNeg(rawStats.lifetimeCashEarned, 0),
        peakMrr: finiteNonNeg(rawStats.peakMrr, 0),
        totalWorkersHired: Math.floor(finiteNonNeg(rawStats.totalWorkersHired, 0)),
        totalYells: Math.floor(finiteNonNeg(rawStats.totalYells, 0)),
        totalBurnouts: Math.floor(finiteNonNeg(rawStats.totalBurnouts, 0)),
        totalWorkersFired: Math.floor(finiteNonNeg(rawStats.totalWorkersFired, 0)),
        totalBugsSpawned: Math.floor(finiteNonNeg(rawStats.totalBugsSpawned, 0)),
        totalBugsSquashed: Math.floor(finiteNonNeg(rawStats.totalBugsSquashed, 0)),
        totalEventsResolved: Math.floor(finiteNonNeg(rawStats.totalEventsResolved, 0)),
        totalEventsFailed: Math.floor(finiteNonNeg(rawStats.totalEventsFailed, 0)),
        highestOfficeId: Math.min(OFFICES.length - 1, Math.floor(finiteNonNeg(rawStats.highestOfficeId, 0))),
        highestModelTier: Math.min(MODELS.length - 1, Math.floor(finiteNonNeg(rawStats.highestModelTier, 0))),
        totalIpos: Math.floor(finiteNonNeg(rawStats.totalIpos, 0)),
        playTimeSec: finiteNonNeg(rawStats.playTimeSec, 0),
      },
      lastSaveTimestamp: finiteNonNeg(rec.lastSaveTimestamp, Date.now()),
    };

    // Keep sequence generators above any restored IDs to prevent collisions
    let maxProjSeq = 0;
    for (const p of this.state.activeProjects) {
      const m = /^proj_(\d+)$/.exec(p.id);
      if (m) maxProjSeq = Math.max(maxProjSeq, Number(m[1]));
    }
    this.projectSeq = maxProjSeq;

    let maxWorkerSeq = 0;
    for (const w of this.state.workers) {
      const m = /^worker_(\d+)$/.exec(w.id);
      if (m) maxWorkerSeq = Math.max(maxWorkerSeq, Number(m[1]));
    }
    this.workerSeq = maxWorkerSeq;

    this.hallucinationSlowTimer = 0;
    this.scoldAllCooldownTimer = 0;
    this.consecutiveHallucinations = 0;
    this.teamleadAutoYellTimers.clear();
    this.roleCodeContributions.clear();
    this.syncUnlockedDesksMapFromState();
    this.relocateWorkersAndBugsToOffice(this.state.currentOfficeId);

    return true;
  }

  public applyOfflineProgress(_nowMs?: number): OfflineProgressResult {
    return {
      elapsedSec: 0,
      cappedSec: 0,
      earned: 0,
      releasedCount: 0,
    };
  }

  public reset(): void {
    this.eventQueue = [];
    this.projectSeq = 0;
    this.workerSeq = 0;
    this.hallucinationSlowTimer = 0;
    this.scoldAllCooldownTimer = 0;
    this.consecutiveHallucinations = 0;
    this.teamleadAutoYellTimers.clear();
    this.unlockedDesksByOffice.clear();
    this.roleCodeContributions.clear();
    this.state = this.createInitialState();
    this.syncUnlockedDesksMapFromState();
  }
}
