export type Lang = 'ru' | 'en';

export interface AdLifecycleHooks {
  onPause: () => void;
  onResume: () => void;
}

export interface PlatformSDK {
  init(): Promise<void>;
  ready(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  showRewarded(onReward?: () => void): Promise<boolean>;
  showInterstitial(): Promise<void>;
  showBanner(): void;
  hideBanner(): void;
  loadData(): Promise<Record<string, unknown> | null>;
  saveData(data: Record<string, unknown>): Promise<void>;
  setLeaderboardScore(name: string, score: number): Promise<void>;
  getLang(): Lang;
  setAdLifecycleHooks(hooks: AdLifecycleHooks | null): void;
}

// ============================================================================
// MINIMAL YANDEX GAMES SDK v2 TYPE DECLARATIONS
// ============================================================================

interface YaGamesRewardedCallbacks {
  onOpen?: () => void;
  onRewarded?: () => void;
  onClose?: () => void;
  onError?: (err: unknown) => void;
}

interface YaGamesFullscreenCallbacks {
  onOpen?: () => void;
  onClose?: (wasShown: boolean) => void;
  onError?: (err: unknown) => void;
  onOffline?: () => void;
}

interface YaGamesPlayer {
  getData(): Promise<Record<string, unknown> | null>;
  setData(data: Record<string, unknown>, flush?: boolean): Promise<void>;
}

interface YaGamesLeaderboards {
  setLeaderboardScore(name: string, score: number): Promise<void>;
}

interface YaGamesInstance {
  environment?: {
    i18n?: {
      lang?: string;
    };
  };
  features?: {
    LoadingAPI?: {
      ready?: () => void;
    };
    GameplayAPI?: {
      start?: () => void;
      stop?: () => void;
    };
  };
  adv?: {
    showRewardedVideo?: (options: { callbacks: YaGamesRewardedCallbacks }) => void;
    showFullscreenAdv?: (options: { callbacks: YaGamesFullscreenCallbacks }) => void;
    showBannerAdv?: () => Promise<unknown> | void;
    hideBannerAdv?: () => Promise<unknown> | void;
  };
  getPlayer?: (options?: { scopes?: boolean }) => Promise<YaGamesPlayer>;
  getLeaderboards?: () => Promise<YaGamesLeaderboards>;
  isAvailableMethod?: (methodName: string) => Promise<boolean>;
}

interface YaGamesGlobal {
  init?: () => Promise<YaGamesInstance>;
}

declare global {
  interface Window {
    YaGames?: YaGamesGlobal;
  }
}

// ============================================================================
// CONSTANTS & HELPERS
// ============================================================================

const MOCK_AD_DELAY_MS = 300;
const SAVE_KEY = 'vct_mock_save';
const INTERSTITIAL_FIRST_DELAY_MS = 120_000;
const INTERSTITIAL_COOLDOWN_MS = 150_000;
const AD_OPEN_TIMEOUT_MS = 8_000;
const RU_LANG_CODES = new Set(['ru', 'be', 'kk', 'uk']);

const delay = (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });

function mapLangCode(raw: string | undefined | null): Lang {
  if (!raw) return 'en';
  const primary = raw.toLowerCase().trim().split(/[-_]/)[0] ?? '';
  return RU_LANG_CODES.has(primary) ? 'ru' : 'en';
}

function readLocalFallback(): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function writeLocalFallback(data: Record<string, unknown>): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* ignore storage quota / privacy errors */
  }
}

// ============================================================================
// MOCK SDK (for local development & fallback without /sdk.js)
// ============================================================================

export class MockSDK implements PlatformSDK {
  private adHooks: AdLifecycleHooks | null = null;
  private readySent = false;
  private gameplayActive = false;
  private adInProgress = false;
  private sessionStartMs = Date.now();
  private lastInterstitialMs = 0;

  setAdLifecycleHooks(hooks: AdLifecycleHooks | null): void {
    this.adHooks = hooks;
  }

  async init(): Promise<void> {
    this.sessionStartMs = Date.now();
  }

  ready(): void {
    if (this.readySent) return;
    this.readySent = true;
  }

  gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
  }

  gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
  }

  async showRewarded(onReward?: () => void): Promise<boolean> {
    if (this.adInProgress) return false;
    this.adInProgress = true;
    this.adHooks?.onPause();
    this.gameplayStop();

    try {
      await delay(MOCK_AD_DELAY_MS);
      if (onReward) {
        try {
          onReward();
        } catch {
          /* ignore callback error */
        }
      }
      return true;
    } finally {
      this.adInProgress = false;
      this.adHooks?.onResume();
    }
  }

  async showInterstitial(): Promise<void> {
    if (this.adInProgress) return;
    const now = Date.now();
    if (now - this.sessionStartMs < INTERSTITIAL_FIRST_DELAY_MS) return;
    if (this.lastInterstitialMs > 0 && now - this.lastInterstitialMs < INTERSTITIAL_COOLDOWN_MS) {
      return;
    }

    this.adInProgress = true;
    this.adHooks?.onPause();
    this.gameplayStop();

    try {
      await delay(MOCK_AD_DELAY_MS);
      this.lastInterstitialMs = Date.now();
    } finally {
      this.adInProgress = false;
      this.adHooks?.onResume();
    }
  }

  showBanner(): void {
    /* no-op in mock mode */
  }

  hideBanner(): void {
    /* no-op in mock mode */
  }

  async loadData(): Promise<Record<string, unknown> | null> {
    return readLocalFallback();
  }

  async saveData(data: Record<string, unknown>): Promise<void> {
    writeLocalFallback(data);
  }

  async setLeaderboardScore(_name: string, _score: number): Promise<void> {
    /* no-op in mock mode */
  }

  getLang(): Lang {
    return mapLangCode(typeof navigator !== 'undefined' ? navigator.language : 'en');
  }
}

// ============================================================================
// REAL YANDEX GAMES SDK WITH SOFT FALLBACK TO MOCK
// ============================================================================

class YandexSDK implements PlatformSDK {
  private readonly mock = new MockSDK();
  private ysdk: YaGamesInstance | null = null;
  private player: YaGamesPlayer | null = null;
  private initPromise: Promise<void> | null = null;

  private adHooks: AdLifecycleHooks | null = null;
  private readySent = false;
  private gameplayActive = false;
  private adInProgress = false;
  private sessionStartMs = Date.now();
  private lastInterstitialMs = 0;

  setAdLifecycleHooks(hooks: AdLifecycleHooks | null): void {
    this.adHooks = hooks;
    this.mock.setAdLifecycleHooks(hooks);
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.sessionStartMs = Date.now();

    this.initPromise = (async () => {
      await this.mock.init();

      if (typeof window === 'undefined' || typeof window.YaGames?.init !== 'function') {
        return;
      }

      try {
        const sdk = await window.YaGames.init();
        this.ysdk = sdk;
        if (typeof sdk.getPlayer === 'function') {
          try {
            this.player = await sdk.getPlayer({ scopes: false });
          } catch {
            this.player = null;
          }
        }
      } catch {
        this.ysdk = null;
        this.player = null;
      }
    })();

    return this.initPromise;
  }

  ready(): void {
    if (this.readySent) return;
    this.readySent = true;
    if (!this.ysdk) {
      this.mock.ready();
      return;
    }
    try {
      this.ysdk.features?.LoadingAPI?.ready?.();
    } catch {
      /* ignore SDK errors */
    }
  }

  gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    if (!this.ysdk) {
      this.mock.gameplayStart();
      return;
    }
    try {
      this.ysdk.features?.GameplayAPI?.start?.();
    } catch {
      /* ignore SDK errors */
    }
  }

  gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    if (!this.ysdk) {
      this.mock.gameplayStop();
      return;
    }
    try {
      this.ysdk.features?.GameplayAPI?.stop?.();
    } catch {
      /* ignore SDK errors */
    }
  }

  async showRewarded(onReward?: () => void): Promise<boolean> {
    if (this.adInProgress) return false;
    const showFn = this.ysdk?.adv?.showRewardedVideo;
    if (typeof showFn !== 'function') {
      return this.mock.showRewarded(onReward);
    }

    this.adInProgress = true;
    this.adHooks?.onPause();
    this.gameplayStop();

    return new Promise<boolean>((resolve) => {
      let settled = false;
      let rewarded = false;
      let openTimer: number | null = window.setTimeout(() => {
        finish();
      }, AD_OPEN_TIMEOUT_MS);

      const clearOpenTimer = (): void => {
        if (openTimer !== null) {
          window.clearTimeout(openTimer);
          openTimer = null;
        }
      };

      const finish = (): void => {
        if (settled) return;
        settled = true;
        clearOpenTimer();
        this.adInProgress = false;
        this.adHooks?.onResume();
        resolve(rewarded);
      };

      try {
        showFn({
          callbacks: {
            onOpen: () => {
              clearOpenTimer();
              this.gameplayStop();
            },
            onRewarded: () => {
              rewarded = true;
              if (onReward) {
                try {
                  onReward();
                } catch {
                  /* ignore reward handler error */
                }
              }
            },
            onClose: () => {
              finish();
            },
            onError: () => {
              finish();
            },
          },
        });
      } catch {
        finish();
      }
    });
  }

  async showInterstitial(): Promise<void> {
    if (this.adInProgress) return;
    const now = Date.now();
    if (now - this.sessionStartMs < INTERSTITIAL_FIRST_DELAY_MS) return;
    if (this.lastInterstitialMs > 0 && now - this.lastInterstitialMs < INTERSTITIAL_COOLDOWN_MS) {
      return;
    }

    const showFn = this.ysdk?.adv?.showFullscreenAdv;
    if (typeof showFn !== 'function') {
      await this.mock.showInterstitial();
      return;
    }

    this.adInProgress = true;
    this.adHooks?.onPause();
    this.gameplayStop();

    await new Promise<void>((resolve) => {
      let settled = false;
      let openTimer: number | null = window.setTimeout(() => {
        finish();
      }, AD_OPEN_TIMEOUT_MS);

      const clearOpenTimer = (): void => {
        if (openTimer !== null) {
          window.clearTimeout(openTimer);
          openTimer = null;
        }
      };

      const finish = (): void => {
        if (settled) return;
        settled = true;
        clearOpenTimer();
        this.adInProgress = false;
        this.adHooks?.onResume();
        resolve();
      };

      try {
        showFn({
          callbacks: {
            onOpen: () => {
              clearOpenTimer();
              this.gameplayStop();
            },
            onClose: (wasShown: boolean) => {
              if (wasShown) {
                this.lastInterstitialMs = Date.now();
              }
              finish();
            },
            onError: () => {
              finish();
            },
            onOffline: () => {
              finish();
            },
          },
        });
      } catch {
        finish();
      }
    });
  }

  showBanner(): void {
    const fn = this.ysdk?.adv?.showBannerAdv;
    if (typeof fn !== 'function') {
      this.mock.showBanner();
      return;
    }
    try {
      const res = fn();
      if (res && typeof (res as Promise<unknown>).catch === 'function') {
        void (res as Promise<unknown>).catch(() => {
          /* ignore banner errors / adblock */
        });
      }
    } catch {
      /* ignore banner errors */
    }
  }

  hideBanner(): void {
    const fn = this.ysdk?.adv?.hideBannerAdv;
    if (typeof fn !== 'function') {
      this.mock.hideBanner();
      return;
    }
    try {
      const res = fn();
      if (res && typeof (res as Promise<unknown>).catch === 'function') {
        void (res as Promise<unknown>).catch(() => {
          /* ignore banner errors */
        });
      }
    } catch {
      /* ignore banner errors */
    }
  }

  async loadData(): Promise<Record<string, unknown> | null> {
    if (this.ysdk && !this.player && typeof this.ysdk.getPlayer === 'function') {
      try {
        this.player = await this.ysdk.getPlayer({ scopes: false });
      } catch {
        this.player = null;
      }
    }

    if (this.player) {
      try {
        const data = await this.player.getData();
        if (data && typeof data === 'object' && Object.keys(data).length > 0) {
          return data;
        }
      } catch {
        /* fall back to localStorage */
      }
    }

    return readLocalFallback();
  }

  async saveData(data: Record<string, unknown>): Promise<void> {
    writeLocalFallback(data);

    if (this.ysdk && !this.player && typeof this.ysdk.getPlayer === 'function') {
      try {
        this.player = await this.ysdk.getPlayer({ scopes: false });
      } catch {
        this.player = null;
      }
    }

    if (!this.player) return;
    try {
      await this.player.setData(data, true);
    } catch {
      /* ignore cloud save error; localStorage fallback already written */
    }
  }

  async setLeaderboardScore(name: string, value: number): Promise<void> {
    const score = Math.floor(value);
    if (!name || !Number.isFinite(score) || score <= 0) return;

    if (!this.ysdk || typeof this.ysdk.getLeaderboards !== 'function') {
      return;
    }

    try {
      if (typeof this.ysdk.isAvailableMethod === 'function') {
        const available = await this.ysdk.isAvailableMethod('leaderboards.setLeaderboardScore');
        if (!available) return;
      }
      const lb = await this.ysdk.getLeaderboards();
      await lb.setLeaderboardScore(name, score);
    } catch {
      /* ignore unauthorized / offline leaderboard errors */
    }
  }

  getLang(): Lang {
    const envLang = this.ysdk?.environment?.i18n?.lang;
    if (envLang) return mapLangCode(envLang);
    return mapLangCode(typeof navigator !== 'undefined' ? navigator.language : 'en');
  }
}

export const platform: PlatformSDK = new YandexSDK();
