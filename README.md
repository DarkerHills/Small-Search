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

The question box at the end of the FAQs sends each question to one URL and
shows the answer it gets back as a new row in the list. All of that lives in
`src/ask.ts`.

1. Put the AI model behind a small server or serverless function. Keep its API
   key there, never in this site's code, where every visitor could read it.
2. Have that URL accept `POST {"question": "..."}` and reply `{"answer": "..."}`.
3. Set `VITE_ASK_ENDPOINT` to it, in a `.env` file or your host's environment
   settings, and rebuild.

Until it is set, the box tells visitors answers aren't switched on yet and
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

The hero's delivery story is a WebGL scene in `src/delivery-hero`, built with React Three Fiber, set on a map
of Port Harcourt. One loop lasts about 23 seconds:

1. **Order.** A vendor at Mile 1 Market creates an order.
2. **Search.** A radar sweep searches nearby riders and the route draws to the closest one. The motorcycle
   wakes as the rider is assigned.
3. **Scene change.** The camera moves to the delivery, and the drop-off pin and card appear at GRA Phase 2.
4. **Ride.** The motorcycle rides there: it signals, pulls away, leans through a right turn, and parks at the
   customer's door. A chip above the bike and the drop-off card count the distance and minutes down.
5. **Delivered.** The card turns to "Delivered", then everything fades into the page and the loop starts again
   from the intro.

`src/components/Hero.tsx` places it with `<DeliveryNetworkHero fit="fill" />` inside a positioned box. On phones
that box is a band under the copy; from `lg` up it fills the right of the hero out to the viewport edge. The scene
fills whatever box it is given:

- **Framing.** The camera has two shots, both fitted to the box: the dispatch (vendor, cards, route, parked
  motorcycle) and the delivery (the whole ride, the drop-off pin and its card). Wide boxes get the 45° isometric
  view; tall boxes rotate to a view where the story runs top to bottom.
- **Edges.** The scene fades into the page colour (`#171717`) at its edges, so the box needs no border or mask.
  Neighbourhood labels that would be clipped by an edge hide themselves.

| Prop       | Default    | Description                                                                         |
| ---------- | ---------- | ----------------------------------------------------------------------------------- |
| `fit`      | `'aspect'` | `'fill'` covers the positioned parent; `'aspect'` is a 16:9 block.                   |
| `theme`    | `'dark'`   | `'dark'` uses the site's colours; `'light'` is a warm off-white variant.            |
| `freezeAt` | —          | Freeze the story at a cycle time in seconds, e.g. `7.5` (rider assigned) or `18.6` (delivered). |
| `parallax` | `true`     | Subtle camera drift that follows the mouse (desktop only).                          |

**Where to change things**

- Colours: `config/theme.ts` and the tokens at the top of `deliveryHero.css`.
- Story timings: `config/timeline.ts`.
- The ride (speed, lean, steering, side stand): `config/ride.ts`.
- Streets, story points, the ride path and the procedural buildings: `config/cityLayout.ts`. Buildings are kept
  out of the motorcycle's way and from hiding the route, markers, labels or the bike, so story points can move
  freely.
- What the camera keeps in frame: `config/framing.ts`.

**Performance and fallbacks**

- **Lazy-loaded.** three.js loads in its own chunk (~264 KB gzip) once the hero is near the viewport.
- **Pauses when not visible.** Rendering stops when the hero is off-screen or the tab is hidden.
- **Cheap to draw.** About 60 draw calls per frame. The city is two draw calls, the ground is one analytic
  shader, and the motorcycle's parts are merged per material (its wheels, steering and side stand separately,
  so they can move). While the bike rides, its soft shadow is also re-rendered each frame.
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
responds when it arrives. It loops every 18 seconds.

- **Entry point:** `src/components/SmallSearchNetworkAnimation.tsx` loads the
  scene only as the section nears the screen. People who prefer reduced motion
  see a still of the finished network. Without WebGL 2 a static SVG stands in.
- **The city, routes and story timing:** `src/components/network/data.ts`. The
  story is scheduled on a 12-second clock and `TEMPO` sets how much slower it
  plays (1.5 gives the 18-second loop). Routes marked `key` (the lines between
  the vendor, its logistics partner and the customer) are drawn thicker and
  brighter than the rest.
- **The timeline everything follows:** `src/components/network/timeline.ts`
- **Inspecting a moment:** in `npm run dev`, add `#networkTime=13` to the URL to
  freeze the loop at 13 seconds; change the number to scrub without reloading
  (development only).

## Courier animation

The Couriers card in the feature tour ("Find a delivery company in seconds.")
shows a WebGL scene (Three.js with React Three Fiber): a magnifying glass finds
four couriers around it, a badge verifies each one, and a pulse runs out to
them. It loops every 7 seconds and only plays while the card is shown and on
screen, starting from the top each time it comes back.

- **Entry point:** `src/components/CourierDiscoveryAnimation.tsx` loads the
  scene only as the tour nears the screen. People who prefer reduced motion see
  a still of the verified couriers. Without WebGL 2 the card keeps its static
  icon.
- **The timeline and every beat's timing:** `src/components/courier-discovery/timeline.ts`
- **Courier positions, colours and framing:** `src/components/courier-discovery/layout.ts`
- **The 3D models (glass, motorcycle and rider, badge):** `src/components/courier-discovery/geometry.ts`
- **Inspecting a moment:** in `npm run dev`, add `#courierTime=4.8` to the URL
  to hold the loop at 4.8 seconds (development only).
