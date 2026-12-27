import type { TxId } from '../engine/types.ts';

export function TxTag({ id }: { id: TxId }) {
  return (
    <span data-tx={id} className="inline-block rounded bg-tx/15 px-1.5 font-mono text-xs/5 font-semibold text-tx">
      {id}
    </span>
  );
}
