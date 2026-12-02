# Heatwave hero: integrated

A Vite + React 19 + TypeScript + Tailwind CSS v4 project with a shadcn setup (`components.json`, `@/` alias, `src/lib/utils.ts`), with the Heatwave WebGL hero component built in.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

## Where things live

| File | What it is |
| --- | --- |
| `src/components/ui/heatwave.tsx` | The component, copied verbatim |
| `src/components/heatwave-demo.tsx` | The demo: copy, cast, scenery, and inlined fonts and images |
| `src/App.tsx` | Renders the demo |
| `src/index.css` | `@import "tailwindcss";` (Tailwind v4, no config file needed) |
| `components.json` | shadcn config. `ui` resolves to `@/components/ui` |

## Why `components/ui` matters

The shadcn CLI installs every component into the folder that the `ui` alias in `components.json` points to (`@/components/ui`). Keep third-party UI components there too. Then imports like `@/components/ui/heatwave` work the same everywhere, and later `npx shadcn add ...` commands won't scatter files or clash with your own feature components.

## Adding it to an existing project instead

1. Check that the project has TypeScript, **Tailwind v4** (the component uses v4 classes such as `bg-linear-to-r`), and shadcn. If it's missing shadcn, run `npx shadcn@latest init`. If it's missing Tailwind v4 on Vite, run `npm i tailwindcss @tailwindcss/vite`, add `tailwindcss()` to `vite.config.ts`, and put `@import "tailwindcss";` in your CSS.
2. Install the dependencies: `npm i three lucide-react` and `npm i -D @types/three`.
3. Copy `heatwave.tsx` into `components/ui/` and use it:

```tsx
import Heatwave from '@/components/ui/heatwave'

<Heatwave title="Heatwave" numeral="VI" script="Vice City" cast={cast} scenery={scenery} navLinks={links} />
```

**Next.js:** the file already starts with `'use client'`, so it can be imported straight into an App Router page.

## Notes

- **Fonts and images:** the demo inlines them as base64 (about 175 KB) so that it works offline. For production, move the images to `public/` or a CDN, load the fonts with `next/font` or a `<link>`, and pass the font-family stacks through `displayFont`, `scriptFont` and `sansFont`.
- **Bundle size:** three.js makes the bundle about 1 MB minified (about 350 KB gzipped). Use `React.lazy(() => import('@/components/ui/heatwave'))` if the hero isn't the first thing on the page.
- **Reduced motion:** the component honours `prefers-reduced-motion`. You can force it with `reducedMotion`.
# GTA-VI-Hero-Page
