import { createElement } from 'react';
import { iconFor } from '../../lib/compile.ts';
import type { Thing } from '../../lib/mine.ts';

// The picture's icon for a piece of data, guessed from its name.
export const ThingIcon = ({ thing, className }: { thing: Thing; className: string }) =>
  createElement(iconFor(thing), { className, 'aria-hidden': true });
