# Client Public Files Guide (`client/public/AGENTS.md`)

Files here are copied to the root of the built site without processing. This file is the one exception: `vite.config.ts` removes it from `dist/`.

| File | Responsibility |
| :--- | :--- |
| `favicon.svg` | Browser tab icon: a white basket with a check on a green rounded square. |
| `icon.svg` | App icon for the manifest, with rounded corners and a soft gradient. |
| `icon-maskable.svg` | Same drawing with no rounded corners and extra margin, for launchers that crop icons. |
| `manifest.webmanifest` | Web app manifest: name, colors, standalone display and the two icons. |

## Rules

- All three icons are drawn by hand as SVG. Keep the basket and check shapes the same in each file, and in `BrandMark` in `src/components/AppShell.tsx`.
- The colors in `manifest.webmanifest` and the `theme-color` tags in `index.html` match `--bg` in `src/index.css`. Change them together.
- There is no service worker and no PNG icon. `index.html` points `apple-touch-icon` at `icon.svg`, which iOS does not accept, so an iOS home screen shortcut shows a page thumbnail instead of the icon.
