import type { SlackReason } from '../game/engine/simulationTypes';
import { t } from '../i18n/strings';
import { useGameStore } from '../store/useGameStore';

const SLACK_ICONS: Record<SlackReason, string> = {
  sleep: '💤',
  phone: '📱',
  coffee: '☕',
  rust: '🦀',
};

function stressBarColor(stress: number): string {
  if (stress >= 75) return '#ef4444';
  if (stress >= 45) return '#f97316';
  return '#facc15';
}

export function FloatingText() {
  const floatingTexts = useGameStore((s) => s.floatingTexts);
  const workers = useGameStore((s) => s.workers);
  const totalClicks = useGameStore((s) => s.totalClicks);
  const totalYells = useGameStore((s) => s.totalYells);
  const laptopScreenX = useGameStore((s) => s.laptopScreenX);
  const laptopScreenY = useGameStore((s) => s.laptopScreenY);
  const laptopOnScreen = useGameStore((s) => s.laptopOnScreen);
  const activeEvent = useGameStore((s) => s.activeEvent);
  const shopOpen = useGameStore((s) => s.shopOpen);
  const offlineModal = useGameStore((s) => s.offlineModal);
  const lang = useGameStore((s) => s.lang);

  const showLaptopHint =
    totalClicks < 3 && laptopOnScreen && !activeEvent && !shopOpen && !offlineModal;
  const firstSlackingId =
    totalYells === 0 ? workers.find((w) => w.state === 'slacking')?.id ?? null : null;

  return (
    <div className="floating-layer" aria-hidden="true">
      {/* First 3 clicks: pulsing hint anchored over laptop */}
      {showLaptopHint && (
        <div
          className="laptop-click-hint"
          style={{
            transform: `translate3d(${laptopScreenX}px, ${Math.max(
              typeof window !== 'undefined' && window.innerWidth < 768 ? 156 : 112,
              laptopScreenY - 48,
            )}px, 0)`,
          }}
        >
          <span className="laptop-click-hint-badge">
            👆 {t(lang, 'hint.click_laptop')}
          </span>
        </div>
      )}

      {/* Worker world-projected status indicators */}
      {workers.map((w) => {
        if (!w.onScreen) return null;

        if (w.state === 'slacking') {
          const icon = SLACK_ICONS[w.slackReason ?? 'sleep'];
          const showScoldHint = firstSlackingId === w.id && !shopOpen && !offlineModal;
          return (
            <div
              key={`wm_${w.id}`}
              className="worker-slack-badge"
              style={{
                transform: `translate3d(${w.screenX}px, ${w.screenY - 12}px, 0)`,
              }}
            >
              {showScoldHint && (
                <span className="worker-scold-hint">
                  📢 {t(lang, 'hint.scold_worker')}
                </span>
              )}
              <span className="worker-slack-icon">{icon}</span>
            </div>
          );
        }

        if (w.state === 'burnout') {
          return (
            <div
              key={`wm_${w.id}`}
              className="worker-burnout-badge"
              style={{
                transform: `translate3d(${w.screenX}px, ${w.screenY - 10}px, 0)`,
              }}
            >
              <span>⚡ {Math.ceil(w.burnoutTimer)}{t(lang, 'unit.sec')}</span>
            </div>
          );
        }

        // coding or boosted: show slim stress bar once stress starts rising
        if (w.stress >= 12) {
          const pct = Math.min(100, Math.round(w.stress));
          return (
            <div
              key={`wm_${w.id}`}
              className="worker-stress-wrap"
              style={{
                transform: `translate3d(${w.screenX}px, ${w.screenY - 4}px, 0)`,
              }}
            >
              <div className="worker-stress-track">
                <div
                  className="worker-stress-fill"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: stressBarColor(w.stress),
                  }}
                />
              </div>
            </div>
          );
        }

        return null;
      })}

      {/* Floating popups (max 25) */}
      {floatingTexts.map((item) => (
        <div
          key={item.id}
          className={`float-pop float-pop-${item.variant}`}
          style={{
            left: `${item.x}px`,
            top: `${item.y}px`,
            color: item.color,
          }}
        >
          {item.text}
        </div>
      ))}
    </div>
  );
}
