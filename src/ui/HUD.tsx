import { EVENTS_BY_ID } from '../game/config/events';
import { MODELS_BY_ID } from '../game/config/models';
import { formatMoney, formatRate, t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export function HUD() {
  const cash = useGameStore((s) => s.cash);
  const mrr = useGameStore((s) => s.mrr);
  const currentModelId = useGameStore((s) => s.currentModelId);
  const currentProjectTemplateId = useGameStore((s) => s.currentProjectTemplateId);
  const projectProgress = useGameStore((s) => s.projectProgress);
  const projectCodeRequired = useGameStore((s) => s.projectCodeRequired);
  const bugsCount = useGameStore((s) => s.bugsCount);
  const techDebt = useGameStore((s) => s.techDebt);
  const crunchCharge = useGameStore((s) => s.crunchCharge);
  const crunchActive = useGameStore((s) => s.crunchActive);
  const crunchTimeLeft = useGameStore((s) => s.crunchTimeLeft);
  const crunchMult = useGameStore((s) => s.crunchMult);
  const quest = useGameStore((s) => s.quest);
  const workersCount = useGameStore((s) => s.workers.length);
  const scoldAllCooldown = useGameStore((s) => s.scoldAllCooldown);
  const hasSlackingWorker = useGameStore((s) => s.hasSlackingWorker);
  const canAffordAnyUpgrade = useGameStore((s) => s.canAffordAnyUpgrade);
  const activeEvent = useGameStore((s) => s.activeEvent);
  const incomeBoostTimer = useGameStore((s) => s.incomeBoostTimer);
  const incomeBoostMult = useGameStore((s) => s.incomeBoostMult);
  const eventPenaltyTimer = useGameStore((s) => s.eventPenaltyTimer);
  const eventPenaltyMult = useGameStore((s) => s.eventPenaltyMult);

  const lang = useGameStore((s) => s.lang);
  const muted = useGameStore((s) => s.muted);
  const devOpen = useGameStore((s) => s.devOpen);
  const timeScale = useGameStore((s) => s.timeScale);
  const adBusy = useGameStore((s) => s.adBusy);

  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleLang = useGameStore((s) => s.toggleLang);
  const openShop = useGameStore((s) => s.openShop);
  const scoldAll = useGameStore((s) => s.scoldAll);
  const openEventModal = useGameStore((s) => s.openEventModal);
  const toggleDevPanel = useGameStore((s) => s.toggleDevPanel);

  const devAddMoney = useGameStore((s) => s.devAddMoney);
  const devSetTimeScale = useGameStore((s) => s.devSetTimeScale);
  const devTriggerEvent = useGameStore((s) => s.devTriggerEvent);
  const devSpawnBug = useGameStore((s) => s.devSpawnBug);
  const devWipeSave = useGameStore((s) => s.devWipeSave);

  const model = MODELS_BY_ID[currentModelId];
  const progressPct = Math.min(
    100,
    Math.max(0, projectCodeRequired > 0 ? Math.round((projectProgress / projectCodeRequired) * 100) : 0),
  );
  const crunchPct = crunchActive ? Math.min(100, Math.round((crunchTimeLeft / 8) * 100)) : crunchCharge;

  const eventCfg = activeEvent && !activeEvent.resolved ? EVENTS_BY_ID[activeEvent.type] : null;
  const hasProblems = bugsCount > 0 || techDebt >= 1;
  const isScoldOnCd = scoldAllCooldown > 0;

  return (
    <>
      {/* TOP BAR */}
      <header className="hud-top">
        <div className="hud-top-row">
          {/* Cash & Income/s */}
          <div className="px-card hud-cash-box">
            <div className="hud-cash-value">${formatMoney(cash)}</div>
            <div className="hud-mrr-row">
              <span className="hud-mrr-label">{t(lang, 'hud.income_per_sec')}</span>
              <span className="hud-mrr-val">
                +${formatRate(mrr)}/{t(lang, 'unit.sec')}
              </span>
              {incomeBoostTimer > 0 && (
                <span className="hud-pill hud-pill-green">
                  x{incomeBoostMult} · {incomeBoostTimer}{t(lang, 'unit.sec')}
                </span>
              )}
              {eventPenaltyTimer > 0 && eventPenaltyMult < 1 && (
                <span className="hud-pill hud-pill-red">
                  {t(lang, 'hud.penalty_slow', { pct: Math.round((1 - eventPenaltyMult) * 100) })}
                </span>
              )}
            </div>
          </div>

          {/* Startup Progress + Active Model */}
          <div className="px-card hud-project-box">
            <div className="hud-project-head">
              <span
                className="hud-model-dot"
                style={{ backgroundColor: model?.screenColor ?? '#22c55e' }}
              />
              <span className="hud-project-name">
                {t(lang, `projects.${currentProjectTemplateId}.name`)}
              </span>
              <span className="hud-project-pct">{progressPct}%</span>
            </div>
            <div className="px-bar-track hud-project-track">
              <div
                className="px-bar-fill"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: model?.screenColor ?? '#22c55e',
                }}
              />
            </div>
            <div className="hud-model-sub">
              <span>{model ? t(lang, model.nameKey) : currentModelId}</span>
              {hasProblems && (
                <button
                  type="button"
                  className="hud-debt-chip"
                  onClick={() => openShop('office')}
                  title={t(lang, 'shop.refactor_title')}
                >
                  🐞 {bugsCount} · {t(lang, 'hud.tech_debt')}: {Math.round(techDebt)}
                </button>
              )}
            </div>
          </div>

          {/* Utility Icon Buttons */}
          <div className="hud-controls">
            <button
              type="button"
              className="px-btn px-btn-dark hud-icon-btn"
              onClick={toggleMute}
              aria-label={t(lang, 'hud.mute')}
              title={t(lang, 'hud.mute')}
            >
              {muted ? '🔇' : '🔊'}
            </button>
            <button
              type="button"
              className="px-btn px-btn-dark hud-icon-btn hud-lang-btn"
              onClick={toggleLang}
            >
              {lang.toUpperCase()}
            </button>
            {import.meta.env.DEV && (
              <button
                type="button"
                className={`px-btn hud-icon-btn hud-dev-btn ${devOpen ? 'px-btn-amber' : 'px-btn-dark'}`}
                onClick={toggleDevPanel}
              >
                {t(lang, 'hud.dev')}
              </button>
            )}
          </div>
        </div>

        {/* SUB-ROW: Crunch Bar + Mini-Quest */}
        <div className="hud-sub-row">
          <div className={`px-card hud-crunch-box ${crunchActive ? 'hud-crunch-active' : ''}`}>
            <div className="hud-crunch-head">
              <span className="hud-crunch-label">
                ⚡{' '}
                {crunchActive
                  ? t(lang, 'hud.crunch_active', { mult: crunchMult })
                  : t(lang, 'hud.crunch')}
              </span>
              <span className="hud-crunch-val">
                {crunchActive ? `${crunchTimeLeft}${t(lang, 'unit.sec')}` : `${crunchCharge}%`}
              </span>
            </div>
            <div className="px-bar-track hud-crunch-track">
              <div
                className={`px-bar-fill ${crunchActive ? 'hud-crunch-fill-hot' : ''}`}
                style={{
                  width: `${crunchPct}%`,
                  backgroundColor: crunchActive ? '#facc15' : '#38bdf8',
                }}
              />
            </div>
          </div>

          {quest && (
            <div className="px-card hud-quest-pill">
              <span className="hud-quest-count">
                {quest.current}/{quest.target}
              </span>
              <span className="hud-quest-title">
                {t(lang, quest.titleKey, { target: quest.target })}
              </span>
              <span className="hud-quest-reward">
                → +${formatMoney(quest.reward)}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* DEV PANEL (strictly DEV builds only) */}
      {import.meta.env.DEV && devOpen && (
        <aside className="px-card dev-panel">
          <div className="dev-panel-title">{t(lang, 'dev.title')}</div>
          <div className="dev-panel-grid">
            <button type="button" className="px-btn px-btn-green" onClick={() => devAddMoney(1_000_000)}>
              {t(lang, 'dev.add_money')}
            </button>
            <button
              type="button"
              className={`px-btn ${timeScale === 10 ? 'px-btn-amber' : 'px-btn-dark'}`}
              onClick={() => devSetTimeScale(timeScale === 1 ? 10 : 1)}
            >
              {timeScale === 1 ? t(lang, 'dev.speed_10x') : t(lang, 'dev.speed_1x')}
            </button>
            <button type="button" className="px-btn px-btn-dark" onClick={devSpawnBug}>
              {t(lang, 'dev.spawn_bug')}
            </button>
            <button type="button" className="px-btn px-btn-red" onClick={() => devTriggerEvent('prod_down')}>
              {t(lang, 'dev.ev_prod')}
            </button>
            <button type="button" className="px-btn px-btn-amber" onClick={() => devTriggerEvent('rate_limit_429')}>
              {t(lang, 'dev.ev_429')}
            </button>
            <button type="button" className="px-btn px-btn-green" onClick={() => devTriggerEvent('investor_drone')}>
              {t(lang, 'dev.ev_drone')}
            </button>
            <button type="button" className="px-btn px-btn-red dev-wipe-btn" onClick={devWipeSave}>
              {t(lang, 'dev.wipe')}
            </button>
          </div>
        </aside>
      )}

      {/* BOTTOM ACTION DOCK (with sticky-banner clearance) */}
      <footer className="hud-bottom">
        {/* Active Crisis / Investor Badge */}
        {eventCfg && activeEvent && (
          <button
            type="button"
            className={`px-btn hud-crisis-btn ${
              eventCfg.kind === 'crisis' ? 'px-btn-red hud-pulse' : 'px-btn-green hud-pulse'
            }`}
            onClick={openEventModal}
          >
            <span>{eventCfg.kind === 'crisis' ? '🚨' : '🚁'}</span>
            <span className="hud-crisis-text">
              {t(lang, eventCfg.titleKey)} · {Math.ceil(activeEvent.timeLeft)}{t(lang, 'unit.sec')}
            </span>
          </button>
        )}

        <div className="hud-bottom-buttons">
          {/* YELL / PEP TALK BUTTON */}
          <button
            type="button"
            disabled={workersCount === 0 || adBusy}
            className={`px-btn hud-action-btn ${
              workersCount === 0
                ? 'px-btn-disabled'
                : isScoldOnCd
                  ? 'px-btn-purple'
                  : hasSlackingWorker
                    ? 'px-btn-amber hud-pulse'
                    : 'px-btn-amber'
            }`}
            onClick={() => scoldAll(isScoldOnCd)}
          >
            <span className="hud-action-icon">{isScoldOnCd ? '▶' : '📢'}</span>
            <span className="hud-action-main">
              {hasSlackingWorker ? t(lang, 'hud.yell_btn') : t(lang, 'hud.yell_all_btn')}
            </span>
            <span className="hud-action-sub">
              {workersCount === 0
                ? '0'
                : isScoldOnCd
                  ? `${scoldAllCooldown}${t(lang, 'unit.sec')} · ${t(lang, 'hud.yell_video')}`
                  : t(lang, 'hud.yell_ready')}
            </span>
          </button>

          {/* SHOP BUTTON */}
          <button
            type="button"
            className={`px-btn hud-action-btn ${
              canAffordAnyUpgrade ? 'px-btn-green hud-pulse' : 'px-btn-blue'
            }`}
            onClick={() => openShop()}
          >
            <span className="hud-action-icon">🛒</span>
            <span className="hud-action-main">{t(lang, 'hud.shop_btn')}</span>
            {canAffordAnyUpgrade && <span className="hud-notify-dot">!</span>}
          </button>
        </div>
      </footer>
    </>
  );
}
