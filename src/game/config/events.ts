export type GameEventId = 'prod_down' | 'rate_limit_429' | 'investor_drone';

export type GameEventKind = 'crisis' | 'opportunity';

export type EventResolutionAction =
  | 'click_target'
  | 'rewarded_ad'
  | 'switch_local_model';

export interface GameEventConfig {
  readonly id: GameEventId;
  readonly kind: GameEventKind;
  readonly titleKey: string;
  readonly descKey: string;
  readonly actionHintKey: string;
  readonly windowSec: number;
  readonly clicksRequired: number;
  readonly resolutionActions: readonly EventResolutionAction[];
  readonly activeSpeedMult: number;
  readonly failSpeedMult: number;
  readonly failPenaltySec: number;
  readonly rewardGrantSecOfIncome: number;
  readonly rewardIncomeBoostMult: number;
  readonly rewardIncomeBoostSec: number;
  readonly weight: number;
  readonly accentColor: string;
}

export const EVENTS: readonly GameEventConfig[] = [
  {
    id: 'prod_down',
    kind: 'crisis',
    titleKey: 'events.prod_down.title',
    descKey: 'events.prod_down.desc',
    actionHintKey: 'events.prod_down.hint',
    windowSec: 12,
    clicksRequired: 10,
    resolutionActions: ['click_target', 'rewarded_ad'],
    activeSpeedMult: 0.5,
    failSpeedMult: 0.35,
    failPenaltySec: 20,
    rewardGrantSecOfIncome: 0,
    rewardIncomeBoostMult: 1,
    rewardIncomeBoostSec: 0,
    weight: 1.0,
    accentColor: '#ef4444',
  },
  {
    id: 'rate_limit_429',
    kind: 'crisis',
    titleKey: 'events.rate_limit_429.title',
    descKey: 'events.rate_limit_429.desc',
    actionHintKey: 'events.rate_limit_429.hint',
    windowSec: 15,
    clicksRequired: 8,
    resolutionActions: ['click_target', 'switch_local_model', 'rewarded_ad'],
    activeSpeedMult: 0.4,
    failSpeedMult: 0.4,
    failPenaltySec: 18,
    rewardGrantSecOfIncome: 0,
    rewardIncomeBoostMult: 1,
    rewardIncomeBoostSec: 0,
    weight: 1.0,
    accentColor: '#f97316',
  },
  {
    id: 'investor_drone',
    kind: 'opportunity',
    titleKey: 'events.investor_drone.title',
    descKey: 'events.investor_drone.desc',
    actionHintKey: 'events.investor_drone.hint',
    windowSec: 10,
    clicksRequired: 1,
    resolutionActions: ['click_target', 'rewarded_ad'],
    activeSpeedMult: 1.0,
    failSpeedMult: 1.0,
    failPenaltySec: 0,
    rewardGrantSecOfIncome: 25,
    rewardIncomeBoostMult: 3.0,
    rewardIncomeBoostSec: 30,
    weight: 0.8,
    accentColor: '#22c55e',
  },
] as const;

export const EVENTS_BY_ID: Readonly<Record<GameEventId, GameEventConfig>> = {
  prod_down: EVENTS[0],
  rate_limit_429: EVENTS[1],
  investor_drone: EVENTS[2],
};
