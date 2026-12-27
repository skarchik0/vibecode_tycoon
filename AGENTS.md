Ты senior game-разработчик на TypeScript + Three.js + React.
Мы делаем 3D-воксельный (кубический) tycoon для Яндекс Игр: игрок начинает в пустом офисе с ноутбуком, кликает по нейронке, апгрейдит пародийные LLM, клепает AI SaaS, нанимает вайбкодеров, кричит на ленивых (с риском выгорания), давит баги, скупает новые офисы и строит монополию.

Жесткие правила проекта:
1. Стек: Vite + React + TypeScript (strict) + Zustand + Three.js. Без сторонних 3D-движков и тяжелых ассетов.
2. Весь билд собирается с `base: './'` в `vite.config.ts`. Целевой вес `dist/` — до ~3–5 МБ.
3. Производительность: симуляция, Three.js, raycasting и частицы живут строго в `src/game/engine/` на `requestAnimationFrame`. Запрещено вызывать React setState или обновлять Zustand каждый кадр. Снапшоты в Zustand — раз в ~180 мс (5–6 Гц).
4. Архитектура папок:
   - `src/game/config/` — весь баланс, цены, тексты, тиры (без логики)
   - `src/game/engine/` — `simulation.ts`, `scene.ts`, `voxels.ts`, `textures.ts`, `audio.ts`
   - `src/game/platform/` — `yandexSdk.ts`, `saveManager.ts`
   - `src/store/useGameStore.ts` — тонкий мост UI <-> engine
   - `src/ui/` — `HUD.tsx`, `ShopDrawer.tsx`, `EventModal.tsx`, `FloatingText.tsx`
   - `src/i18n/` — словари `ru` / `en`
5. Визуал: только процедурные кубы (`BoxGeometry` / `InstancedMesh`) и процедурные 16x16 `CanvasTexture` с `NearestFilter`. Никаких оригинальных текстур, звуков, имен или логотипов Minecraft, а также реальных брендов ИИ.
6. Контент для модерации: никакого реального мата (крики цензурные: «!@#$%», «ГДЕ ПРОД?!», «ОПЯТЬ СПАГЕТТИ?!»). На UI глобально `user-select: none` и `touch-action: manipulation`.
7. Адаптив: интерфейс обязан одинаково работать на 360x800 (вертикальный мобильный) и 1920x1080 (ПК). На мобильных резать `pixelRatio` до `Math.min(window.devicePixelRatio, 1.5)`.
8. Двигайся строго по текущему шагу. Не переписывай соседние модули без нужды. В конце шага прогоняй `npx tsc --noEmit && npm run build` (если проект уже инициализирован) и исправляй все ошибки до нуля.
9. Никогда не читай `node_modules/` и `dist/`. Не запускай Blender, Unity, Godot, браузер или поиск в интернете, если это не разрешено в текущем промпте.
