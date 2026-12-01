/* About: a scroll-pinned deck of cards.
   Scrolling slides the top card off to the left to reveal the next one.
   After the last card, all four fly back and restack, then the page moves on.
   Everything is driven by scroll position, so scrolling back up rewinds it. */

const sec = document.getElementById('about');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (sec && !reduce) {
  const cards = [...sec.querySelectorAll('.card')];
  const deck = sec.querySelector('.deck');
  const label = sec.querySelector('.about-progress b');
  const N = cards.length;
  const HOLD = 0.45;                   // pause at the end before the page moves on
  const T = N + 1 + HOLD;              // N exits + 1 restack + hold, in screen-heights of scrolling
  sec.style.setProperty('--len', String(T + 1));
  sec.classList.add('js-pin');
  cards.forEach((c, i) => { c.style.zIndex = String(N - i); });

  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  /* Resting pose of a card that sits d places down the deck */
  const stackPose = (d) => ({ x: 0, y: d * 16, s: 1 - d * 0.045, rot: (d % 2 ? 1 : -1) * d * 0.8, op: 1 });

  let shown = -1;
  function render(p) {
    const u = p * T;
    const k = clamp(u, 0, N);          // how many cards have left, continuous
    const r = clamp(u - N);            // restack progress
    const off = -(window.innerWidth / 2 + deck.offsetWidth / 2 + 80);   // fully off the left edge

    cards.forEach((card, i) => {
      let x, y, s, rot, op;
      if (r > 0) {
        // Restack: fly back one after another, tumbling and slamming into the deck
        const ri = clamp((r - i * 0.16) / 0.5);
        const e = easeOutBack(ri);
        const to = stackPose(i);
        x = lerp(off, to.x, e);
        y = lerp(0, to.y, e) - Math.sin(ri * Math.PI) * 70;
        s = lerp(1, to.s, e);
        rot = lerp(-14 - i * 3, to.rot, e) + Math.sin(ri * Math.PI * 2.5) * 7 * (1 - ri);
        op = 1;
      } else if (k < i) {
        const to = stackPose(i - k);   // waiting underneath, easing up as cards above leave
        ({ x, y, s, rot, op } = to);
      } else {
        const ex = easeInOut(clamp(k - i));   // leaving to the left
        x = off * ex; y = 0; s = 1; rot = -14 * ex; op = 1;
      }
      card.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + s.toFixed(4) + ')';
      card.style.opacity = op.toFixed(3);
    });

    const idx = r > 0 ? 0 : Math.min(Math.floor(k), N - 1);
    if (idx !== shown) { shown = idx; label.textContent = String(idx + 1).padStart(2, '0'); }
  }

  let ticking = false;
  function update() {
    ticking = false;
    const rect = sec.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    render(total > 0 ? clamp(-rect.top / total) : 0);
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
}
