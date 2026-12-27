import { EVENTS_BY_ID } from '../game/config/events';
import { formatDuration, formatMoney, formatRate, t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

export function EventModal() {
  const lang = useGameStore((s) => s.lang);
  const adBusy = useGameStore((s) => s.adBusy);
  const offlineModal = useGameStore((s) => s.offlineModal);
  const cornerCutChoice = useGameStore((s) => s.cornerCutChoice);
  const activeEvent = useGameStore((s) => s.activeEvent);
  const eventModalDismissedId = useGameStore((s) => s.eventModalDismissedId);

  const claimOffline = useGameStore((s) => s.claimOffline);
  const chooseCornerCut = useGameStore((s) => s.chooseCornerCut);
  const handleEventAction = useGameStore((s) => s.handleEventAction);
  const dismissEventModal = useGameStore((s) => s.dismissEventModal);

  // 1. OFFLINE INCOME MODAL
  if (offlineModal) {
    return (
      <div className="modal-backdrop">
        <div className="px-card modal-card modal-accent-green">
          <div className="modal-badge">💰 {t(lang, 'modal.offline.title')}</div>
          <p className="modal-desc">
            {t(lang, 'modal.offline.desc', {
              time: formatDuration(offlineModal.elapsedSec, lang),
            })}
          </p>
          <div className="modal-big-cash">+${formatMoney(offlineModal.earned)}</div>
          <div className="modal-btn-stack">
            <button
              type="button"
              disabled={adBusy}
              className="px-btn px-btn-amber modal-big-btn"
              onClick={() => claimOffline(true)}
            >
              ▶ {t(lang, 'modal.offline.double')} (+${formatMoney(offlineModal.earned * 2)})
            </button>
            <button
              type="button"
              disabled={adBusy}
              className="px-btn px-btn-green modal-big-btn"
              onClick={() => claimOffline(false)}
            >
              {t(lang, 'modal.offline.claim')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. RELEASE CORNER-CUT FORK MODAL
  if (cornerCutChoice.pending) {
    return (
      <div className="modal-backdrop">
        <div className="px-card modal-card modal-accent-blue">
          <div className="modal-badge">🚀 {t(lang, 'modal.corner.title')}</div>
          <p className="modal-desc">
            {t(lang, 'modal.corner.desc', {
              name: t(lang, cornerCutChoice.projectNameKey),
            })}
          </p>
          <div className="modal-btn-stack">
            <button
              type="button"
              className="px-btn px-btn-amber modal-choice-btn"
              onClick={() => chooseCornerCut(true)}
            >
              <span className="modal-choice-title">⚡ {t(lang, 'modal.corner.ship_buggy')}</span>
              <span className="modal-choice-sub">
                {t(lang, 'modal.corner.ship_buggy_sub', {
                  cash: formatMoney(cornerCutChoice.bugBonusPayout),
                  debt: cornerCutChoice.techDebt,
                })}
              </span>
            </button>
            <button
              type="button"
              className="px-btn px-btn-green modal-choice-btn"
              onClick={() => chooseCornerCut(false)}
            >
              <span className="modal-choice-title">✨ {t(lang, 'modal.corner.polish')}</span>
              <span className="modal-choice-sub">
                {t(lang, 'modal.corner.polish_sub', {
                  mrr: formatRate(cornerCutChoice.mrrBonus),
                })}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. CRISIS / OPPORTUNITY EVENT MODAL
  if (activeEvent && !activeEvent.resolved && eventModalDismissedId !== activeEvent.type) {
    const cfg = EVENTS_BY_ID[activeEvent.type];
    const timePct = Math.min(100, Math.max(0, Math.round((activeEvent.timeLeft / cfg.windowSec) * 100)));
    const clicksReq = Math.max(1, activeEvent.data.clicksRequired);
    const clicksDone = Math.min(clicksReq, activeEvent.data.clicksDone);
    const progressPct = Math.round((clicksDone / clicksReq) * 100);
    const isOpportunity = cfg.kind === 'opportunity';

    return (
      <div className="modal-backdrop">
        <div
          className={`px-card modal-card ${
            isOpportunity ? 'modal-accent-green' : 'modal-accent-red'
          }`}
        >
          <div className="modal-header-row">
            <div className="modal-badge">
              {isOpportunity ? '🚁' : '🚨'} {t(lang, cfg.titleKey)}
            </div>
            <span className="modal-timer-chip">
              {t(lang, 'modal.event.time_left', { sec: Math.ceil(activeEvent.timeLeft) })}
            </span>
          </div>

          <div className="px-bar-track modal-bar-track">
            <div
              className="px-bar-fill"
              style={{
                width: `${timePct}%`,
                backgroundColor: cfg.accentColor,
              }}
            />
          </div>

          <p className="modal-desc">{t(lang, cfg.descKey)}</p>

          {clicksReq > 1 && (
            <div className="modal-progress-block">
              <div className="modal-progress-label">
                {t(lang, 'modal.event.progress', { done: clicksDone, req: clicksReq })}
              </div>
              <div className="px-bar-track modal-bar-track">
                <div
                  className="px-bar-fill"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: '#22c55e',
                  }}
                />
              </div>
            </div>
          )}

          <div className="modal-btn-stack">
            <button
              type="button"
              className={`px-btn modal-big-btn ${isOpportunity ? 'px-btn-green' : 'px-btn-red'}`}
              onClick={() => handleEventAction('tap')}
            >
              {isOpportunity
                ? `🎯 ${t(lang, 'modal.event.catch_drone')}`
                : `🔧 ${t(lang, 'modal.event.tap_fix')} (${clicksDone}/${clicksReq})`}
            </button>

            {activeEvent.type === 'rate_limit_429' && (
              <button
                type="button"
                className="px-btn px-btn-blue modal-big-btn"
                onClick={() => handleEventAction('switch_local')}
              >
                💻 {t(lang, 'modal.event.switch_local')}
              </button>
            )}

            <button
              type="button"
              disabled={adBusy}
              className="px-btn px-btn-amber modal-big-btn"
              onClick={() => handleEventAction('rewarded')}
            >
              ▶{' '}
              {isOpportunity
                ? t(lang, 'modal.event.rewarded_investor')
                : t(lang, 'modal.event.rewarded_fix')}
            </button>

            <button
              type="button"
              className="px-btn px-btn-dark modal-sub-btn"
              onClick={dismissEventModal}
            >
              {t(lang, 'modal.event.minimize')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
