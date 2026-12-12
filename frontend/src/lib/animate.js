// Small, dependency-free progressive-enhancement helpers for the marketing
// surface. Everything degrades: if motion is reduced or JS fails, content is
// still fully readable (see the failsafe animation in base.css).
import { onMounted, onUnmounted } from "vue";

const reduceMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Flags `[data-reveal]` elements with `.is-in` once they are on screen.
 * `data-delay` (ms) staggers them in reading order. Elements already inside the
 * first screen are revealed on the first frame, so above-the-fold copy never
 * waits for a scroll event; everything else is watched with an observer.
 */
export function useReveal(rootSelector = null) {
  let observer = null;
  let live = true;

  onMounted(() => {
    const scope = rootSelector ? document.querySelector(rootSelector) : document;
    const targets = scope ? [...scope.querySelectorAll("[data-reveal]")] : [];
    if (!targets.length) return;

    const settle = (el) => {
      const delay = Number(el.dataset.delay || 0);
      if (!delay) el.classList.add("is-in");
      else window.setTimeout(() => live && el.classList.add("is-in"), delay);
    };

    if (reduceMotion() || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-in"));
      return;
    }

    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          settle(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -4% 0px", threshold: 0.01 }
    );

    const vh = window.innerHeight || 800;
    const inFirstScreen = (el) => {
      const box = el.getBoundingClientRect();
      return box.top < vh * 0.92 && box.bottom > 0;
    };

    targets.forEach((el) => {
      if (inFirstScreen(el)) settle(el);
      else observer.observe(el);
    });

    // Layout can shift while fonts and on-chain rows settle; re-check once.
    window.setTimeout(() => {
      if (!live) return;
      targets.forEach((el) => {
        if (!el.classList.contains("is-in") && inFirstScreen(el)) {
          settle(el);
          observer.unobserve(el);
        }
      });
    }, 260);
  });

  onUnmounted(() => {
    live = false;
    observer?.disconnect();
  });
}

/**
 * Publishes `--scroll` (0..1 progress of the page) and `--lift` (px travelled)
 * on the root element so CSS can scrub transforms without a JS ticker.
 */
export function useScrollScrub() {
  let handler = null;

  onMounted(() => {
    if (reduceMotion()) return;
    let queued = false;
    handler = () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const top = window.scrollY || 0;
        document.documentElement.style.setProperty("--scroll", (top / max).toFixed(4));
        document.documentElement.style.setProperty("--lift", `${Math.min(top, 2000)}px`);
      });
    };
    handler();
    window.addEventListener("scroll", handler, { passive: true });
    window.addEventListener("resize", handler);
  });

  onUnmounted(() => {
    if (!handler) return;
    window.removeEventListener("scroll", handler);
    window.removeEventListener("resize", handler);
  });
}

/** Counts `[data-count]` up from 0 once it is revealed. */
export function useCountUp(rootSelector) {
  let observer = null;

  onMounted(() => {
    const scope = document.querySelector(rootSelector);
    const targets = scope ? [...scope.querySelectorAll("[data-count]")] : [];
    if (!targets.length) return;

    const run = (el) => {
      const target = Number(el.dataset.count || 0);
      const pad = el.dataset.pad === "true";
      const render = (value) => {
        el.textContent = pad ? String(value).padStart(2, "0") : String(value);
      };
      if (reduceMotion()) {
        render(target);
        return;
      }
      const start = performance.now();
      const duration = 900;
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        render(Math.round(target * (1 - Math.pow(1 - t, 3))));
        if (t < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    };

    if (!("IntersectionObserver" in window)) {
      targets.forEach(run);
      return;
    }

    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          run(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.4 }
    );
    targets.forEach((el) => observer.observe(el));
  });

  onUnmounted(() => observer?.disconnect());
}
