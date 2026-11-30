/* Hero: sand-style pixel canvas + spotlit 3D queen.
   Pixel effect runs on its own; the queen loads afterwards, so a slow
   model download never delays the interactive background. */

const hero = document.querySelector('.hero');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let running = true;

/* Shared pointer aim (-1..1 from hero centre), used by the queen */
const aim = { x: 0, y: 0 };

/* =========================================================
   1. PIXEL "SAND" LAYER
   ========================================================= */
const pxCanvas = document.getElementById('pixels');
const ctx = pxCanvas.getContext('2d');

let W = 0, H = 0, cell = 14, cols = 0, rows = 0;
let I, OX, OY;                 // intensity, x-offset, y-offset per cell
const active = new Set();      // indices of cells currently lit

function sizePixels() {
  const r = hero.getBoundingClientRect();
  W = r.width; H = r.height;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cell = W < 760 ? 18 : 14;
  cols = Math.ceil(W / cell);
  rows = Math.ceil(H / cell);
  pxCanvas.width = Math.round(W * dpr);
  pxCanvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  I = new Float32Array(cols * rows);
  OX = new Float32Array(cols * rows);
  OY = new Float32Array(cols * rows);
  active.clear();
  hero.style.setProperty('--cell', cell + 'px');
}

let last = null;               // previous pointer position (hero coords)

/* Light every cell near the path from the last point to (x, y), and
   push cells slightly away from the path, like a stick through sand. */
function stamp(x, y) {
  const lx = last ? last.x : x, ly = last ? last.y : y;
  const dx = x - lx, dy = y - ly;
  const dist = Math.hypot(dx, dy);
  const speed = Math.min(dist / (cell * 3), 1);          // 0 slow .. 1 fast
  const R = cell * (2.2 + speed * 3.4);                  // groove width
  const segLen2 = dx * dx + dy * dy;

  const minC = Math.max(0, Math.floor((Math.min(x, lx) - R) / cell));
  const maxC = Math.min(cols - 1, Math.floor((Math.max(x, lx) + R) / cell));
  const minR = Math.max(0, Math.floor((Math.min(y, ly) - R) / cell));
  const maxR = Math.min(rows - 1, Math.floor((Math.max(y, ly) + R) / cell));

  for (let j = minR; j <= maxR; j++) {
    for (let i = minC; i <= maxC; i++) {
      const cx = i * cell + cell / 2, cy = j * cell + cell / 2;
      let t = segLen2 ? ((cx - lx) * dx + (cy - ly) * dy) / segLen2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = lx + dx * t, py = ly + dy * t;
      const ex = cx - px, ey = cy - py;
      const d = Math.hypot(ex, ey);
      if (d >= R) continue;

      const f = 1 - d / R;
      const k = j * cols + i;
      const val = Math.min(1, Math.pow(f, 0.7) * (0.8 + 0.3 * speed));
      if (val > I[k]) I[k] = val;

      if (d > 0.001) {                                    // sand ridge
        const push = cell * 0.6 * f * (0.35 + speed);
        OX[k] = clamp(OX[k] + (ex / d) * push * 0.5, -cell, cell);
        OY[k] = clamp(OY[k] + (ey / d) * push * 0.5, -cell, cell);
      }
      active.add(k);
    }
  }
  last = { x, y };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function heroPoint(clientX, clientY) {
  const r = hero.getBoundingClientRect();
  return { x: clientX - r.left, y: clientY - r.top, inside: clientY >= r.top && clientY <= r.bottom };
}
function setAim(p) {
  aim.x = clamp((p.x / W) * 2 - 1, -1, 1);
  aim.y = clamp((p.y / H) * 2 - 1, -1, 1);
}

/* Mouse */
window.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const p = heroPoint(e.clientX, e.clientY);
  if (!p.inside) { last = null; return; }
  setAim(p); stamp(p.x, p.y);
}, { passive: true });
document.addEventListener('pointerleave', () => { last = null; });

/* Touch: passive listeners, so scrolling is never blocked */
function onTouch(e) {
  const t = e.touches[0]; if (!t) return;
  const p = heroPoint(t.clientX, t.clientY);
  if (!p.inside) { last = null; return; }
  setAim(p); stamp(p.x, p.y);
}
window.addEventListener('touchstart', (e) => { last = null; onTouch(e); }, { passive: true });
window.addEventListener('touchmove', onTouch, { passive: true });
window.addEventListener('touchend', () => { last = null; }, { passive: true });
window.addEventListener('touchcancel', () => { last = null; }, { passive: true });

const HALF_LIFE_LIGHT = 0.12;  // seconds: white fades fast
const HALF_LIFE_RIDGE = 0.2;   // seconds: sand ridges settle back

function drawPixels(dt) {
  if (!active.size) return;
  const dI = Math.pow(0.5, dt / HALF_LIFE_LIGHT);
  const dO = Math.pow(0.5, dt / HALF_LIFE_RIDGE);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  for (const k of active) {
    I[k] *= dI; OX[k] *= dO; OY[k] *= dO;
    if (I[k] < 0.02) { I[k] = 0; OX[k] = 0; OY[k] = 0; active.delete(k); continue; }
    const i = k % cols, j = (k / cols) | 0;
    ctx.globalAlpha = I[k];
    ctx.fillRect(i * cell + 1 + OX[k], j * cell + 1 + OY[k], cell - 1, cell - 1);
  }
  ctx.globalAlpha = 1;
  if (!active.size) ctx.clearRect(0, 0, W, H);
}

/* =========================================================
   2. SPOTLIT QUEEN (Three.js, loaded after the pixels)
   ========================================================= */
const queenCanvas = document.getElementById('queen');
let renderQueen = null;        // set once the model is ready

async function initQueen() {
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

    const isMobile = () => window.innerWidth < 760;
    const renderer = new THREE.WebGLRenderer({ canvas: queenCanvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

    /* Lights: one hard spotlight from the upper right, a white rim from behind */
    const spot = new THREE.SpotLight(0xffffff, 1400, 40, 0.42, 0.65, 2);
    spot.position.set(4.5, 7, 5);
    scene.add(spot, spot.target);
    const rim = new THREE.DirectionalLight(0xffffff, 2.6);
    rim.position.set(-5, 3.5, -4);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    /* Soft pool of light on the "floor" under the queen */
    const gc = document.createElement('canvas'); gc.width = gc.height = 256;
    const g = gc.getContext('2d').createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.45, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    gc.getContext('2d').fillStyle = g; gc.getContext('2d').fillRect(0, 0, 256, 256);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.01;
    scene.add(pool);

    /* Load the model, normalise size / orientation, apply glossy black */
    const gltf = await new GLTFLoader().loadAsync('assets/chess_piece_queen.glb');
    const model = gltf.scene;

    let box = new THREE.Box3().setFromObject(model);
    let size = box.getSize(new THREE.Vector3());
    if (size.z > size.y && size.z >= size.x) {            // exported lying down: stand it up
      model.rotation.x = -Math.PI / 2;
      model.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(model);
      size = box.getSize(new THREE.Vector3());
    }
    const HEIGHT = 2.8;
    const s = HEIGHT / size.y;
    model.scale.setScalar(s);
    model.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.x -= c.x; model.position.z -= c.z; model.position.y -= box.min.y;

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x070707, metalness: 0.15, roughness: 0.22,
      clearcoat: 1, clearcoatRoughness: 0.06, envMap: envTex, envMapIntensity: 0.55
    });
    model.traverse((o) => { if (o.isMesh) { o.material = mat; } });
    group.add(model);
    spot.target.position.set(0, HEIGHT * 0.5, 0);
    pool.position.set(0, 0.01, 0);

    /* Sizing: queen sits right of centre on desktop, upper-centre on phones */
    function resize() {
      const w = hero.clientWidth, h = hero.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const mobile = isMobile();
      const fill = mobile ? 0.40 : 0.70;                   // share of hero height the queen takes
      const dist = HEIGHT / (fill * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.position.set(0, HEIGHT * 0.55 + 0.6, dist);
      camera.lookAt(0, HEIGHT * 0.5, 0);
      const cx = mobile ? 0.5 : 0.70, cy = mobile ? 0.30 : 0.52;
      camera.setViewOffset(w, h, w * (0.5 - cx), h * (0.5 - cy), w, h);
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    let yaw = 0.5, pitch = 0, t = 0;
    const lightBase = new THREE.Vector3(4.5, 7, 5);
    renderQueen = (dt) => {
      t += dt;
      const auto = reduceMotion ? 0 : t * 0.18;
      const targetYaw = 0.5 + auto + aim.x * 0.45;
      const targetPitch = aim.y * 0.06;
      yaw += (targetYaw - yaw) * Math.min(1, dt * 3);
      pitch += (targetPitch - pitch) * Math.min(1, dt * 3);
      group.rotation.y = yaw;
      group.rotation.x = pitch;
      spot.position.set(lightBase.x + aim.x * 1.6, lightBase.y - aim.y * 0.8, lightBase.z);
      renderer.render(scene, camera);
    };
    renderQueen(0);
    queenCanvas.classList.add('ready');
  } catch (err) {
    console.warn('3D queen could not load:', err);
  }
}

/* =========================================================
   3. LOOP + HOUSEKEEPING
   ========================================================= */
let prev = performance.now();
function frame(now) {
  const dt = Math.min((now - prev) / 1000, 0.05);
  prev = now;
  if (running && !document.hidden) {
    drawPixels(dt);
    if (renderQueen) renderQueen(dt);
  }
  requestAnimationFrame(frame);
}

new IntersectionObserver(([entry]) => { running = entry.isIntersecting; }).observe(hero);

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(sizePixels, 150);
});

sizePixels();
requestAnimationFrame(frame);
initQueen();
