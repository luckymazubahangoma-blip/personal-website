/* About: a scroll-pinned deck of cards.
   Scrolling slides each card off to the left to reveal the next one.
   The last card stays, the section lets go, and the page moves on.
   Driven by scroll position, so scrolling back up rewinds it. */

const sec = document.getElementById('about');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (sec && !reduce) {
  const cards = [...sec.querySelectorAll('.card')];
  const deck = sec.querySelector('.deck');
  const label = sec.querySelector('.about-progress b');
  const N = cards.length;
  const EXITS = N - 1;                 // the last card stays put
  const HOLD = 0.35;                   // short pause on the last card before the page moves on
  const T = EXITS + HOLD;              // pinned scroll distance, in screen heights
  sec.style.setProperty('--len', String(T + 1));
  sec.classList.add('js-pin');
  cards.forEach((c, i) => { c.style.zIndex = String(N - i); });

  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /* Resting pose of a card that sits d places down the deck */
  const stackPose = (d) => ({ y: d * 16, s: 1 - d * 0.045, rot: (d % 2 ? 1 : -1) * d * 0.8 });

  let shown = -1;
  function render(p) {
    const k = clamp(p * T, 0, EXITS);   // how many cards have left, continuous
    const off = -(window.innerWidth / 2 + deck.offsetWidth / 2 + 80);   // fully off the left edge

    cards.forEach((card, i) => {
      let x = 0, y, s, rot;
      if (k < i) {
        ({ y, s, rot } = stackPose(i - k));      // waiting underneath, easing up as cards above leave
      } else {
        const ex = easeInOut(clamp(k - i));      // leaving to the left
        x = off * ex; y = 0; s = 1; rot = -14 * ex;
      }
      card.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + s.toFixed(4) + ')';
    });

    const idx = Math.min(Math.floor(k + 0.5), N - 1);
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
