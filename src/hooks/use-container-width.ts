import { useEffect, useRef, useState } from "react";

/**
 * Measures the element's own width with a ResizeObserver instead of the viewport,
 * so layouts still switch to their wide form inside a narrow preview frame.
 * The observer is re-attached after every render so late-mounted nodes are caught.
 */
export function useContainerWidth<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (w: number) => setWidth((prev) => (Math.abs(prev - w) < 1 ? prev : w));
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) apply(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  return {
    ref,
    width,
    /** ≥ 1024px of real container space. */
    wide: width >= 1024,
    /** ≥ 720px of real container space. */
    mid: width >= 720,
    /** ≥ 520px of real container space. */
    narrow: width < 520,
  };
}

/** Picks a class string from measured container width. */
export function widthClass(
  width: number,
  map: { base: string; mid?: string; wide?: string },
) {
  if (width >= 1024 && map.wide) return `${map.base} ${map.wide}`;
  if (width >= 720 && map.mid) return `${map.base} ${map.mid}`;
  return map.base;
}
