export type FlyTarget = "favorites" | "cart";

const DURATION = 820;

function visibleTarget(kind: FlyTarget): HTMLElement | null {
  const targets = Array.from(
    document.querySelectorAll<HTMLElement>(`[data-fly-target="${kind}"]`),
  );
  const usable = targets.filter((target) => {
    const rect = target.getBoundingClientRect();
    const style = window.getComputedStyle(target);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth
    );
  });
  if (!usable.length) return null;
  // Desktop uses the top navbar target; mobile uses the bottom bar target.
  // Picking by layout (not just DOM order) prevents flying to a hidden twin.
  const preferBottom = window.innerWidth <= 900;
  return (
    usable.find((target) =>
      preferBottom
        ? Boolean(target.closest(".mobile-bottom"))
        : !target.closest(".mobile-bottom"),
    ) || usable[0]
  );
}

function pulseTarget(target: HTMLElement | null) {
  if (!target) return;
  const badge = target.querySelector<HTMLElement>(".cart-count");
  for (const el of [target, badge]) {
    if (!el) continue;
    el.classList.remove(el === target ? "fly-target-ring" : "fly-target-pulse");
    void el.offsetWidth;
    el.classList.add(el === target ? "fly-target-ring" : "fly-target-pulse");
    window.setTimeout(
      () => el.classList.remove(el === target ? "fly-target-ring" : "fly-target-pulse"),
      620,
    );
  }
}

/**
 * Fly a heart or product thumbnail from the clicked control to the visible
 * favorites/cart action. Transform/opacity only, one temporary element.
 * The owner explicitly wants this feedback visible on desktop too. Windows
 * "Animation effects off" exposes prefers-reduced-motion and previously
 * cancelled the flight silently, leaving only an easy-to-miss ring. Reduced
 * motion therefore gets a shorter, calmer flight (no lift/pop), never a
 * silent no-op. Returns the animation duration.
 */
export function flyToTarget({
  kind,
  source,
  imageSrc,
}: {
  kind: FlyTarget;
  source: HTMLElement | null;
  imageSrc?: string;
}): number {
  if (typeof window === "undefined" || !source) return 0;
  const target = visibleTarget(kind);
  if (!target) return 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = reducedMotion ? 520 : DURATION;

  const sourceRect = source.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  if (!sourceRect.width || !targetRect.width) return 0;

  const size = kind === "cart" && imageSrc ? 64 : 42;
  const startX = sourceRect.left + sourceRect.width / 2 - size / 2;
  const startY = sourceRect.top + sourceRect.height / 2 - size / 2;
  const endX = targetRect.left + targetRect.width / 2 - size / 2;
  const endY = targetRect.top + targetRect.height / 2 - size / 2;
  const dx = endX - startX;
  const dy = endY - startY;
  const lift = reducedMotion ? 0 : Math.min(120, Math.max(48, Math.abs(dx) * 0.16));

  const flyer = document.createElement("div");
  flyer.className = `fly-to-target fly-to-${kind}`;
  flyer.setAttribute("aria-hidden", "true");
  flyer.style.width = `${size}px`;
  flyer.style.height = `${size}px`;
  flyer.style.left = `${startX}px`;
  flyer.style.top = `${startY}px`;
  // Critical geometry inline: global reduced-motion CSS cannot hide it.
  flyer.style.position = "fixed";
  flyer.style.zIndex = "9999";
  flyer.style.pointerEvents = "none";
  flyer.style.opacity = "1";

  if (kind === "cart" && imageSrc) {
    const img = document.createElement("img");
    img.src = imageSrc;
    img.alt = "";
    flyer.appendChild(img);
  } else {
    flyer.innerHTML =
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5 4.7 13.2a4.9 4.9 0 0 1 0-7 4.8 4.8 0 0 1 6.8 0l.5.6.5-.6a4.8 4.8 0 0 1 6.8 0 4.9 4.9 0 0 1 0 7Z"/></svg>';
  }

  document.body.appendChild(flyer);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    flyer.remove();
  };

  try {
    const animation = flyer.animate(
      [
        { transform: "translate3d(0,0,0) scale(1)", opacity: 1 },
        {
          transform: `translate3d(${dx * 0.45}px, ${dy * 0.45 - lift}px, 0) scale(0.92)`,
          opacity: 1,
          offset: 0.48,
        },
        {
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.4)`,
          opacity: 0.9,
          offset: 0.92,
        },
        {
          transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.3)`,
          opacity: 0,
        },
      ],
      { duration, easing: reducedMotion ? "ease-out" : "cubic-bezier(.22,.75,.28,1)", fill: "forwards" },
    );
    animation.finished
      .then(() => {
        cleanup();
        pulseTarget(target);
      })
      .catch(cleanup);
  } catch {
    cleanup();
    pulseTarget(target);
    return 0;
  }

  window.setTimeout(cleanup, duration + 140);
  return duration;
}

export function popElement(element: HTMLElement | null) {
  if (!element) return;
  element.classList.remove("fav-pop");
  void element.offsetWidth;
  element.classList.add("fav-pop");
  window.setTimeout(() => element.classList.remove("fav-pop"), 460);
}
