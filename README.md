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

- **Links, FAQ answers and testimonial:** `src/content.ts`
- **Colors and fonts:** the `@theme` block in `src/index.css`
- **Sections:** one file per section in `src/components/`

## Answering custom questions

The "Still have a question?" section sends each question to one URL and shows
the answer it gets back. All of that lives in `src/ask.ts`.

1. Put the AI model behind a small server or serverless function. Keep its API
   key there, never in this site's code, where every visitor could read it.
2. Have that URL accept `POST {"question": "..."}` and reply `{"answer": "..."}`.
3. Set `VITE_ASK_ENDPOINT` to it, in a `.env` file or your host's environment
   settings, and rebuild.

Until it is set, the section tells visitors answers aren't switched on yet and
points them to the contact email.

## Network animation

The "Small Search helps you move smarter" section shows a WebGL scene (Three.js
with React Three Fiber): separate vendors, a logistics partner and customers
connect into one network, a rider carries a parcel across it, and the network
responds when it arrives. It loops every 12 seconds.

- **Entry point:** `src/components/SmallSearchNetworkAnimation.tsx` loads the
  scene only as the section nears the screen. People who prefer reduced motion
  see a still of the finished network. Without WebGL 2 a static SVG stands in.
- **The city, routes and story timing:** `src/components/network/data.ts`
- **The timeline everything follows:** `src/components/network/timeline.ts`
- **Inspecting a moment:** in `npm run dev`, add `?networkTime=8.6` to the URL to
  freeze the loop at 8.6 seconds (development only).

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
