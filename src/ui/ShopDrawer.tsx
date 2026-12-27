import { useState } from 'react';
import { MODELS } from '../game/config/models';
import { OFFICES, OFFICES_BY_ID } from '../game/config/offices';
import { WORKERS, WORKERS_BY_ID, type WorkerRoleId } from '../game/config/workers';
import { formatMoney, formatRate, t } from '../i18n/strings';
import { useGameStore, type ShopTabId } from '../store/useGameStore';

const TABS: readonly { id: ShopTabId; labelKey: string; icon: string }[] = [
  { id: 'models', labelKey: 'shop.tab.models', icon: '🧠' },
  { id: 'team', labelKey: 'shop.tab.team', icon: '👥' },
  { id: 'projects', labelKey: 'shop.tab.projects', icon: '🚀' },
  { id: 'office', labelKey: 'shop.tab.office', icon: '🏢' },
  { id: 'ipo', labelKey: 'shop.tab.ipo', icon: '📈' },
];

function getWorkerCost(roleId: WorkerRoleId, hiredCount: number): number {
  const cfg = WORKERS_BY_ID[roleId];
  return Math.round(cfg.baseCost * Math.pow(cfg.costGrowth, hiredCount));
}

function stressColor(stress: number): string {
  if (stress >= 75) return '#ef4444';
  if (stress >= 45) return '#f97316';
  return '#22c55e';
}

export function ShopDrawer() {
  const shopOpen = useGameStore((s) => s.shopOpen);
  const shopTab = useGameStore((s) => s.shopTab);
  const lang = useGameStore((s) => s.lang);
  const cash = useGameStore((s) => s.cash);
  const runCashEarned = useGameStore((s) => s.runCashEarned);
  const mrr = useGameStore((s) => s.mrr);

  const currentModelId = useGameStore((s) => s.currentModelId);
  const ownedModelIds = useGameStore((s) => s.ownedModelIds);
  const currentOfficeId = useGameStore((s) => s.currentOfficeId);
  const unlockedOfficeIds = useGameStore((s) => s.unlockedOfficeIds);
  const purchasedUpgradeIds = useGameStore((s) => s.purchasedUpgradeIds);
  const unlockedDesks = useGameStore((s) => s.unlockedDesks);
  const maxDesks = useGameStore((s) => s.maxDesks);
  const nextDeskCost = useGameStore((s) => s.nextDeskCost);

  const workers = useGameStore((s) => s.workers);
  const hiredCountByRole = useGameStore((s) => s.hiredCountByRole);
  const activeProjects = useGameStore((s) => s.activeProjects);
  const bugsCount = useGameStore((s) => s.bugsCount);
  const techDebt = useGameStore((s) => s.techDebt);
  const refactorCost = useGameStore((s) => s.refactorCost);

  const ipoShares = useGameStore((s) => s.ipoShares);
  const ipoPreviewShares = useGameStore((s) => s.ipoPreviewShares);
  const ipoMinCash = useGameStore((s) => s.ipoMinCash);
  const permanentMult = useGameStore((s) => s.permanentMult);
  const nextIpoMult = useGameStore((s) => s.nextIpoMult);

  const canAffordModel = useGameStore((s) => s.canAffordModel);
  const canAffordTeam = useGameStore((s) => s.canAffordTeam);
  const canAffordOffice = useGameStore((s) => s.canAffordOffice);
  const canIpo = useGameStore((s) => s.canIpo);

  const closeShop = useGameStore((s) => s.closeShop);
  const setShopTab = useGameStore((s) => s.setShopTab);
  const buyOrSelectModel = useGameStore((s) => s.buyOrSelectModel);
  const buyDesk = useGameStore((s) => s.buyDesk);
  const hireWorker = useGameStore((s) => s.hireWorker);
  const scoldWorker = useGameStore((s) => s.scoldWorker);
  const fireWorker = useGameStore((s) => s.fireWorker);
  const buyOfficeUpgrade = useGameStore((s) => s.buyOfficeUpgrade);
  const moveToOffice = useGameStore((s) => s.moveToOffice);
  const refactorTechDebt = useGameStore((s) => s.refactorTechDebt);
  const performIpo = useGameStore((s) => s.performIpo);

  const [confirmIpo, setConfirmIpo] = useState(false);

  if (!shopOpen) return null;

  const currentOffice = OFFICES_BY_ID[currentOfficeId] ?? OFFICES[0];
  const hasFreeDesk = workers.length < unlockedDesks;
  const tabDot: Record<ShopTabId, boolean> = {
    models: canAffordModel,
    team: canAffordTeam,
    projects: false,
    office: canAffordOffice,
    ipo: canIpo,
  };

  return (
    <div className="drawer-backdrop" onClick={closeShop}>
      <section
        className="px-card shop-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-label={t(lang, 'shop.title')}
      >
        {/* Header */}
        <div className="shop-header">
          <div className="shop-header-left">
            <h2 className="shop-title">{t(lang, 'shop.title')}</h2>
            <span className="shop-cash-badge">${formatMoney(cash)}</span>
          </div>
          <button
            type="button"
            className="px-btn px-btn-dark shop-close-btn"
            onClick={closeShop}
            aria-label={t(lang, 'shop.close_label')}
          >
            {t(lang, 'shop.close')}
          </button>
        </div>

        {/* 5 Tabs */}
        <nav className="shop-tabs">
          {TABS.map((tab) => {
            const active = shopTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`px-btn shop-tab-btn ${active ? 'px-btn-blue shop-tab-active' : 'px-btn-dark'}`}
                onClick={() => {
                  setConfirmIpo(false);
                  setShopTab(tab.id);
                }}
              >
                <span className="shop-tab-icon">{tab.icon}</span>
                <span className="shop-tab-label">{t(lang, tab.labelKey)}</span>
                {tabDot[tab.id] && <span className="shop-tab-dot" />}
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content */}
        <div className="shop-body">
          {/* TAB 1: MODELS */}
          {shopTab === 'models' && (
            <div className="shop-list">
              {MODELS.map((m) => {
                const owned = ownedModelIds.includes(m.id);
                const active = currentModelId === m.id;
                const affordable = !owned && cash >= m.price;
                return (
                  <div
                    key={m.id}
                    className={`shop-item ${active ? 'shop-item-active' : affordable ? 'shop-item-ready' : ''}`}
                  >
                    <div className="shop-item-main">
                      <div className="shop-item-title-row">
                        <span
                          className="model-tier-square"
                          style={{ backgroundColor: m.screenColor }}
                        >
                          {m.tier}
                        </span>
                        <span className="shop-item-name">{t(lang, m.nameKey)}</span>
                      </div>
                      <div className="shop-item-stats">
                        {t(lang, 'shop.model_stats', {
                          click: formatMoney(m.codePerClick),
                          crit: Math.round(m.viralCritChance * 100),
                          mult: m.saasPayoutMult,
                        })}
                      </div>
                      <div className="shop-item-desc">{t(lang, m.descKey)}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!owned && !affordable}
                      className={`px-btn shop-buy-btn ${
                        active
                          ? 'px-btn-dark'
                          : owned
                            ? 'px-btn-blue'
                            : affordable
                              ? 'px-btn-green'
                              : 'px-btn-disabled'
                      }`}
                      onClick={() => buyOrSelectModel(m.id)}
                    >
                      {active
                        ? t(lang, 'shop.active')
                        : owned
                          ? t(lang, 'shop.select')
                          : `${t(lang, 'shop.buy')} $${formatMoney(m.price)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: TEAM */}
          {shopTab === 'team' && (
            <div className="shop-list">
              {/* Desk Capacity Card */}
              <div className={`shop-item ${unlockedDesks < maxDesks && cash >= nextDeskCost ? 'shop-item-ready' : ''}`}>
                <div className="shop-item-main">
                  <div className="shop-item-name">
                    🪑 {t(lang, 'shop.desks_count', { used: workers.length, unlocked: unlockedDesks, max: maxDesks })}
                  </div>
                </div>
                {unlockedDesks < maxDesks ? (
                  <button
                    type="button"
                    disabled={cash < nextDeskCost}
                    className={`px-btn shop-buy-btn ${cash >= nextDeskCost ? 'px-btn-green' : 'px-btn-disabled'}`}
                    onClick={buyDesk}
                  >
                    {t(lang, 'shop.buy_desk')} ${formatMoney(nextDeskCost)}
                  </button>
                ) : (
                  <span className="shop-owned-tag">{t(lang, 'shop.desks_maxed')}</span>
                )}
              </div>

              {/* 5 Worker Roles */}
              {WORKERS.map((w) => {
                const count = hiredCountByRole[w.id] ?? 0;
                const cost = getWorkerCost(w.id, count);
                const affordable = hasFreeDesk && cash >= cost;
                return (
                  <div
                    key={w.id}
                    className={`shop-item ${affordable ? 'shop-item-ready' : ''}`}
                  >
                    <div className="shop-item-main">
                      <div className="shop-item-title-row">
                        <span className="shop-item-name">{t(lang, w.roleKey)}</span>
                        {count > 0 && <span className="shop-count-pill">×{count}</span>}
                      </div>
                      <div className="shop-item-stats">
                        {t(lang, 'shop.worker_stats', {
                          cps: w.baseCodePerSec,
                          slack: Math.round(w.slackChancePerSec * 100),
                        })}
                      </div>
                      <div className="shop-item-desc">{t(lang, `workers.${w.id}.perk`)}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable}
                      className={`px-btn shop-buy-btn ${affordable ? 'px-btn-green' : 'px-btn-disabled'}`}
                      onClick={() => hireWorker(w.id)}
                    >
                      {!hasFreeDesk
                        ? t(lang, 'shop.no_desks')
                        : `${t(lang, 'shop.hire')} $${formatMoney(cost)}`}
                    </button>
                  </div>
                );
              })}

              {/* Hired Workers Roster */}
              <div className="shop-section-title">
                {t(lang, 'shop.hired_list', { count: workers.length })}
              </div>
              {workers.length === 0 ? (
                <div className="shop-empty-note">{t(lang, 'shop.no_workers')}</div>
              ) : (
                workers.map((w) => {
                  const cfg = WORKERS_BY_ID[w.roleId];
                  const stateKey = `worker.state.${w.state}`;
                  return (
                    <div key={w.id} className="shop-worker-row">
                      <div className="shop-worker-info">
                        <div className="shop-item-title-row">
                          <span className="shop-item-name">
                            {cfg ? t(lang, cfg.roleKey) : w.roleId}
                          </span>
                          <span className={`worker-state-tag worker-state-${w.state}`}>
                            {t(lang, stateKey)}
                          </span>
                        </div>
                        <div className="shop-stress-row">
                          <span className="shop-stress-label">
                            {t(lang, 'worker.stress')}: {Math.round(w.stress)}%
                          </span>
                          <div className="px-bar-track shop-stress-track">
                            <div
                              className="px-bar-fill"
                              style={{
                                width: `${Math.min(100, Math.round(w.stress))}%`,
                                backgroundColor: stressColor(w.stress),
                              }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="shop-worker-actions">
                        <button
                          type="button"
                          className={`px-btn shop-mini-btn ${
                            w.state === 'slacking' ? 'px-btn-amber' : 'px-btn-dark'
                          }`}
                          onClick={() => scoldWorker(w.id)}
                        >
                          📢 {t(lang, 'worker.scold_btn')}
                        </button>
                        <button
                          type="button"
                          className="px-btn px-btn-red shop-fire-btn"
                          onClick={() => fireWorker(w.id)}
                          title={t(lang, 'worker.fire_btn')}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: PROJECTS */}
          {shopTab === 'projects' && (
            <div className="shop-list">
              <div className="shop-summary-bar">
                {t(lang, 'shop.projects_total', {
                  count: activeProjects.length,
                  mrr: formatRate(mrr),
                })}
              </div>
              {activeProjects.length === 0 ? (
                <div className="shop-empty-note">{t(lang, 'shop.projects_empty')}</div>
              ) : (
                [...activeProjects].reverse().map((p) => (
                  <div key={p.id} className="shop-project-card">
                    <div className="shop-project-top">
                      <span className="shop-item-name">{t(lang, p.nameKey)}</span>
                      <span className="shop-project-mrr">
                        +${formatRate(p.mrr)}/{t(lang, 'unit.sec')}
                      </span>
                    </div>
                    <div className="shop-stress-row">
                      <span className="shop-stress-label">
                        {t(lang, 'shop.project_life')}: {p.lifePct}%
                      </span>
                      <div className="px-bar-track shop-stress-track">
                        <div
                          className="px-bar-fill"
                          style={{
                            width: `${p.lifePct}%`,
                            backgroundColor:
                              p.lifePct > 50 ? '#22c55e' : p.lifePct > 20 ? '#facc15' : '#ef4444',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: OFFICE */}
          {shopTab === 'office' && (
            <div className="shop-list">
              {/* Refactor Tech Debt */}
              <div className={`shop-item ${techDebt > 0 || bugsCount > 0 ? 'shop-item-warn' : ''}`}>
                <div className="shop-item-main">
                  <div className="shop-item-name">🧹 {t(lang, 'shop.refactor_title')}</div>
                  <div className="shop-item-desc">
                    {t(lang, 'shop.refactor_desc', { debt: Math.round(techDebt) })}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={(techDebt <= 0 && bugsCount === 0) || cash < refactorCost}
                  className={`px-btn shop-buy-btn ${
                    (techDebt > 0 || bugsCount > 0) && cash >= refactorCost
                      ? 'px-btn-blue'
                      : 'px-btn-disabled'
                  }`}
                  onClick={refactorTechDebt}
                >
                  {techDebt <= 0 && bugsCount === 0
                    ? t(lang, 'shop.refactor_clean')
                    : `${t(lang, 'shop.refactor_btn')} $${formatMoney(refactorCost)}`}
                </button>
              </div>

              {/* Current Office Upgrades */}
              <div className="shop-section-title">
                {t(lang, 'shop.office_upgrades')} · {t(lang, currentOffice.nameKey)}
              </div>
              {currentOffice.upgrades.map((u) => {
                const owned = purchasedUpgradeIds.includes(u.id);
                const affordable = !owned && cash >= u.cost;
                const bonusText =
                  u.codeSpeedBonus > 0
                    ? t(lang, 'shop.bonus_speed', { pct: Math.round(u.codeSpeedBonus * 100) })
                    : u.burnoutReduction > 0
                      ? t(lang, 'shop.bonus_burnout', { pct: Math.round(u.burnoutReduction * 100) })
                      : t(lang, 'shop.bonus_price', { pct: Math.round(u.saasPriceBonus * 100) });

                return (
                  <div
                    key={u.id}
                    className={`shop-item ${owned ? 'shop-item-active' : affordable ? 'shop-item-ready' : ''}`}
                  >
                    <div className="shop-item-main">
                      <div className="shop-item-title-row">
                        <span className="shop-item-name">{t(lang, u.nameKey)}</span>
                        <span className="shop-bonus-pill">{bonusText}</span>
                      </div>
                      <div className="shop-item-desc">{t(lang, u.descKey)}</div>
                    </div>
                    <button
                      type="button"
                      disabled={owned || !affordable}
                      className={`px-btn shop-buy-btn ${
                        owned ? 'px-btn-dark' : affordable ? 'px-btn-green' : 'px-btn-disabled'
                      }`}
                      onClick={() => buyOfficeUpgrade(u.id)}
                    >
                      {owned
                        ? t(lang, 'shop.owned')
                        : `${t(lang, 'shop.buy')} $${formatMoney(u.cost)}`}
                    </button>
                  </div>
                );
              })}

              {/* Relocate to 5 Offices */}
              <div className="shop-section-title">{t(lang, 'shop.office_relocate')}</div>
              {OFFICES.map((office) => {
                const isCurrent = currentOfficeId === office.id;
                const unlocked = unlockedOfficeIds.includes(office.id);
                const affordable = !unlocked && cash >= office.cost;
                return (
                  <div
                    key={office.id}
                    className={`shop-item ${isCurrent ? 'shop-item-active' : affordable ? 'shop-item-ready' : ''}`}
                  >
                    <div className="shop-item-main">
                      <div className="shop-item-title-row">
                        <span
                          className="office-swatch"
                          style={{ backgroundColor: office.floorColor }}
                        />
                        <span className="shop-item-name">{t(lang, office.nameKey)}</span>
                        <span className="shop-count-pill">
                          {t(lang, 'shop.office_desks', { max: office.maxDesks })}
                        </span>
                      </div>
                      <div className="shop-item-desc">{t(lang, office.descKey)}</div>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent || (!unlocked && !affordable)}
                      className={`px-btn shop-buy-btn ${
                        isCurrent
                          ? 'px-btn-dark'
                          : unlocked
                            ? 'px-btn-blue'
                            : affordable
                              ? 'px-btn-green'
                              : 'px-btn-disabled'
                      }`}
                      onClick={() => moveToOffice(office.id)}
                    >
                      {isCurrent
                        ? t(lang, 'shop.current_office')
                        : unlocked
                          ? t(lang, 'shop.move')
                          : `${t(lang, 'shop.buy')} $${formatMoney(office.cost)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 5: IPO */}
          {shopTab === 'ipo' && (
            <div className="ipo-panel">
              <div className="ipo-hero">
                <div className="ipo-title">📈 {t(lang, 'ipo.title')}</div>
                <p className="ipo-desc">{t(lang, 'ipo.desc')}</p>
              </div>

              <div className="ipo-stats-grid">
                <div className="ipo-stat-box">
                  <span className="ipo-stat-label">{t(lang, 'ipo.run_earned')}</span>
                  <span className="ipo-stat-val">${formatMoney(runCashEarned)}</span>
                </div>
                <div className="ipo-stat-box">
                  <span className="ipo-stat-label">{t(lang, 'ipo.current_shares')}</span>
                  <span className="ipo-stat-val">{ipoShares}</span>
                </div>
                <div className="ipo-stat-box">
                  <span className="ipo-stat-label">{t(lang, 'ipo.new_shares')}</span>
                  <span className="ipo-stat-val ipo-val-gold">+{ipoPreviewShares}</span>
                </div>
                <div className="ipo-stat-box">
                  <span className="ipo-stat-label">{t(lang, 'ipo.mult_preview')}</span>
                  <span className="ipo-stat-val ipo-val-green">
                    x{permanentMult.toFixed(2)} → x{nextIpoMult.toFixed(2)}
                  </span>
                </div>
              </div>

              {ipoPreviewShares <= 0 ? (
                <div className="shop-empty-note">
                  {t(lang, 'ipo.min_hint', { min: formatMoney(ipoMinCash) })}
                </div>
              ) : !confirmIpo ? (
                <button
                  type="button"
                  className="px-btn px-btn-amber ipo-cta-btn"
                  onClick={() => setConfirmIpo(true)}
                >
                  🚀 {t(lang, 'ipo.btn')} (+{ipoPreviewShares})
                </button>
              ) : (
                <div className="ipo-confirm-box">
                  <div className="ipo-confirm-title">{t(lang, 'ipo.confirm_title')}</div>
                  <div className="ipo-confirm-desc">
                    {t(lang, 'ipo.confirm_desc', { nextMult: nextIpoMult.toFixed(2) })}
                  </div>
                  <div className="ipo-confirm-actions">
                    <button
                      type="button"
                      className="px-btn px-btn-green"
                      onClick={() => {
                        setConfirmIpo(false);
                        performIpo();
                      }}
                    >
                      {t(lang, 'ipo.confirm_yes')}
                    </button>
                    <button
                      type="button"
                      className="px-btn px-btn-dark"
                      onClick={() => setConfirmIpo(false)}
                    >
                      {t(lang, 'ipo.confirm_no')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
