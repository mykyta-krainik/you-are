# You Are: Boardroom noir

## The idea

"You are" is an unfinished sentence, and the player completes it by deciding. The mark is a pair of theatre masks, comedy and tragedy: the decisions that go well and the ones that go badly. It sits beside "You are" in Literata. The artwork is the client's (`src/shared/brand/you-are-brand-logo.webp`) and is used as drawn; `node scripts/icons.mjs` builds the favicon, the app icon and the Apple touch icon from it. On the story page the player's own decisions are the lit text: a brass wash sits behind them, like lamplight on a desk. That is the one bold element. Everything else stays quiet.

## Tokens

The tokens live in `src/app/styles/globals.css` and follow the system theme through `light-dark()`. Dark is the primary design. The theme (system, light, dark, kept in `localStorage` under `theme`) forces a scheme by setting `data-theme` on `<html>`; an inline script in `<head>` applies it before the first paint. Signed in, it is chosen in the account menu; on the login and register pages, where there is no account, the three-icon toggle stays in the header.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--page` | `#eef1ef` | `#0f1b21` | Page. Night teal, never neutral black. |
| `--surface` | `#ffffff` | `#16262d` | Inputs and the cards on other pages |
| `--line` | `#c5d0ce` | `#2a3e46` | Hairlines (decorative) |
| `--ink` | `#14262d` | `#dce5e3` | Text |
| `--muted` | `#4a5d62` | `#9db0b3` | Labels, footnotes, the decision input's rule |
| `--brass` | `#6f5210` | `#c9a24b` | The primary button fill (**Decide**, **New story**). Light uses a deep brass so white text passes. |
| `--brass-ink` | `#ffffff` | `#0f1b21` | Text on brass: white on light, night ink on dark |
| `--brass-off`, `--brass-off-ink` | `#9c8a5e`, `#ffffff` | `#7f6c3a`, `#0f1b21` | A disabled primary: the fill fades toward the page, the text keeps its colour |
| `--brass-wash` | `#c9a24b` at 32% | `#c9a24b` at 16% | Behind the player's decisions |
| `--lit-ink` | `#14262d` | `#f2e7c9` | The player's decisions on the wash |
| `--ring` | `#6f5210` | `#c9a24b` | The focus ring |
| `--gain`, `--loss` | `#2d6a4f`, `#a3392b` | `#7fb89a`, `#e0705f` | Ledger changes and errors |

WCAG contrast ratios, from `node scripts/contrast.mjs` (it reads the stylesheet and exits 1 on a miss):

| Pair | Light | Dark | Min |
| --- | --- | --- | --- |
| `--ink` on `--page`, body and narrative | 13.73 | 13.64 | 4.5 |
| `--ink` on `--surface`, input text | 15.61 | 12.13 | 4.5 |
| `--muted` on `--page`, labels and footnote | 6.09 | 7.75 | 4.5 |
| `--muted` on `--surface`, placeholders | 6.92 | 6.89 | 4.5 |
| `--lit-ink` on `--brass-wash`, the lit decision | 10.96 | 10.84 | 4.5 |
| `--brass-ink` on `--brass`, primary buttons | 7.27 | 7.30 | 4.5 |
| `--brass-off-ink` on `--brass-off`, a disabled primary (WCAG sets no minimum; 3 is our floor) | 3.38 | 3.43 | 3 |
| `--gain` on `--page`, ledger gains | 5.62 | 7.69 | 4.5 |
| `--loss` on `--page`, ledger losses and errors | 5.81 | 5.55 | 4.5 |
| `--ring` on `--page`, focus ring (non-text) | 6.39 | 7.30 | 3 |
| `--brass` on `--page`, the active theme mark (non-text) | 6.39 | 7.30 | 3 |
| `--input` on `--card`, input, Select and radio borders (non-text) | 6.92 | 6.89 | 3 |
| `--accent-foreground` on `--accent`, a highlighted Select option | 13.38 | 9.85 | 4.5 |
| `--ring` on `--card`, focus ring inside a card or the Select list (non-text) | 7.27 | 6.49 | 3 |
| `--gain` on `--card`, the Won badge | 6.39 | 6.84 | 4.5 |
| `--destructive` on `--card`, the Lost badge and at-risk scores | 6.61 | 4.93 | 4.5 |

## Type

- **Literata** (`src/app/styles/fonts.ts`, variable, with the `opsz` axis) is the narrator. It sets the wordmark, the headings at `opsz` 72, and the story text at 1.2rem with 1.68 line height in a 37.5rem column. That column holds about 65 characters a line.
- **Onest** is the player and the interface. It sets typed and lit decisions, ledger numbers with `tabular-nums`, labels, and buttons. It covers Cyrillic, including і ї є ґ, and Portuguese ã õ ç é ê, and it has tabular figures.
- Both faces load through `next/font` with the `latin`, `latin-ext`, and `cyrillic` subsets preloaded and `display: swap`.

## Layout

One centred column, whatever the window: `--page-width` (46rem) holds every page, `--page-narrow` (24rem) the login and register forms, and `--gutter` (1.5rem, 1rem on phones) sits inside both. The header is wider, `--header-width` (72rem): its rule runs edge to edge, and its logo and avatar sit nearer the window's edges than the column does. The story text keeps its own 37.5rem measure inside the column.

The header is the logo, the nav and, at the right, the avatar: the first letter of the email in a ring (there are no profile pictures). It opens the account menu: who is signed in, the theme, Log out. The nav link for the current page is ink with a 2px ink bar on the header's rule and `aria-current`; My stories stays marked on a story. Brass is not used for it: brass stays with the player's words, the primary action, the focus ring and the theme's active mark.

## The lit decision rule

Brass is for the player's words and the primary action only. The player's decision appears in the story under the brass wash, in Onest, the face it was typed in. When the player sends a decision, the wash sweeps across once. With `prefers-reduced-motion`, it appears without the sweep. The focus ring also uses brass, because the ring marks where the player acts, and so does the 2px bar under the active option of the theme toggle, a choice the player made. Links use ink with an underline, never brass.

## Deciding

The decision box is sticky: it stays at the foot of the screen on an opaque page-coloured bar with a 1px `--line` rule on top, no shadow, so the story is read above it and answered below it. It starts two rows high and grows with the text up to 40% of the screen, then scrolls inside. The question's row carries the **Rounds** menu at its right end: the opening and every round with the decision made in it, the newest marked **Current**. It appears once there is a second round to go to, and the row keeps its height before that. Choosing a round scrolls that turn in below the sticky ledger. Sending a decision scrolls to the bottom and the page follows the new text until the reader scrolls up; with `prefers-reduced-motion` it jumps instead of gliding. The finished story has no box and nothing sticky.

## Components

Controls are [shadcn/ui](https://ui.shadcn.com) components on Base UI, in `src/shared/ui` and exported from its `index.ts`. Tailwind v4 styles them, the header, the page layouts (`Page`, the one centred column, is in `shared/ui`) and the story view (the reading column, lit decisions, ledger strip, end screen); it scans all of `src`, and there is no preflight. The theme toggle (it follows `data-theme`), the tokens and the element defaults are hand-written CSS in `globals.css`, in the `base` and `app` cascade layers below Tailwind's `utilities`, so they cannot override a component. A layered rule can still fill a property a component leaves unset, so `globals.css` styles no bare control beyond the font reset.

shadcn's colour names map onto the tokens above, plus `loss` and `lit` (the player's words on the brass wash), and `blink` and `lit` are the story's two animations. Tailwind's palette, shadows and radii are cleared, so `bg-zinc-900` or `shadow-md` produce nothing.

| shadcn | Token |
| --- | --- |
| `background`, `foreground` | `--page`, `--ink` |
| `card`, `popover`, `secondary` | `--surface`, with `--ink` text |
| `primary`, `primary-foreground` | `--brass`, `--brass-ink` |
| `primary-off`, `primary-off-foreground` | `--brass-off`, `--brass-off-ink` |
| `muted` (a fill), `muted-foreground` | `--ink` at 6%, `--muted` |
| `accent`, `accent-foreground` (a highlighted option) | `--ink` at 8%, `--ink` |
| `destructive`, `gain` | `--loss`, `--gain` |
| `border`, `input`, `ring` | `--line`, `--muted`, `--ring` |
| `rounded-lg`, `rounded-sm` | `--radius` (22px), `--radius` less 0.5rem (an item inside a popup's 0.5rem padding) |

The `default` Button is the primary: the brass fill with white text in light and night ink in dark, faded when disabled. It is for the action that moves the story on (Decide, New story, Start the story); the rest are `outline`. A link that looks like a button takes `buttonVariants()` on the link itself, since Base UI's Button has no `asChild`. Radio dots and the chosen option are ink, not brass. One radius for every surface, `--radius`: 22px, half the 44px control height. Buttons, text fields and the select are pills at that height, and the textarea, cards, popups and the chosen-leader box share the same corner; items inside a popup are concentric with it. Controls pad 20px at the sides so text clears the curve. The leader's portrait frame is the one smaller corner, because a 22px corner would turn a 56px portrait into an oval. Cards frame the stories list and the leader candidates, never the story page. The decision box is the Textarea's `ruled` variant. `cn` joins classes without merging them, so a component's variants never set what its base sets.

Not shadcn: the narrative, the lit decisions, the ledger strip, the wordmark and header layout, the end screen layout, and the signed-out theme toggle. The toggle stays three native radios. ToggleGroup is a set of pressed buttons, not radios, and its state comes from React, so the brass mark would flash before hydration.

## What to avoid

- Cards around story turns, shadows, gradients, and glows
- All-caps labels, letter-spaced eyebrows, and middle-dot meta strings ("A · B")
- "→" in links and buttons
- A single accented word in a heading
- Colour as the only signal: ledger changes always carry a sign, and screen readers hear "Cash 51, up 5"
- Brass on anything the player did not write or cannot press
