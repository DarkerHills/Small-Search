# Small Search

Landing page for Small Search, built from the Paper design (frame `1-0`).

Built with [Vite](https://vite.dev), React, TypeScript and Tailwind CSS v4.

## Run it

```bash
npm install
npm run dev       # local dev server at http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
```

## Editing content

- **Links, FAQ answers, testimonial and the "How it works" video:** `src/content.ts`
- **Colors and fonts:** the `@theme` block in `src/index.css`
- **Sections:** one file per section in `src/components/`

## Images

The illustrations and the testimonial photo from the design go in `public/images/`
with these names. Until a file is added, its spot is left empty (the avatar shows
initials instead).

| File                     | Where it shows                            | Size in design |
| ------------------------ | ----------------------------------------- | -------------- |
| `feature-courier.png`    | "Find a delivery company in seconds" card | 120 × 120      |
| `feature-parcel.png`     | "Track Every Delivery in Real Time" card  | box picture    |
| `feature-pin.png`        | Location pin on top of the box            | 40 × 40        |
| `feature-route.png`      | "Route optimization" card                 | 120 × 120      |
| `feature-analytics.png`  | "Insightful Analytics" card               | 82 × 82        |
| `testimonial-avatar.jpg` | Photo next to Joseph Effiwatt             | 24 × 24        |

Export them at 2× or larger so they stay sharp on high-resolution screens.
