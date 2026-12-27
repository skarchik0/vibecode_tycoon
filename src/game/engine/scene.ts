import * as THREE from 'three';

function makeTex(draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseTex(base: string, alt: string): THREE.CanvasTexture {
  return makeTex((ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = alt;
    for (let i = 0; i < 40; i++) ctx.fillRect((Math.random() * 16) | 0, (Math.random() * 16) | 0, 1, 1);
  });
}

export interface SceneHandle {
  dispose(): void;
}

export function createScene(container: HTMLElement): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';

  const scene = new THREE.Scene();
  // pixel background: 16x16 checker stretched with nearest filtering
  scene.background = makeTex((ctx) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#1a1c2a' : '#1e2132';
        ctx.fillRect(x, y, 1, 1);
      }
  });

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(10, 10, 10);
  camera.lookAt(0, 0.5, 0);

  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x332a22, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(5, 10, 3);
  scene.add(sun);

  const desk = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ map: noiseTex('#8a5a32', '#6d4424') });
  const top = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 2.4), wood);
  top.position.y = 1.2;
  desk.add(top);
  const legGeo = new THREE.BoxGeometry(0.4, 1, 0.4);
  for (const [x, z] of [[-1.7, -0.9], [1.7, -0.9], [-1.7, 0.9], [1.7, 0.9]]) {
    const leg = new THREE.Mesh(legGeo, wood);
    leg.position.set(x, 0.5, z);
    desk.add(leg);
  }
  const laptopMat = new THREE.MeshLambertMaterial({ map: noiseTex('#8d93a3', '#a5abba') });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 1), laptopMat);
  base.position.set(0, 1.45, 0.1);
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.9, 0.08),
    new THREE.MeshLambertMaterial({ map: noiseTex('#2fbf71', '#27a05d') }),
  );
  screen.position.set(0, 1.95, -0.4);
  screen.rotation.x = -0.15;
  desk.add(base, screen);
  scene.add(desk);

  const resize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    const aspect = w / h;
    // keep ~6 world units visible on the narrow side (fits desk in 360x800)
    const narrow = 6.5;
    const halfW = aspect >= 1 ? (narrow / 2) * aspect : narrow / 2;
    const halfH = aspect >= 1 ? narrow / 2 : narrow / 2 / aspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  window.addEventListener('resize', resize);

  let raf = 0;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    desk.rotation.y += dt * 0.6;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', resize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
