/**
 * The dashboard's widget board. Outside "Customise" every card looks exactly as it always has. In "Customise", cards
 * can be dragged into a new order, made wide or half width, hidden, and added back; each change shows at once and is
 * saved to the person's account (rolled back if saving fails). Every drag has a button alternative for keyboards.
 */
import { ArrowDown, ArrowUp, EyeOff, GripVertical, LayoutGrid, Maximize2, Minimize2, MoveUp, Plus, RotateCcw, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { isMockMode } from "../../api";
import { liveApi } from "../../liveApi";
import type { DashboardLayoutItem } from "../../types";

export interface BoardWidget {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Large spans the full width; medium takes half on wide screens. */
  size: "medium" | "large";
  /** Null when there is nothing to show for this person right now. */
  content: ReactNode | null;
}

type Size = "medium" | "large";
const ROW = 4;
const ROW_GAP = 16;
const storageKey = (scope: string) => `provider-ai-dashboard-layout:${scope}`;
const readLocal = (scope: string): DashboardLayoutItem[] | undefined => {
  try { const value = JSON.parse(localStorage.getItem(storageKey(scope)) ?? "null"); return Array.isArray(value) ? value : undefined; } catch { return undefined; }
};

/** A card kept outside the board (such as the set-up checklist) that can be brought back from "Add a widget". */
export interface BoardExtra { id: string; title: string; description: string; icon: LucideIcon; onAdd: () => void }

export function WidgetBoard({ widgets, defaults, saved, scope, customising, onDone, extras = [] }: {
  widgets: BoardWidget[];
  defaults: string[];
  saved?: DashboardLayoutItem[];
  /** Usually the organisation id, so each business keeps its own arrangement on this device too. */
  scope: string;
  customising: boolean;
  onDone: () => void;
  /** Cards outside the board that are hidden right now and can be added back. */
  extras?: BoardExtra[];
}) {
  const byId = useMemo(() => new Map(widgets.map((widget) => [widget.id, widget])), [widgets]);
  const [layout, setLayout] = useState<DashboardLayoutItem[]>(() => saved ?? readLocal(scope) ?? defaults.map((id) => ({ id })));
  const lastSaved = useRef(layout);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [landing, setLanding] = useState<{ id: string; side: "before" | "after" } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  // A layout saved on another device arrives with the dashboard data.
  const savedKey = saved ? JSON.stringify(saved) : "";
  useEffect(() => {
    if (!savedKey) return;
    const next = JSON.parse(savedKey) as DashboardLayoutItem[];
    lastSaved.current = next;
    setLayout((current) => (JSON.stringify(current) === savedKey ? current : next));
  }, [savedKey]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const commit = (next: DashboardLayoutItem[]) => {
    setLayout(next);
    setError("");
    localStorage.setItem(storageKey(scope), JSON.stringify(next));
    if (isMockMode) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      liveApi.saveDashboardLayout(next)
        .then((result) => { lastSaved.current = result.widgets; })
        .catch((problem: Error) => {
          setLayout(lastSaved.current);
          localStorage.setItem(storageKey(scope), JSON.stringify(lastSaved.current));
          setError(problem.message || "Your layout couldn’t be saved. It has been put back.");
        });
    }, 500);
  };

  const shown = layout.filter((item) => byId.has(item.id));
  const hidden = widgets.filter((widget) => !layout.some((item) => item.id === widget.id));
  const sizeOf = (item: DashboardLayoutItem): Size => (item.size === "large" || item.size === "medium" ? item.size : byId.get(item.id)!.size);

  // On wide screens half-width cards flow in two columns, masonry style: each keeps its own height and the next card
  // slots in under whichever column ends first, so a short card (onboarding, say) shares its column with the card
  // after it. Full-width cards start below both columns. A half-width card standing alone between full-width cards
  // (or at the start or end) has nothing to share with, so it stretches across instead.
  const rendered = shown.filter((item) => customising || byId.get(item.id)!.content !== null);
  const stretched = useMemo(() => {
    const lone = new Set<string>();
    let run: string[] = [];
    const close = () => { if (run.length === 1) lone.add(run[0]!); run = []; };
    for (const item of rendered) { if (sizeOf(item) === "large") close(); else run.push(item.id); }
    close();
    return lone;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(rendered.map((item) => [item.id, sizeOf(item)]))]);
  /** The next half-width card after `id` that could move up beside it. */
  const partnerFor = (id: string) => {
    const from = rendered.findIndex((item) => item.id === id);
    return rendered.slice(from + 1).find((item) => sizeOf(item) === "medium");
  };
  /** Pair up half-width cards, keeping everything else in order: each lone one pulls the next half-width card up. */
  const tidy = () => {
    const queue = rendered.map((item) => item.id);
    const order: string[] = [];
    const medium = (id: string) => sizeOf(layout.find((item) => item.id === id)!) === "medium";
    while (queue.length) {
      const id = queue.shift()!;
      order.push(id);
      if (!medium(id)) continue;
      const partner = queue.findIndex(medium);
      if (partner >= 0 && (partner === 0 || queue.slice(0, partner).some((other) => !medium(other)))) order.push(queue.splice(partner, 1)[0]!);
    }
    const rest = layout.filter((item) => !order.includes(item.id));
    commit([...order.map((id) => layout.find((item) => item.id === id)!), ...rest]);
  };
  const loneCount = [...stretched].filter((id) => partnerFor(id)).length;

  // Masonry: the grid has 4px rows and each card spans as many as its measured height needs (plus the 16px gap).
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1280px)");
    const change = () => setWide(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const [spans, setSpans] = useState<Record<string, number>>({});
  const nodes = useRef(new Map<Element, string>());
  const observer = useRef<ResizeObserver | null>(null);
  const refs = useRef(new Map<string, (node: HTMLDivElement | null) => void>());
  useEffect(() => {
    const resize = new ResizeObserver((entries) => setSpans((current) => {
      let next = current;
      for (const entry of entries) {
        const id = nodes.current.get(entry.target);
        if (!id) continue;
        const span = Math.max(1, Math.ceil((entry.target.getBoundingClientRect().height + ROW_GAP) / ROW));
        if (next[id] !== span) { if (next === current) next = { ...current }; next[id] = span; }
      }
      return next;
    }));
    observer.current = resize;
    nodes.current.forEach((_, node) => resize.observe(node));
    return () => resize.disconnect();
  }, []);
  const measure = (id: string) => {
    let ref = refs.current.get(id);
    if (!ref) {
      let current: HTMLDivElement | null = null;
      ref = (node) => {
        if (current) { observer.current?.unobserve(current); nodes.current.delete(current); }
        current = node;
        if (node) { nodes.current.set(node, id); observer.current?.observe(node); }
      };
      refs.current.set(id, ref);
    }
    return ref;
  };

  const move = (id: string, target: string, side: "before" | "after") => {
    if (id === target) return;
    const item = layout.find((entry) => entry.id === id);
    if (!item) return;
    const rest = layout.filter((entry) => entry.id !== id);
    const index = rest.findIndex((entry) => entry.id === target);
    rest.splice(index + (side === "after" ? 1 : 0), 0, item);
    commit(rest);
  };
  const step = (id: string, by: -1 | 1) => {
    const visible = shown.map((item) => item.id);
    const target = visible[visible.indexOf(id) + by];
    if (target) move(id, target, by < 0 ? "before" : "after");
  };
  const resize = (id: string) => commit(layout.map((item) => (item.id === id ? { ...item, size: sizeOf(item) === "large" ? "medium" : "large" } : item)));
  const hide = (id: string) => commit(layout.filter((item) => item.id !== id));
  const add = (id: string) => commit([...layout.filter((item) => item.id !== id), { id }]);
  const reset = () => commit(defaults.map((id) => ({ id })));

  const onDragOver = (event: DragEvent<HTMLDivElement>, id: string) => {
    if (!dragging || dragging === id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    // Cards flow top to bottom in columns, so the top half of a card means "before it" and the bottom half "after".
    const box = event.currentTarget.getBoundingClientRect();
    const side = event.clientY < box.top + box.height / 2 ? "before" : "after";
    if (landing?.id !== id || landing.side !== side) setLanding({ id, side });
  };
  const endDrag = () => { setDragging(null); setLanding(null); };

  return (
    <div className="grid gap-4">
      {customising && (
        <div className="sticky top-3 z-20 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa]/95 p-4 shadow-[0_18px_34px_-24px_rgba(124,47,18,.45)] backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[13.5px] leading-5 text-copy"><strong className="font-semibold text-ink">Customise your dashboard.</strong> Drag cards to rearrange them, make them wide or half width, or hide what you don’t need. Changes save as you go.</p>
            <span className="flex gap-2">
              {loneCount > 0 && <button onClick={tidy} className="secondary-button" title="Put half-width cards side by side so no row has a gap"><LayoutGrid size={15} />Tidy up</button>}
              <button onClick={reset} className="secondary-button"><RotateCcw size={15} />Reset</button>
              <button onClick={onDone} className="primary-button">Done</button>
            </span>
          </div>
          {hidden.length + extras.length > 0 && (
            <div className="mt-3 border-t border-[#e6eae8] pt-3">
              <p className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">Add a widget</p>
              <div className="flex flex-wrap gap-2">
                {extras.map((extra) => (
                  <button key={extra.id} onClick={extra.onAdd} title={extra.description} className="inline-flex items-center gap-1.5 rounded-full border border-[#dfe4e1] bg-white px-3 py-1.5 text-xs font-medium text-copy transition-all hover:-translate-y-px hover:border-[#cfd6d2] hover:text-ink">
                    <Plus size={13} className="text-brand-600" /><extra.icon size={13} className="text-muted" />{extra.title}
                  </button>
                ))}
                {hidden.map((widget) => (
                  <button key={widget.id} onClick={() => add(widget.id)} title={widget.description} className="inline-flex items-center gap-1.5 rounded-full border border-[#dfe4e1] bg-white px-3 py-1.5 text-xs font-medium text-copy transition-all hover:-translate-y-px hover:border-[#cfd6d2] hover:text-ink">
                    <Plus size={13} className="text-brand-600" /><widget.icon size={13} className="text-muted" />{widget.title}
                  </button>
                ))}
              </div>
            </div>
          )}
          {loneCount > 0 && <p className="m-0 mt-3 text-[12.5px] leading-5 text-muted">{loneCount === 1 ? "One half-width card is" : `${loneCount} half-width cards are`} stretched to fill a gap. Press <strong className="font-semibold text-copy">Tidy up</strong> to pair them side by side, or use <strong className="font-semibold text-copy">Fill gap</strong> on the card.</p>}
          {error && <p role="alert" className="m-0 mt-3 rounded-lg border border-danger/20 bg-danger/5 p-2.5 text-[12.5px] text-danger">{error}</p>}
        </div>
      )}

      {/* Utilities here are !important, so the masonry rows (4px, no row gap) are set by classes, not inline styles. */}
      <div data-masonry className="grid gap-x-4 gap-y-4 xl:grid-cols-2 xl:auto-rows-[4px] xl:gap-y-0">
        {shown.map((item, index) => {
          const widget = byId.get(item.id)!;
          const size = sizeOf(item);
          if (!customising && widget.content === null) return null;
          const fills = size === "medium" && stretched.has(item.id);
          const partner = fills ? partnerFor(item.id) : undefined;
          const target = landing?.id === item.id ? landing.side : null;
          return (
            <div
              key={item.id}
              draggable={customising}
              onDragStart={(event) => { setDragging(item.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.id); }}
              onDragOver={(event) => onDragOver(event, item.id)}
              onDrop={(event) => { event.preventDefault(); if (dragging && landing) move(dragging, landing.id, landing.side); endDrag(); }}
              onDragEnd={endDrag}
              style={wide ? { gridRowEnd: `span ${spans[item.id] ?? 1}`, paddingBottom: ROW_GAP } : undefined}
              className={`relative min-w-0 ${size === "large" || fills ? "xl:col-span-2" : ""} ${customising ? "cursor-grab rounded-[20px] outline-2 outline-offset-4 outline-dashed outline-brand-200 active:cursor-grabbing" : ""} ${dragging === item.id ? "opacity-40" : ""} transition-opacity`}
            >
              {target && <span aria-hidden className={`pointer-events-none absolute z-10 rounded-full bg-brand-500 ${`inset-x-0 h-1 ${target === "before" ? "-top-3" : "-bottom-3"}`}`} />}
              {customising && (
                <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-xl border border-line bg-white/95 p-1 shadow-[0_8px_18px_-10px_rgba(20,22,26,.35)] backdrop-blur">
                  <span className="grid size-8 place-items-center text-muted" aria-hidden><GripVertical size={16} /></span>
                  <span className="max-w-[160px] truncate px-1 text-[12px] font-medium text-copy">{widget.title}</span>
                  <button onClick={() => step(item.id, -1)} disabled={index === 0} aria-label={`Move ${widget.title} earlier`} className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-copy hover:bg-[#f4f7f5] disabled:opacity-30"><ArrowUp size={15} /></button>
                  <button onClick={() => step(item.id, 1)} disabled={index === shown.length - 1} aria-label={`Move ${widget.title} later`} className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-copy hover:bg-[#f4f7f5] disabled:opacity-30"><ArrowDown size={15} /></button>
                  <button onClick={() => resize(item.id)} aria-label={size === "large" ? `Make ${widget.title} half width` : `Make ${widget.title} full width`} title={size === "large" ? "Half width" : "Full width"} className="hidden size-8 place-items-center rounded-lg border-0 bg-transparent text-copy hover:bg-[#f4f7f5] xl:grid">{size === "large" ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
                  {partner && <button onClick={() => move(partner.id, item.id, "after")} title={`Move ${byId.get(partner.id)!.title} up beside this card`} className="hidden h-8 items-center gap-1 rounded-lg border-0 bg-transparent px-2 text-[12px] font-medium text-copy hover:bg-[#f4f7f5] xl:inline-flex"><MoveUp size={14} />Fill gap</button>}
                  <button onClick={() => hide(item.id)} aria-label={`Hide ${widget.title}`} title="Hide" className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-copy hover:bg-[#fbe6ea] hover:text-[#c44d63]"><EyeOff size={15} /></button>
                </div>
              )}
              <div ref={measure(item.id)} className={customising ? "pointer-events-none select-none" : ""}>
                {widget.content ?? (
                  <article className="grid min-h-[140px] place-content-center rounded-2xl border border-dashed border-line bg-white p-6 text-center">
                    <widget.icon className="mx-auto size-6 text-muted" />
                    <p className="m-0 mt-2 text-sm font-medium text-ink">{widget.title}</p>
                    <p className="m-0 mt-1 text-xs text-muted">Nothing to show right now. It appears when there is.</p>
                  </article>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
