import { useEffect, useRef } from 'react';
import { createScene } from './game/engine/scene';
import { platform } from './game/platform/yandexSdk';

export function App() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const handle = createScene(ref.current);
    void platform.init().then(() => platform.ready());
    return () => handle.dispose();
  }, []);

  return <div ref={ref} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%' }} />;
}
