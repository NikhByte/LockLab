import { Check, Eye, Hourglass, Pencil, Undo2, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Wire, WireKind } from '../lib/scene.ts';
import { wirePath, type Path, type Rect } from '../lib/wirePath.ts';

type Drawn = Wire & Path & { stacked: boolean };

const ICON: Partial<Record<WireKind, LucideIcon>> = { look: Eye, change: Pencil, wait: Hourglass, stuck: Hourglass, final: Check, undone: Undo2 };
const LINE: Record<WireKind, string> = {
  idle: 'stroke-edge/65', look: 'stroke-hue', change: 'stroke-hue', hold: 'stroke-hue', wait: 'stroke-hue',
  stuck: 'stroke-bad', final: 'stroke-good', undone: 'stroke-bad',
};
const CHIP: Partial<Record<WireKind, string>> = {
  look: 'border-hue text-tx', change: 'border-hue text-tx', wait: 'border-hue text-tx',
  stuck: 'border-bad text-bad', final: 'border-good text-good', undone: 'border-bad text-bad',
};

// Cards are laid out by the browser, so ask where they ended up and draw between them.
function draw(box: HTMLElement, wires: Wire[]): Drawn[] {
  const origin = box.getBoundingClientRect();
  const rect = (spot: string): Rect | null => {
    const r = box.querySelector(`[data-spot="${CSS.escape(spot)}"]`)?.getBoundingClientRect();
    return r ? { left: r.left - origin.left, right: r.right - origin.left, top: r.top - origin.top, bottom: r.bottom - origin.top } : null;
  };
  const tops = [...box.querySelectorAll('[data-block]')].map((b) => b.getBoundingClientRect().top - origin.top);
  return wires.flatMap((w) => {
    const actor = rect(`tx ${w.tx}`);
    const cell = rect(`cell ${w.to}`) ?? rect(`head ${w.to}`);
    const block = box.querySelector(`[data-spot="${CSS.escape(`cell ${w.to}`)}"], [data-spot="${CSS.escape(`head ${w.to}`)}"]`)?.closest('[data-block]')?.getAttribute('data-block');
    const around = block ? rect(`block ${block}`) : null;
    if (!actor || !cell || !around) return [];
    const path = wirePath(actor, around, (cell.top + cell.bottom) / 2, origin.width, Math.min(...tops));
    return [{ ...w, ...path, stacked: actor.bottom <= around.top }];
  });
}

export function Wires({ wires, moment }: { wires: Wire[]; moment: string }) {
  const canvas = useRef<SVGSVGElement>(null);
  const [drawn, setDrawn] = useState<Drawn[]>([]);

  useLayoutEffect(() => {
    // the parent's own ref isn't set yet the first time this runs, so go through the canvas
    const el = canvas.current?.parentElement;
    if (!el) return;
    const redraw = () => setDrawn((old) => {
      const next = draw(el, wires);
      return JSON.stringify(old) === JSON.stringify(next) ? old : next;
    });
    redraw();
    const watcher = new ResizeObserver(redraw);
    for (const card of [el, ...el.querySelectorAll('[data-spot]')]) watcher.observe(card);   // fonts load late and move things
    return () => watcher.disconnect();
  }, [wires]);

  const busyLast = drawn.toSorted((a, b) => Number(a.kind !== 'idle') - Number(b.kind !== 'idle'));
  // two lines to neighbouring rows run so close that their labels would overlap, so keep the first
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const labels = drawn.filter((w, i) => w.label && !drawn.slice(0, i).some((o) => o.label && o.tx === w.tx && Math.abs(o.tag.y - w.tag.y) < 2.6 * rem));

  return (
    <>
      <svg ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        {busyLast.map((w) => (
          <path key={`${w.tx}${w.to}`} data-tx={w.tx} d={w.d} fill="none" className={LINE[w.kind]}
            strokeLinecap="round" style={{ strokeWidth: w.kind === 'idle' ? '0.11rem' : '0.19rem', strokeDasharray: w.label === 'Waiting' || w.kind === 'undone' ? '0.125rem 0.45rem' : undefined }} />
        ))}
      </svg>
      {labels.map((w) => {
        const Icon = ICON[w.kind]!;
        const towardsActor = w.kind === 'look' || w.kind === 'undone';
        // the chip slides in from where the value comes from
        const away = { '--dx': `${(w.from.x - w.tag.x) * (towardsActor ? -1 : 1)}px`, '--dy': `${(w.from.y - w.tag.y) * (towardsActor ? -1 : 1)}px` };
        const anchor = !w.stacked ? '-translate-1/2' : w.tag.x < 40 ? '-translate-y-1/2' : '-translate-x-full -translate-y-1/2';
        const x = w.stacked ? (w.tag.x < 40 ? 0 : w.tag.x + 10) : w.tag.x;
        return (
          <span key={`${moment}${w.tx}${w.to}`} data-wire-label data-tx={w.tx} style={{ left: x, top: w.tag.y }} className={`absolute z-10 ${anchor}`}>
            <span style={away as React.CSSProperties}
              className={`chip-in flex items-center gap-1 rounded-full border-2 bg-surface px-2 py-0.5 text-sm font-semibold whitespace-nowrap tabular-nums roomy:px-3 roomy:py-1 roomy:text-lg ${CHIP[w.kind] ?? ''}`}>
              <Icon className="size-3.5 roomy:size-5" aria-hidden="true" /> {w.label}
            </span>
          </span>
        );
      })}
    </>
  );
}
