import { useEffect, type CSSProperties } from "react";

/**
 * The landing page's motion layer lives in index.css as plain classes, so the
 * page renders finished without JavaScript. This module only supplies the
 * parts CSS cannot do on its own.
 *
 * Three jobs:
 *  - flag the document as scripted before first paint, so revealed elements
 *    never flash in their hidden state for no-JS readers;
 *  - reveal each block as it enters the viewport;
 *  - feed the pointer position to the primary buttons' spotlight and to the
 *    lamp that follows the cursor across the page.
 *
 * Under prefers-reduced-motion nothing is observed and nothing animates: the
 * CSS is already at rest, so the page is simply finished.
 */

/** React needs the cast: custom properties are not part of CSSProperties. */
export const stagger = (index: number) => ({ "--i": index }) as CSSProperties;
export const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

if (typeof document !== "undefined") {
  document.documentElement.classList.add("js");
}

export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".landing");
    if (!root) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const el of targets) el.classList.add("is-in");
      return;
    }

    // Without IntersectionObserver (jsdom, very old browsers) there is nothing
    // to wait for: show the finished page rather than throwing.
    let observer: IntersectionObserver | null = null;

    if (typeof IntersectionObserver === "undefined") {
      for (const el of targets) el.classList.add("is-in");
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add("is-in");
            observer?.unobserve(entry.target);
          }
        },
        { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
      );

      for (const el of targets) observer.observe(el);
    }

    // The spotlight follows the pointer across whichever primary button it is
    // on. Coalesced to one write per frame, and mouse only: touch pointers have
    // no hover position worth tracking.
    let frame = 0;
    let pending: { el: HTMLElement; x: number; y: number } | null = null;

    const flush = () => {
      frame = 0;
      if (!pending) return;
      pending.el.style.setProperty("--mx", `${pending.x}px`);
      pending.el.style.setProperty("--my", `${pending.y}px`);
      pending = null;
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest<HTMLElement>(".landing-btn-convert");
      if (!button) return;
      const box = button.getBoundingClientRect();
      pending = { el: button, x: event.clientX - box.left, y: event.clientY - box.top };
      if (!frame) frame = window.requestAnimationFrame(flush);
    };

    root.addEventListener("pointermove", onMove, { passive: true });

    // The lamp: one fixed radial light that tracks the pointer in page space.
    // Written as a composited transform on the `.landing` root, so nothing
    // re-renders and nothing re-lays-out while the mouse moves. It stays
    // invisible until a real mouse is over the page, then fades out again when
    // the pointer leaves the window or the tab loses focus.
    let lightFrame = 0;
    let lightAt: { x: number; y: number } | null = null;

    const flushLight = () => {
      lightFrame = 0;
      if (!lightAt) return;
      root.style.setProperty("--lx", `${lightAt.x}px`);
      root.style.setProperty("--ly", `${lightAt.y}px`);
      lightAt = null;
    };

    const onLightMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      lightAt = { x: event.clientX, y: event.clientY };
      root.classList.add("is-pointer");
      if (!lightFrame) lightFrame = window.requestAnimationFrame(flushLight);
    };

    const dimLight = () => root.classList.remove("is-pointer");

    root.addEventListener("pointermove", onLightMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", dimLight);
    window.addEventListener("blur", dimLight);

    return () => {
      observer?.disconnect();
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointermove", onLightMove);
      document.documentElement.removeEventListener("pointerleave", dimLight);
      window.removeEventListener("blur", dimLight);
      root.classList.remove("is-pointer");
      if (frame) window.cancelAnimationFrame(frame);
      if (lightFrame) window.cancelAnimationFrame(lightFrame);
    };
  }, []);

  return null;
}
