import { useEffect, useRef } from 'react';
import { GameController } from './game/gameController';
import { EventModal } from './ui/EventModal';
import { FloatingText } from './ui/FloatingText';
import { HUD } from './ui/HUD';
import { ShopDrawer } from './ui/ShopDrawer';

export function App() {
  const canvasHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const controller = new GameController(host);
    return () => {
      controller.dispose();
    };
  }, []);

  return (
    <div className="game-root" onContextMenu={(e) => e.preventDefault()}>
      <div ref={canvasHostRef} className="scene-host" />
      <FloatingText />
      <HUD />
      <ShopDrawer />
      <EventModal />
    </div>
  );
}
