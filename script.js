import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Mobile navigation
const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".primary-nav");
menuButton?.addEventListener("click", () => {
  const open = menuButton.getAttribute("aria-expanded") !== "true";
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  nav.classList.toggle("is-open", open);
});
nav?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  nav.classList.remove("is-open");
  menuButton?.setAttribute("aria-expanded", "false");
  menuButton?.setAttribute("aria-label", "Open navigation");
}));

// Interactive fog: soft, overlapping light fields are displaced by pointer and touch.
const mistCanvas = document.querySelector(".mist-canvas");
const ctx = mistCanvas?.getContext("2d", { alpha: true });
let width = 0, height = 0, dpr = 1;
const pointer = { x: .72, y: .48, tx: .72, ty: .48, active: false };
const wisps = Array.from({ length: 34 }, (_, i) => ({
  x: Math.random(), y: Math.random(), r: .08 + Math.random() * .2,
  phase: Math.random() * Math.PI * 2, speed: .00015 + Math.random() * .0003,
  drift: (Math.random() - .5) * .00015, alpha: .035 + Math.random() * .055,
  size: .7 + Math.random() * 1.5
}));
function resizeMist() {
  if (!mistCanvas || !ctx) return;
  width = mistCanvas.clientWidth; height = mistCanvas.clientHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 1.7);
  mistCanvas.width = Math.round(width * dpr); mistCanvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function setPointer(e) {
  const rect = mistCanvas.getBoundingClientRect();
  pointer.tx = (e.clientX - rect.left) / rect.width;
  pointer.ty = (e.clientY - rect.top) / rect.height;
  pointer.active = true;
}
mistCanvas?.addEventListener("pointermove", setPointer, { passive: true });
mistCanvas?.addEventListener("pointerdown", setPointer, { passive: true });
mistCanvas?.addEventListener("pointerleave", () => { pointer.active = false; });
window.addEventListener("resize", resizeMist);
resizeMist();
let mistFrame = 0;
function drawMist(time) {
  if (!ctx) return;
  pointer.x += (pointer.tx - pointer.x) * .045;
  pointer.y += (pointer.ty - pointer.y) * .045;
  ctx.clearRect(0, 0, width, height);
  const px = pointer.x * width, py = pointer.y * height;
  wisps.forEach((w, i) => {
    const drift = reducedMotion ? 0 : Math.sin(time * w.speed + w.phase) * 24;
    const x = w.x * width + drift + (pointer.active ? (pointer.x - .5) * (i % 2 ? 65 : -45) : 0);
    const y = w.y * height + Math.cos(time * w.speed + w.phase) * (reducedMotion ? 0 : 18) + (pointer.active ? (pointer.y - .5) * 42 : 0);
    const radius = Math.max(width, height) * w.r * w.size;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(232,236,242,${w.alpha})`);
    gradient.addColorStop(.45, `rgba(185,192,204,${w.alpha * .42})`);
    gradient.addColorStop(1, "rgba(170,180,194,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  });
  if (pointer.active) {
    const glow = ctx.createRadialGradient(px, py, 0, px, py, Math.max(width, height) * .24);
    glow.addColorStop(0, "rgba(235,240,248,.10)");
    glow.addColorStop(1, "rgba(200,210,225,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
  }
  if (!reducedMotion) mistFrame = requestAnimationFrame(drawMist);
}
if (reducedMotion) drawMist(0); else requestAnimationFrame(drawMist);

// Scroll-driven 3D queen. The transparent canvas never draws a board;
// the only board image is the one inside the footer.
const queenCanvas = document.getElementById("queen-canvas");
if (queenCanvas) {
  const renderer = new THREE.WebGLRenderer({ canvas: queenCanvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, .1, 100);
  camera.position.set(0, 0, 8);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 2.1));
  const key = new THREE.DirectionalLight(0xffffff, 3.1); key.position.set(3, 5, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0xb9c9e7, 2.2); rim.position.set(-5, 1, -3); scene.add(rim);
  const queenRoot = new THREE.Group(); scene.add(queenRoot);
  let queen = null, baseScale = 1;
  const loader = new GLTFLoader();
  loader.load("https://raw.githubusercontent.com/luckymazubahangoma-blip/personal-website/portfolio-build/assets/chess_piece_queen.glb", gltf => {
    queen = gltf.scene;
    queenRoot.add(queen);
    const box = new THREE.Box3().setFromObject(queen);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    queen.position.sub(center);
    baseScale = 3.25 / Math.max(size.y, size.x, size.z);
    queen.scale.setScalar(baseScale);
    queenRoot.position.y = 0;
  }, undefined, error => console.warn("Queen model could not be loaded:", error));

  const smooth = t => t * t * (3 - 2 * t);
  let scrollTarget = 0, scrollCurrent = 0;
  function updateScroll() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollTarget = THREE.MathUtils.clamp(window.scrollY / max, 0, 1);
  }
  window.addEventListener("scroll", updateScroll, { passive: true });
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    updateScroll();
  });
  updateScroll();
  function placeQueen(progress) {
    const t = smooth(progress);
    const mobile = window.innerWidth < 700;
    // Hero: right side. Mid-page: travels down and across. Footer: settles above the board.
    const startX = mobile ? .72 : .72;
    const endX = .5;
    const startY = mobile ? .18 : .02;
    const endY = mobile ? -.92 : -.9;
    const x = THREE.MathUtils.lerp(startX, endX, t);
    const y = THREE.MathUtils.lerp(startY, endY, t);
    const frustumHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * .5)) * camera.position.z;
    const frustumWidth = frustumHeight * camera.aspect;
    queenRoot.position.set((x - .5) * frustumWidth, y, 0);
    const scale = mobile ? .72 : 1;
    queenRoot.scale.setScalar(scale);
    queenRoot.rotation.y = (reducedMotion ? 0 : t * Math.PI * 1.35) + .18;
    queenRoot.rotation.z = Math.sin(t * Math.PI) * .045;
  }
  function render() {
    if (!reducedMotion) {
      scrollCurrent += (scrollTarget - scrollCurrent) * .075;
    } else scrollCurrent = scrollTarget;
    if (queen) {
      placeQueen(scrollCurrent);
      queen.rotation.y += reducedMotion ? 0 : .0015;
    }
    renderer.render(scene, camera);
    if (!reducedMotion) requestAnimationFrame(render);
  }
  render();
}
