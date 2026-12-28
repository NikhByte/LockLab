import { loadFont } from '@remotion/fonts';
import { staticFile } from 'remotion';

// The app's two typefaces. The second file of each holds the rupee sign.
const EXTRA = 'U+100-24F, U+20A0-20C0';
const files = [
  ['Figtree', 'figtree-latin-wght-normal.woff2', undefined], ['Figtree', 'figtree-latin-ext-wght-normal.woff2', EXTRA],
  ['Geist Mono', 'geist-mono-latin-wght-normal.woff2', undefined], ['Geist Mono', 'geist-mono-latin-ext-wght-normal.woff2', EXTRA],
] as const;
for (const [family, file, unicodeRange] of files) {
  void loadFont({ family, url: staticFile(`fonts/${file}`), weight: '300 900', ...(unicodeRange && { unicodeRange }) });
}
