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

## Hero animation

The hero's delivery story is a WebGL scene in `src/delivery-hero`, built with React Three Fiber. A vendor in
Wuse creates an order, nearby riders are searched, the route draws to the closest one, and the motorcycle wakes
up as the rider is assigned. It loops every 12 seconds after a short intro.

`src/components/Hero.tsx` places it with `<DeliveryNetworkHero fit="fill" />` inside a positioned box. On phones
that box is a band under the copy; from `lg` up it fills the right of the hero out to the viewport edge. The scene
fills whatever box it is given:

- **Framing.** The camera fits the vendor, both cards, the route and the motorcycle into the box. Wide boxes get
  the 45° isometric view; tall boxes rotate to a view where the story runs top to bottom.
- **Edges.** The scene fades into the page colour (`#171717`) at its edges, so the box needs no border or mask.
  Neighbourhood labels that would be clipped by an edge hide themselves.

| Prop       | Default    | Description                                                                         |
| ---------- | ---------- | ----------------------------------------------------------------------------------- |
| `fit`      | `'aspect'` | `'fill'` covers the positioned parent; `'aspect'` is a 16:9 block.                   |
| `theme`    | `'dark'`   | `'dark'` uses the site's colours; `'light'` is a warm off-white variant.            |
| `freezeAt` | —          | Freeze the story at a cycle time in seconds, e.g. `7.5` for a still with every card. |
| `parallax` | `true`     | Subtle camera drift that follows the mouse (desktop only).                          |

**Where to change things**

- Colours: `config/theme.ts` and the tokens at the top of `deliveryHero.css`.
- Story timings: `config/timeline.ts`.
- Streets, story points and the procedural buildings: `config/cityLayout.ts`. Buildings are kept from hiding
  the route, markers, labels or the motorcycle, so story points can move freely.
- What the camera keeps in frame: `config/framing.ts`.

**Performance and fallbacks**

- **Lazy-loaded.** three.js loads in its own chunk (~264 KB gzip) once the hero is near the viewport.
- **Pauses when not visible.** Rendering stops when the hero is off-screen or the tab is hidden.
- **Cheap to draw.** About 40 draw calls per frame. The city is two draw calls, the ground is one analytic
  shader, and the motorcycle's parts are merged per material.
- **Reduced motion.** `prefers-reduced-motion` shows a still frame.
- **No WebGL.** If WebGL is missing or fails, a dotted poster shows instead.

**Implementation notes**

- **Contact shadow.** `scene/ContactShadow.tsx` replaces drei's `<ContactShadows>`, whose blur pass breaks when
  the shadow isn't at the world origin.
- **Labels.** Labels are portalled into a DOM layer owned by the component (`OverlayContext`), which avoids a
  drei `<Html>` mounting race.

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
