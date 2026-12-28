import { createContext, useContext } from 'react';
import type { TxId } from '../../src/engine/types.ts';

// The app's own colours, light and dark. Colour means a person here too.
type Person = { text: string; hue: string };
export type Look = {
  bg: string; stage: string; surface: string; sunken: string; line: string; edge: string; ink: string; muted: string; bad: string; good: string;
  people: Record<TxId, Person>;
};

export const light: Look = {
  bg: '#e9e7e2', stage: '#f5f4f0', surface: '#ffffff', sunken: '#dedbd4', line: '#d0ccc3', edge: '#8a867b', ink: '#26251e', muted: '#535046',
  bad: '#b3261a', good: '#1b6b36',
  people: { T1: { text: '#1d4ed8', hue: '#2f6bff' }, T2: { text: '#8a4b00', hue: '#d47f00' }, T3: { text: '#0b6e62', hue: '#0e9282' }, T4: { text: '#a8195f', hue: '#dd3f85' } },
};
export const dark: Look = {
  bg: '#0a0d14', stage: '#10151f', surface: '#1a212e', sunken: '#070a10', line: '#2b3445', edge: '#6b7790', ink: '#e9edf3', muted: '#abb5c6',
  bad: '#ff8a80', good: '#62d492',
  people: { T1: { text: '#8ab6ff', hue: '#6ea3ff' }, T2: { text: '#ffc861', hue: '#f5b13d' }, T3: { text: '#5ed6c1', hue: '#3fc4ad' }, T4: { text: '#ff9dc4', hue: '#f56fa9' } },
};

const LookContext = createContext<Look>(light);
export const LookProvider = LookContext.Provider;
export const useLook = () => useContext(LookContext);
export const usePerson = (tx: TxId) => {
  const look = useLook(), { text, hue } = look.people[tx];
  return { text, hue, tint: `color-mix(in oklab, ${hue} 13%, ${look.surface})` };
};

export const SANS = 'Figtree, system-ui, sans-serif';
export const MONO = '"Geist Mono", ui-monospace, monospace';
