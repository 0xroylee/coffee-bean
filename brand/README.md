# Coffee Bean brand kit

Open [index.html](index.html) in a browser for the full kit with every asset on one page. This file is the short version.

<img src="mascot/poses/hello.svg" alt="Bean waving hello" width="220">

## Bean

Bean is a soft cream plush in a hooded suit who always wears coffee-bean headphones. The ear cups are roasted coffee beans with the S-crease facing out. They make Bean a bean, and each cup is the logo mark. Bean's personality is a **calm craftsperson**. It never rushes and never panics, does the boring work, and says plainly what it checked.

| Need | File |
| --- | --- |
| Turnaround (front, three-quarter, side, back) | [`mascot/turnaround.svg`](mascot/turnaround.svg) · [single views](mascot/turnaround/) |
| Proportions | [`mascot/construction.svg`](mascot/construction.svg) |
| Expression for a product state | [`mascot/expressions/`](mascot/expressions/) (plush) · smooth head crops in [`mascot/heads/`](mascot/heads/) · smooth full body in [`mascot/flat/`](mascot/flat/) |
| Pose for a capability | [`mascot/poses/`](mascot/poses/): hello, benchmark, blueprint, automation, review, shipped |
| Custom emoji for Lark, Slack and GitHub | [`emoji/`](emoji/), 128px PNG |
| 3D plush renders | [3D prompt pack](3d-prompt-pack.md) |

| Expression | State |
| --- | --- |
| `calm` | Ready |
| `focused` | Running |
| `thinking` | Planning |
| `asking` | Needs you |
| `oops` | Check failed |
| `happy` | Passed |
| `sleepy` | Paused |
| `wink` | Handed off |

## Logo

The mark is one of Bean's headphone cups: a roasted coffee bean with its crease. It works down to 16px. Never put Bean's face in the logo.

| Use | File |
| --- | --- |
| Lockup on light / dark | [`logo/lockup.svg`](logo/lockup.svg) · [`logo/lockup-dark.svg`](logo/lockup-dark.svg) |
| Stacked lockup | [`logo/lockup-stacked.svg`](logo/lockup-stacked.svg) |
| Mark, favicon | [`logo/mark.svg`](logo/mark.svg) · [`logo/favicon.svg`](logo/favicon.svg) |
| App icon | [`logo/app-icon.svg`](logo/app-icon.svg) · [`png/app-icon-1024.png`](png/app-icon-1024.png) |
| README hero, social card | [`social/`](social/) · [`png/og-card.png`](png/og-card.png) |

Write **Coffee Bean** in sentences. The wordmark is lowercase **coffee bean**. The command is `bean`.

## Colour and type

| Token | Hex | Use |
| --- | --- | --- |
| espresso | `#2A1A12` | Text, eyes |
| fur | `#E9D6B9` | Bean's plush body |
| skin | `#F3DDC8` | Bean's face |
| roast | `#8B5A3C` | Bean's coffee-bean ear cups, brand surfaces |
| latte | `#D9B48C` | The bean crease |
| crema | `#F4E8D6` | Background |
| foam | `#FFFAF2` | Paper, text on dark |
| tomato | `#E0442C` | The one accent: primary actions, and Bean's blush |
| tomatoDeep | `#B5321D` | Accent text and links on light backgrounds (5:1) |

The full set and the contrast ratios are in [`tokens.json`](tokens.json). [`tokens.css`](tokens.css) holds the same values as CSS variables. Headlines use Bricolage Grotesque at 800 weight and 88 width. Body text uses Bricolage Grotesque, and commands use JetBrains Mono.

## Rules

- Match Bean's expression to the actual state of the run.
- Use one Bean per view. Use plush art for large sizes and the smooth set for icons and emoji.
- Don't stretch Bean, recolour it, or dress it. Bean wears only its headphones.
- Don't put Bean on billing, security or error-detail screens, or use it as the logo.

## Edit the kit

All artwork is generated. Edit [`scripts/bean.mjs`](scripts/bean.mjs) for the character and [`scripts/build.mjs`](scripts/build.mjs) for layouts and the kit page, then run the build. PNG export needs `rsvg-convert` (`brew install librsvg`).

```sh
node brand/scripts/build.mjs
```

The wordmark is converted to outlines in [`scripts/wordmark.json`](scripts/wordmark.json), so logos render without the font installed. To change the wordmark text, download [Bricolage Grotesque](https://github.com/google/fonts/tree/main/ofl/bricolagegrotesque) (SIL Open Font License) and run `python3 -I brand/scripts/outline-wordmark.py <font.ttf> > brand/scripts/wordmark.json`.
