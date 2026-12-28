import { useCurrentFrame } from 'remotion';
import { useLook } from '../look';
import { ease } from '../motion';

// One dot for every possible timing. They fill in grey, then each one shows how it ended.
export function Dots({ endings, w, columns, from, revealFrom, revealLength = 34 }: { endings: boolean[]; w: number; columns: number; from: number; revealFrom: number; revealLength?: number }) {
  const frame = useCurrentFrame(), look = useLook();
  const cell = w / columns, size = cell * 0.72, last = endings.length - 1;
  return (
    <svg width={w} height={Math.ceil(endings.length / columns) * cell} style={{ display: 'block' }}>
      {endings.map((bad, i) => {
        const row = Math.floor(i / columns), column = i % columns;
        const here = ease(frame, from + (row + column) * 0.45, 9), shown = ease(frame, revealFrom + (i / last) * revealLength, 7);
        return (
          <g key={i} transform={`translate(${(column + 0.5) * cell} ${(row + 0.5) * cell}) scale(${here * (1 + Math.sin(shown * Math.PI) * 0.28)})`}>
            <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={size * 0.3} fill={look.line} />
            <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={size * 0.3} fill={bad ? look.bad : look.good} opacity={shown} />
          </g>
        );
      })}
    </svg>
  );
}

// How many are counted when the reveal has come this far
export const countAt = (endings: boolean[], share: number): number => endings.slice(0, Math.round(endings.length * share)).filter(Boolean).length;
