"use client";

import { useEffect, useRef, useState } from "react";
import { SECTION_FULL_WIDTH, SECTION_SIZE_LIMITS, sectionSizeDefaults, sectionTypes, type HomeSection, type SiteConfig } from "@/config/site";
import { btn, input } from "../ui";

/** The preview stands for a desktop screen this wide; full width fills it. */
const SCREEN = 1600;
const SNAP = 10;
/** Rough heights for sections that grow with their content (only for drawing them). */
const AUTO_HEIGHT: Partial<Record<HomeSection["type"], number>> = { newIn: 560, sale: 520, bestsellers: 520, featured: 520, recentlyViewed: 460 };

type Patch = Partial<Pick<HomeSection, "width" | "height" | "spaceAbove">>;
const label = (t: HomeSection["type"]) => sectionTypes.find((x) => x.type === t)?.label ?? t;
const snap = (n: number) => Math.round(n / SNAP) * SNAP;
const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, n));

/** The size the shop uses: the owner's value, or the section's normal one. */
export function effectiveSize(s: HomeSection) {
  const d = sectionSizeDefaults[s.type];
  return {
    width: s.width > 0 ? s.width : d.width,
    height: d.height === null ? null : s.height > 0 ? s.height : d.height,
    spaceAbove: s.spaceAbove >= 0 ? s.spaceAbove : d.spaceAbove,
  };
}

const widthText = (w: number) => (w >= SECTION_FULL_WIDTH ? "Full width" : `${w}px wide`);

/**
 * A scaled-down desktop page with one box per visible section. Drag a box's left or right
 * edge for its width, its bottom edge for its height, its top edge for the space above it.
 * Handles also work with the arrow keys (Shift = bigger steps); double-click resets.
 */
/** Preview scale: the box's width stands for a SCREEN-wide desktop. */
function useScale() {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / SCREEN));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { box, scale };
}

export function LayoutPreview({ draft, setSection, onOpen }: { draft: SiteConfig; setSection: (id: string, patch: Patch) => void; onOpen: (id: string) => void }) {
  const { box, scale } = useScale();
  const shown = draft.homepage.filter((s) => s.enabled);

  return (
    <div>
      <p className="-mt-2 mb-3 text-[15px] text-ink/70">
        A small desktop view of the home page. Drag a section&apos;s <strong>left or right edge</strong> to make it wider or narrower, its <strong>bottom edge</strong> to
        make it taller or shorter, and its <strong>top edge</strong> for the space above it. Double-click an edge to go back to normal. Phones get the same layout, scaled
        down to fit.
      </p>
      {/* The side gutter keeps full-width sections' edge handles inside the box, easy to grab. */}
      <div className="max-h-[75vh] overflow-y-auto overflow-x-hidden rounded-2xl border-2 border-line bg-surface px-4 pb-6" style={{ touchAction: "pan-y" }}>
        <div ref={box}>
          {shown.map((s) => (
            <SectionBox key={s.id} s={s} draft={draft} scale={scale} set={(p) => setSection(s.id, p)} onOpen={() => onOpen(s.id)} />
          ))}
          {!shown.length ? <p className="p-6 text-center text-ink/60">No sections are switched on.</p> : null}
        </div>
      </div>
    </div>
  );
}

/**
 * One section drawn at desktop proportions with drag handles on its edges, around your own
 * preview (e.g. the hero slide being edited). Same handles as the layout preview.
 */
export function SectionResizer({ s, set, children }: { s: HomeSection; set: (p: Patch) => void; children: React.ReactNode }) {
  const { box, scale } = useScale();
  return (
    <div className="overflow-hidden rounded-xl border-2 border-line bg-surface px-4 pb-4" style={{ touchAction: "pan-y" }}>
      <div ref={box}>
        <SectionBox s={s} scale={scale} set={set}>
          {children}
        </SectionBox>
      </div>
    </div>
  );
}

function SectionBox({
  s,
  draft,
  scale,
  set,
  onOpen,
  children,
}: {
  s: HomeSection;
  draft?: SiteConfig;
  scale: number;
  set: (p: Patch) => void;
  onOpen?: () => void;
  children?: React.ReactNode;
}) {
  const d = sectionSizeDefaults[s.type];
  const size = effectiveSize(s);
  const [live, setLive] = useState<string | null>(null);
  const w = Math.min(size.width, SCREEN);
  const h = size.height ?? AUTO_HEIGHT[s.type] ?? 400;
  const photo = !draft ? null : s.type === "hero" ? draft.hero.slides[0]?.image : s.type === "banner" ? s.image : null;

  /** Pointer drag on one handle: works out the new value from how far the pointer moved. */
  const drag = (e: React.PointerEvent, compute: (dx: number, dy: number) => Patch) => {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const move = (ev: PointerEvent) => {
      const p = compute((ev.clientX - x0) / scale, (ev.clientY - y0) / scale);
      set(p);
      setLive(describe(p));
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setLive(null);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const describe = (p: Patch) =>
    p.width !== undefined ? widthText(p.width || d.width) : p.height !== undefined ? `${p.height || d.height}px tall` : `${p.spaceAbove}px above`;

  const toWidth = (px: number): Patch => {
    const v = clamp(snap(px), [SECTION_SIZE_LIMITS.width[0], SCREEN]);
    return { width: v >= SCREEN ? SECTION_FULL_WIDTH : v };
  };
  const toHeight = (px: number): Patch => ({ height: clamp(snap(px), SECTION_SIZE_LIMITS.height) });
  const toSpace = (px: number): Patch => ({ spaceAbove: clamp(snap(px), SECTION_SIZE_LIMITS.spaceAbove) });

  const keys = (e: React.KeyboardEvent, axis: "x" | "y", fn: (delta: number) => Patch) => {
    const step = e.shiftKey ? 50 : SNAP;
    const k = e.key;
    const delta = axis === "x" ? (k === "ArrowRight" ? step : k === "ArrowLeft" ? -step : 0) : k === "ArrowDown" ? step : k === "ArrowUp" ? -step : 0;
    if (!delta) return;
    e.preventDefault();
    set(fn(delta));
  };

  const name = s.title || label(s.type);
  const handle = "absolute z-10 flex items-center justify-center bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-brand";
  const grip = "rounded-full bg-ink/70 group-hover:bg-ink";

  return (
    <div style={{ paddingTop: Math.max(size.spaceAbove * scale, 6) }} className="relative">
      {/* top edge: space above */}
      <button
        type="button"
        aria-label={`${name}: space above, ${size.spaceAbove}px. Drag or use the up and down arrow keys.`}
        title="Drag to change the space above"
        className={`${handle} group left-1/2 top-0 h-3 w-24 -translate-x-1/2 cursor-ns-resize`}
        style={{ top: Math.max(size.spaceAbove * scale, 6) - 7 }}
        onPointerDown={(e) => drag(e, (_dx, dy) => toSpace(size.spaceAbove + dy))}
        onKeyDown={(e) => keys(e, "y", (dl) => toSpace(size.spaceAbove - dl))}
        onDoubleClick={() => set({ spaceAbove: -1 })}
      >
        <span className={`h-1 w-10 ${grip}`} />
      </button>

      <div
        className="relative mx-auto border-2 border-dashed border-ink/25 bg-white"
        style={{ width: w * scale, height: h * scale, minHeight: 34 }}
      >
        {children ? <div className="absolute inset-0 overflow-hidden">{children}</div> : null}
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- small preview of the section's photo
          <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
        ) : null}
        {(() => {
          const info = (
            <>
              {name}
              <span className="block font-normal text-ink/60">
                {live ?? `${widthText(size.width)}${size.height !== null ? ` · ${size.height}px tall` : " · height follows the products"}`}
              </span>
            </>
          );
          const cls = "relative m-1.5 rounded-lg bg-white/90 px-2 py-0.5 text-left text-xs font-semibold text-ink shadow-sm";
          return onOpen ? (
            <button type="button" onClick={onOpen} className={`${cls} hover:underline`}>
              {info}
            </button>
          ) : (
            <p className={cls} aria-live="polite">
              {info}
            </p>
          );
        })()}

        {/* left and right edges: width (both sides move together) */}
        {(["left", "right"] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-label={`${name}: width, ${widthText(size.width)}. Drag or use the left and right arrow keys.`}
            title="Drag to change the width"
            className={`${handle} group top-1/2 h-12 w-3 -translate-y-1/2 cursor-ew-resize ${side === "left" ? "-left-2" : "-right-2"}`}
            onPointerDown={(e) => drag(e, (dx) => toWidth(Math.min(size.width, SCREEN) + (side === "right" ? dx : -dx) * 2))}
            onKeyDown={(e) => keys(e, "x", (dl) => toWidth(Math.min(size.width, SCREEN) + (side === "right" ? dl : -dl) * 2))}
            onDoubleClick={() => set({ width: 0 })}
          >
            <span className={`h-8 w-1 ${grip}`} />
          </button>
        ))}

        {/* bottom edge: height (sections that grow with their products have none) */}
        {size.height !== null ? (
          <button
            type="button"
            aria-label={`${name}: ${d.heightLabel?.toLowerCase() ?? "height"}, ${size.height}px. Drag or use the up and down arrow keys.`}
            title="Drag to change the height"
            className={`${handle} group -bottom-2 left-1/2 h-3 w-24 -translate-x-1/2 cursor-ns-resize`}
            onPointerDown={(e) => drag(e, (_dx, dy) => toHeight((size.height ?? 0) + dy))}
            onKeyDown={(e) => keys(e, "y", (dl) => toHeight((size.height ?? 0) + dl))}
            onDoubleClick={() => set({ height: 0 })}
          >
            <span className={`h-1 w-10 ${grip}`} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Number fields for one section's size (same values as the drag handles). */
export function SizeFields({ s, set }: { s: HomeSection; set: (p: Patch) => void }) {
  const d = sectionSizeDefaults[s.type];
  const size = effectiveSize(s);
  const full = size.width >= SECTION_FULL_WIDTH;
  const changed = s.width > 0 || s.height > 0 || s.spaceAbove >= 0;
  return (
    <fieldset className="rounded-2xl border-2 border-line p-3 sm:p-4">
      <legend className="px-1 text-sm font-semibold">Size</legend>
      <p className="mb-3 text-sm text-ink/60">Or drag the edges in the layout preview above. Sizes are for desktop; phones scale them down.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`${s.id}-w`} className="mb-1 block text-sm font-semibold">
            Width (px)
          </label>
          <NumInput
            id={`${s.id}-w`}
            value={size.width}
            disabled={full}
            placeholder={full ? "Full width" : undefined}
            onCommit={(n) => set({ width: clamp(n, [SECTION_SIZE_LIMITS.width[0], SECTION_FULL_WIDTH]) })}
          />
          <label className="mt-1.5 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={full} onChange={(e) => set({ width: e.target.checked ? SECTION_FULL_WIDTH : d.width >= SECTION_FULL_WIDTH ? 1440 : d.width })} className="h-4 w-4 accent-ink" />
            Full width (edge to edge)
          </label>
        </div>
        {size.height !== null ? (
          <div>
            <label htmlFor={`${s.id}-h`} className="mb-1 block text-sm font-semibold">
              {d.heightLabel ?? "Height"} (px)
            </label>
            <NumInput id={`${s.id}-h`} value={size.height} onCommit={(n) => set({ height: clamp(n, SECTION_SIZE_LIMITS.height) })} />
          </div>
        ) : (
          <p className="self-center text-sm text-ink/60">Height follows the number of products.</p>
        )}
        <div>
          <label htmlFor={`${s.id}-g`} className="mb-1 block text-sm font-semibold">
            Space above (px)
          </label>
          <NumInput id={`${s.id}-g`} value={size.spaceAbove} onCommit={(n) => set({ spaceAbove: clamp(n, SECTION_SIZE_LIMITS.spaceAbove) })} />
        </div>
      </div>
      {changed ? (
        <button type="button" onClick={() => set({ width: 0, height: 0, spaceAbove: -1 })} className={`${btn.small} mt-3`}>
          Back to normal size
        </button>
      ) : null}
    </fieldset>
  );
}

/** A number box that keeps what's typed and applies it (within limits) on Enter or leaving the box. */
function NumInput({ id, value, onCommit, disabled, placeholder }: { id: string; value: number; onCommit: (n: number) => void; disabled?: boolean; placeholder?: string }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const n = Number(text);
    if (text.trim() !== "" && Number.isFinite(n)) onCommit(Math.round(n));
    setText(null);
  };
  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      step={SNAP}
      disabled={disabled}
      placeholder={placeholder}
      value={disabled ? "" : (text ?? String(value))}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
      className={input}
    />
  );
}
