export interface ModelConfig {
  readonly id: string;
  readonly tier: number;
  readonly nameKey: string;
  readonly descKey: string;
  readonly price: number;
  readonly codePerClick: number;
  readonly saasPayoutMult: number;
  readonly viralCritChance: number;
  readonly hallucinationChance: number;
  readonly screenColor: string;
}

export const MODELS: readonly ModelConfig[] = [
  {
    id: 'notepad_01',
    tier: 0,
    nameKey: 'models.notepad_01.name',
    descKey: 'models.notepad_01.desc',
    price: 0,
    codePerClick: 1,
    saasPayoutMult: 1.0,
    viralCritChance: 0.03,
    hallucinationChance: 0.1,
    screenColor: '#64748b',
  },
  {
    id: 'local_3b',
    tier: 1,
    nameKey: 'models.local_3b.name',
    descKey: 'models.local_3b.desc',
    price: 360,
    codePerClick: 2,
    saasPayoutMult: 1.25,
    viralCritChance: 0.05,
    hallucinationChance: 0.12,
    screenColor: '#22c55e',
  },
  {
    id: 'chatpt_35_bro',
    tier: 2,
    nameKey: 'models.chatpt_35_bro.name',
    descKey: 'models.chatpt_35_bro.desc',
    price: 2600,
    codePerClick: 5,
    saasPayoutMult: 1.6,
    viralCritChance: 0.07,
    hallucinationChance: 0.12,
    screenColor: '#10b981',
  },
  {
    id: 'deepdive_r1',
    tier: 3,
    nameKey: 'models.deepdive_r1.name',
    descKey: 'models.deepdive_r1.desc',
    price: 26000,
    codePerClick: 12,
    saasPayoutMult: 2.1,
    viralCritChance: 0.09,
    hallucinationChance: 0.1,
    screenColor: '#3b82f6',
  },
  {
    id: 'clodd_sonnet_37',
    tier: 4,
    nameKey: 'models.clodd_sonnet_37.name',
    descKey: 'models.clodd_sonnet_37.desc',
    price: 180000,
    codePerClick: 28,
    saasPayoutMult: 2.8,
    viralCritChance: 0.12,
    hallucinationChance: 0.07,
    screenColor: '#f97316',
  },
  {
    id: 'geminy_flash_ultra',
    tier: 5,
    nameKey: 'models.geminy_flash_ultra.name',
    descKey: 'models.geminy_flash_ultra.desc',
    price: 620000,
    codePerClick: 65,
    saasPayoutMult: 3.8,
    viralCritChance: 0.15,
    hallucinationChance: 0.06,
    screenColor: '#06b6d4',
  },
  {
    id: 'grog_4_o3',
    tier: 6,
    nameKey: 'models.grog_4_o3.name',
    descKey: 'models.grog_4_o3.desc',
    price: 3800000,
    codePerClick: 150,
    saasPayoutMult: 5.2,
    viralCritChance: 0.18,
    hallucinationChance: 0.07,
    screenColor: '#a855f7',
  },
  {
    id: 'cursor_vibe_max',
    tier: 7,
    nameKey: 'models.cursor_vibe_max.name',
    descKey: 'models.cursor_vibe_max.desc',
    price: 22000000,
    codePerClick: 380,
    saasPayoutMult: 7.5,
    viralCritChance: 0.22,
    hallucinationChance: 0.04,
    screenColor: '#ec4899',
  },
  {
    id: 'singularity_5_agi',
    tier: 8,
    nameKey: 'models.singularity_5_agi.name',
    descKey: 'models.singularity_5_agi.desc',
    price: 140000000,
    codePerClick: 1000,
    saasPayoutMult: 12.0,
    viralCritChance: 0.28,
    hallucinationChance: 0.02,
    screenColor: '#facc15',
  },
] as const;

export const MODELS_BY_ID: Readonly<Record<string, ModelConfig>> = Object.fromEntries(
  MODELS.map((model) => [model.id, model]),
);
