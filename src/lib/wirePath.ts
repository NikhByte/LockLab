export type Rect = { left: number; top: number; right: number; bottom: number };
export type Path = { d: string; stacked: boolean; tag: { x: number; y: number }; from: { x: number; y: number } };

const mid = (a: number, b: number) => (a + b) / 2;

// A line from an actor to a row of data, in one of two shapes:
// side by side (wide screens) it is one soft curve,
// stacked (phones) it drops down along the edge and turns in, so it never runs behind the data.
// dataTop is where the first card starts. Labels go in the gap just above it.
export function wirePath(actor: Rect, block: Rect, y: number, width: number, dataTop = block.top): Path {
  const actorIsLeft = mid(actor.left, actor.right) < mid(block.left, block.right);

  const stacked = actor.bottom <= block.top && actor.right > block.left && actor.left < block.right;

  if (stacked) {
    const x = actorIsLeft ? 10 : width - 10;
    const edge = actorIsLeft ? block.left : block.right;
    const turn = actorIsLeft ? 10 : -10;
    return {
      stacked,
      d: `M${x} ${actor.bottom}V${y - 10}Q${x} ${y} ${x + turn} ${y}H${edge}`,
      tag: { x, y: dataTop - 22 },
      from: { x, y: actor.bottom },
    };
  }

  const x1 = actorIsLeft ? actor.right : actor.left;
  const x2 = actorIsLeft ? block.left : block.right;
  const y1 = mid(actor.top, actor.bottom);
  const bend = mid(x1, x2);
  return { stacked, d: `M${x1} ${y1}C${bend} ${y1} ${bend} ${y} ${x2} ${y}`, tag: { x: bend, y: mid(y1, y) }, from: { x: x1, y: y1 } };
}
