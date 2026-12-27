export type Lang = 'ru' | 'en';

export interface PlatformSDK {
  init(): Promise<void>;
  ready(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  showRewarded(): Promise<boolean>;
  showInterstitial(): Promise<void>;
  showBanner(): void;
  hideBanner(): void;
  loadData(): Promise<Record<string, unknown> | null>;
  saveData(data: Record<string, unknown>): Promise<void>;
  setLeaderboardScore(name: string, score: number): Promise<void>;
  getLang(): Lang;
}

const AD_DELAY_MS = 300;
const SAVE_KEY = 'vct_mock_save';
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class MockSDK implements PlatformSDK {
  async init(): Promise<void> {
    console.log('[MockSDK] init');
  }
  ready(): void {
    console.log('[MockSDK] ready');
  }
  gameplayStart(): void {
    console.log('[MockSDK] gameplayStart');
  }
  gameplayStop(): void {
    console.log('[MockSDK] gameplayStop');
  }
  async showRewarded(): Promise<boolean> {
    console.log('[MockSDK] showRewarded');
    await delay(AD_DELAY_MS);
    return true;
  }
  async showInterstitial(): Promise<void> {
    console.log('[MockSDK] showInterstitial');
    await delay(AD_DELAY_MS);
  }
  showBanner(): void {
    console.log('[MockSDK] showBanner');
  }
  hideBanner(): void {
    console.log('[MockSDK] hideBanner');
  }
  async loadData(): Promise<Record<string, unknown> | null> {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  async saveData(data: Record<string, unknown>): Promise<void> {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  }
  async setLeaderboardScore(name: string, score: number): Promise<void> {
    console.log('[MockSDK] leaderboard', name, score);
  }
  getLang(): Lang {
    return navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en';
  }
}

export const platform: PlatformSDK = new MockSDK();
