export type WorkerRoleId =
  | 'junior'
  | 'senior_cursor'
  | 'rust_rewriter'
  | 'qa_architect'
  | 'teamlead_megaphone';

export type WorkerSpecialTag =
  | 'cheap_slacker'
  | 'low_bugs'
  | 'halve_mrr_decay'
  | 'team_qa_aura'
  | 'auto_yell_radius_2';

export interface WorkerConfig {
  readonly id: WorkerRoleId;
  readonly roleKey: string;
  readonly baseCost: number;
  readonly costGrowth: number;
  readonly baseCodePerSec: number;
  readonly slackChancePerSec: number;
  readonly burnoutRate: number;
  readonly stressDecay: number;
  readonly specialTag: WorkerSpecialTag;
}

export const WORKERS: readonly WorkerConfig[] = [
  {
    id: 'junior',
    roleKey: 'workers.junior.role',
    baseCost: 680,
    costGrowth: 1.24,
    baseCodePerSec: 3.5,
    slackChancePerSec: 0.09,
    burnoutRate: 1.15,
    stressDecay: 0.7,
    specialTag: 'cheap_slacker',
  },
  {
    id: 'senior_cursor',
    roleKey: 'workers.senior_cursor.role',
    baseCost: 4200,
    costGrowth: 1.28,
    baseCodePerSec: 18,
    slackChancePerSec: 0.025,
    burnoutRate: 0.85,
    stressDecay: 0.9,
    specialTag: 'low_bugs',
  },
  {
    id: 'rust_rewriter',
    roleKey: 'workers.rust_rewriter.role',
    baseCost: 11000,
    costGrowth: 1.3,
    baseCodePerSec: 11,
    slackChancePerSec: 0.03,
    burnoutRate: 0.7,
    stressDecay: 0.85,
    specialTag: 'halve_mrr_decay',
  },
  {
    id: 'qa_architect',
    roleKey: 'workers.qa_architect.role',
    baseCost: 22000,
    costGrowth: 1.32,
    baseCodePerSec: 14,
    slackChancePerSec: 0.015,
    burnoutRate: 0.6,
    stressDecay: 1.0,
    specialTag: 'team_qa_aura',
  },
  {
    id: 'teamlead_megaphone',
    roleKey: 'workers.teamlead_megaphone.role',
    baseCost: 45000,
    costGrowth: 1.35,
    baseCodePerSec: 10,
    slackChancePerSec: 0.01,
    burnoutRate: 0.5,
    stressDecay: 1.1,
    specialTag: 'auto_yell_radius_2',
  },
] as const;

export const WORKERS_BY_ID: Readonly<Record<WorkerRoleId, WorkerConfig>> = {
  junior: WORKERS[0],
  senior_cursor: WORKERS[1],
  rust_rewriter: WORKERS[2],
  qa_architect: WORKERS[3],
  teamlead_megaphone: WORKERS[4],
};
