#!/usr/bin/env node
// WCAG contrast of the colour tokens in src/app/styles/globals.css, in both themes.
//   node scripts/contrast.mjs
// Reads each `--token: light-dark(light, dark)` (or a single colour, `var(--other)`, or
// `color-mix(in srgb, var(--other) N%, transparent)`) from the stylesheet, so shadcn/ui's tokens are
// checked through what they map to. Blends translucent colours over what they sit on and prints a
// Markdown table. Exits 1 if a pair misses its minimum.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/app/styles/globals.css', import.meta.url), 'utf8');

/** Splits on commas outside parentheses. */
function splitArgs(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (text[i] === ',' && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

function parseColour(text) {
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const n = Number.parseInt(hex[1], 16);
    return { rgb: [n >> 16, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(text);
  if (rgb) return { rgb: rgb.slice(1, 4).map(Number), alpha: rgb[4] === undefined ? 1 : Number(rgb[4]) };
  return null;
}

const declared = {};
for (const [, name, value] of css.matchAll(/--([a-z-]+):\s*([^;]+);/g)) declared[name] ??= value.trim();

/** The colour a token holds in one theme (0 light, 1 dark), following var() and color-mix() to brand values. */
function resolve(value, theme) {
  if (value === undefined) return null;
  const pair = /^light-dark\((.*)\)$/.exec(value);
  if (pair) return resolve(splitArgs(pair[1])[theme], theme);
  const alias = /^var\(--([a-z-]+)\)$/.exec(value);
  if (alias) return resolve(declared[alias[1]], theme);
  const mix = /^color-mix\(in srgb, var\(--([a-z-]+)\) ([\d.]+)%, transparent\)$/.exec(value);
  if (mix) {
    const base = resolve(declared[mix[1]], theme);
    return base && { rgb: base.rgb, alpha: base.alpha * (Number(mix[2]) / 100) };
  }
  return parseColour(value);
}

const themes = { light: {}, dark: {} };
for (const [name, value] of Object.entries(declared)) {
  const parsed = [resolve(value, 0), resolve(value, 1)];
  if (parsed.includes(null)) continue;
  [themes.light[name], themes.dark[name]] = parsed;
}

function over(top, base) {
  return top.rgb.map((channel, i) => channel * top.alpha + base[i] * (1 - top.alpha));
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, where it appears, minimum, what the background sits on (default the page)].
// Brand tokens first; then shadcn/ui's, as the components in src/shared/ui use them.
const PAIRS = [
  ['ink', 'page', 'Body and narrative text', 4.5],
  ['ink', 'surface', 'Text on inputs', 4.5],
  ['muted', 'page', 'Labels, footnote, counter, input rule', 4.5],
  ['muted', 'surface', 'Placeholder text', 4.5],
  ['lit-ink', 'brass-wash', 'The lit decision', 4.5],
  ['brass-ink', 'brass', 'Primary buttons: Decide, New story, Start the story', 4.5],
  // WCAG sets no minimum for disabled controls; 3 is our floor so the label stays readable.
  ['brass-off-ink', 'brass-off', 'Disabled primary button', 3],
  ['gain', 'page', 'Ledger gain (+n)', 4.5],
  ['loss', 'page', 'Ledger loss and errors (−n)', 4.5],
  ['ring', 'page', 'Focus ring (non-text)', 3],
  ['brass', 'page', 'Active theme mark (non-text)', 3],
  ['primary-foreground', 'primary', 'Button, default variant', 4.5],
  ['input', 'card', 'Input, Select and radio borders (non-text)', 3],
  ['accent-foreground', 'accent', 'Highlighted Select option', 4.5, 'popover'],
  ['ring', 'card', 'Focus ring inside a card or popover (non-text)', 3],
  ['gain', 'card', 'Won badge on a story card', 4.5],
  ['destructive', 'card', 'Lost badge and at-risk scores on a story card', 4.5],
];

const rows = [];
let failed = false;
for (const [fg, bg, where, min, under = 'page'] of PAIRS) {
  const cells = ['light', 'dark'].map((theme) => {
    const tokens = themes[theme];
    const back = over(tokens[bg], over(tokens[under], tokens.page.rgb));
    const value = ratio(over(tokens[fg], back), back);
    if (value < min) failed = true;
    return `${value.toFixed(2)}${value < min ? ' FAIL' : ''}`;
  });
  rows.push(`| \`--${fg}\` on \`--${bg}\` | ${where} | ${cells[0]} | ${cells[1]} | ${min} |`);
}

console.log('| Pair | Used for | Light | Dark | Min |');
console.log('| --- | --- | --- | --- | --- |');
console.log(rows.join('\n'));
process.exitCode = failed ? 1 : 0;
