import type { TxId } from '../engine/types.ts';
import { castOf } from '../lib/cast.ts';
import { useLabStore } from '../store/useLabStore.ts';

export function TxTag({ id }: { id: TxId }) {
  const name = useLabStore((s) => castOf(s.scenario).actors[id].name);
  return <span data-tx={id} className="inline-block rounded-md bg-tint px-1.5 text-sm font-semibold whitespace-nowrap text-tx">{name}</span>;
}
