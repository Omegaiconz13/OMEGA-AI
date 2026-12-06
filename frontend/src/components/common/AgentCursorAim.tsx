import { useEffect } from "react";

/**
 * One pointer listener for the landing portrait. It writes a small offset to
 * the root as CSS variables; AgentMascot reads those variables in CSS. This
 * keeps the cursor effect off React's render path.
 *
 * Pointer-fine only (no fake movement on touch), and reduced-motion users get
 * the static portrait because this effect does not attach at all.
 */
export function AgentCursorAim() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia?.("(pointer: fine)");
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (reducedMotion?.matches) return;

    const root = document.documentElement;
    // Some browsers report the pointer as coarse until the first real mouse
    // move. Keep the listener attached and decide per event instead of
    // bailing out once at mount.
    let fine = finePointer?.matches ?? true;

    const write = (x: number, y: number) => {
      root.style.setProperty("--agent-look-x", `${x.toFixed(2)}px`);
      root.style.setProperty("--agent-look-y", `${y.toFixed(2)}px`);
      // Keep the perspective tilt subtle: the portrait should feel lit and
      // dimensional, not like a spinning card.
      root.style.setProperty("--agent-tilt-x", `${(-y * 0.55).toFixed(2)}deg`);
      root.style.setProperty("--agent-tilt-y", `${(x * 0.9).toFixed(2)}deg`);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!fine || event.pointerType === "touch") return;
      const x = (event.clientX / window.innerWidth - 0.5) * 6;
      const y = (event.clientY / window.innerHeight - 0.5) * 6;
      // Two style writes on the root per pointer event. The CSS transition
      // does the smoothing, and React never re-renders.
      write(x, y);
    };

    const reset = () => write(0, 0);

    const onFineChange = (event: MediaQueryListEvent) => {
      fine = event.matches;
      if (!fine) reset();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("blur", reset);
    document.documentElement.addEventListener("pointerleave", reset);
    finePointer?.addEventListener("change", onFineChange);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", reset);
      document.documentElement.removeEventListener("pointerleave", reset);
      finePointer?.removeEventListener("change", onFineChange);
      root.style.removeProperty("--agent-look-x");
      root.style.removeProperty("--agent-look-y");
      root.style.removeProperty("--agent-tilt-x");
      root.style.removeProperty("--agent-tilt-y");
    };
  }, []);

  return null;
}
