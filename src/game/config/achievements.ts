export type AchievementId =
  | 'first_1k'
  | 'releases_10'
  | 'yells_10'
  | 'bugs_100'
  | 'top_model';

export interface AchievementConfig {
  readonly id: AchievementId;
  readonly nameKey: string;
  readonly color: string;
  readonly emissive: string;
}

export const ACHIEVEMENTS: readonly AchievementConfig[] = [
  {
    id: 'first_1k',
    nameKey: 'ach.first_1k',
    color: '#facc15',
    emissive: '#7c5a00',
  },
  {
    id: 'releases_10',
    nameKey: 'ach.releases_10',
    color: '#22c55e',
    emissive: '#14532d',
  },
  {
    id: 'yells_10',
    nameKey: 'ach.yells_10',
    color: '#f97316',
    emissive: '#7c2d12',
  },
  {
    id: 'bugs_100',
    nameKey: 'ach.bugs_100',
    color: '#ef4444',
    emissive: '#7f1d1d',
  },
  {
    id: 'top_model',
    nameKey: 'ach.top_model',
    color: '#38bdf8',
    emissive: '#0c4a6e',
  },
] as const;

export const ACHIEVEMENTS_BY_ID: Readonly<Record<AchievementId, AchievementConfig>> = {
  first_1k: ACHIEVEMENTS[0],
  releases_10: ACHIEVEMENTS[1],
  yells_10: ACHIEVEMENTS[2],
  bugs_100: ACHIEVEMENTS[3],
  top_model: ACHIEVEMENTS[4],
};
