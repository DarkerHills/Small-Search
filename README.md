# Small Search

Landing page for Small Search, built from the Paper design (frame `NX-0`, "Website — Desktop (as built)").

The page runs: header, hero, "We have simplified your delivery process" (three steps, each with a phone
mockup), three highlight blocks, early access, "Ask anything", footer.

Built with [Vite](https://vite.dev), React, TypeScript and Tailwind CSS v4.

## Run it

```bash
npm install
npm run dev       # local dev server at http://localhost:5173
npm run build     # production build in dist/
npm run preview   # serve the production build
```

## Editing content

- **Links and testimonial:** `src/content.ts`
- **Colors and fonts:** the `@theme` block in `src/index.css`
- **Sections:** one file per section in `src/components/` (`App.tsx` sets the order)
- **The steps and their phone screens:** `src/components/HowItWorks.tsx` and `src/components/Phone.tsx`
- **The highlight blocks:** `src/components/Highlights.tsx`
- **The animated illustrations under the first two highlights:** `src/illustrations` (see below)

## Answering custom questions

The "Ask anything" box sends each question to one URL and shows the answer it
gets back above the box. All of that lives in `src/ask.ts`.

1. Put the AI model behind a small server or serverless function. Keep its API
   key there, never in this site's code, where every visitor could read it.
2. Have that URL accept `POST {"question": "..."}` and reply `{"answer": "..."}`.
3. Set `VITE_ASK_ENDPOINT` to it, in a `.env` file or your host's environment
   settings, and rebuild.

Until it is set, the box tells visitors answers aren't switched on yet and
points them to the contact email.

## Images

Pictures go in `public/images/` with these names. Until a file is added, its
spot shows as an empty panel (the avatar shows initials instead).

| File                        | Where it shows                                                  | Size in design |
| --------------------------- | --------------------------------------------------------------- | -------------- |
| `early-access-city.jpg`     | "Get early access" until its live ride loads, and without WebGL (included) | 1280 × 600 |
| `marketplace-poster.jpg`    | The marketplace illustration when WebGL is unavailable (included) | 968 × 453    |
| `operations-poster.jpg`     | The operations illustration when WebGL is unavailable (included)  | 968 × 453    |
| `tracking-poster.jpg`       | The tracking illustration when WebGL is unavailable (included)    | 968 × 453    |
| `testimonial-avatar.jpg`    | Photo next to Joseph Effiwatt                                   | 24 × 24        |

Export them at 2× or larger so they stay sharp on high-resolution screens.

## Page motion

Every section uses the same entrance, set by the tokens at the top of `src/index.css`
(`--reveal-duration`, `--reveal-ease`, `--stagger`, `--word-stagger`):

- **Headings** arrive word by word (`<Words>` in `src/components/Words.tsx`); paragraphs, buttons and
  pictures follow, block by block (`reveal` with `--i` for the order). Sections below the fold wait until
  they scroll into view (`useReveal`); the hero plays on load.
- **Components:** the "How it works" phones settle in, fill their screens row by row and then float; the
  tracking screen draws its route. The step glows drift and the early-access city slowly pushes in. Chat
  messages slide in, and buttons, links and icons react on hover.
- **Ask anything orb** (`src/components/AskOrb.tsx`): a glass orb of rising smoke drawn by one small WebGL
  shader (colours at the top of the shader). It grows and churns faster while the question box has focus,
  runs only while on screen, stays still for reduced motion and falls back to a CSS sphere without WebGL.
- **Reduced motion** turns all of it off: everything shows at once and stays still.

## Footer

A rounded card (`src/components/Footer.tsx`) with the name and tagline, the social icons, "Company" and "Legal"
links, and "SmallSearch" in huge frosted letters along the bottom, lit by a brand glow from below.

- **Live glow:** on screens with a mouse, ChromaFlow (`ChromaFlowBackground.tsx`) leaves a trail of liquid colour
  behind the pointer; on touch screens, Aurora (`AuroraBackground.tsx`) drifts slowly. Both come from the
  `shaders` package, need WebGPU and load as the footer nears the screen.
- **Fallbacks:** without WebGPU, or for reduced motion, the static glow (`.footer-glow` in `src/index.css`) shows
  on its own.
- **Links:** "Contact" opens an email to `links.email`, "FAQs" goes to the "Ask anything" section, and the legal
  links use `links.terms` and `links.privacy` in `src/content.ts`.

## Early access ride

The "Get early access" section is 120% of the screen's height, and behind its copy plays the night-time delivery ride from the original site
(`SmallSearch Frontend/src/v2.src.html` in SmallSearchHQ/pre-launch-Website-), ported to this project's
three.js in `src/components/early-access/cityRide.ts`: the same seeded city, shops, pedestrians, traffic
lights and verified rider collecting and delivering parcels, from the original's "High" chase camera. Only the
3D scene came across; the old hero's tracker card, dialogs, minimap and controls were left out.

- **Look:** the original ran on three.js r128, which passed colours straight through and used older lighting.
  The scene is built with colour management off and rendered to linear output, and the light intensities are
  re-fitted (`LIGHTS` at the top of the file), so it matches the original frame for frame.
- **Loading:** it loads as the section nears the screen, fades in over `early-access-city.jpg` once its first
  frame is drawn, and only renders while on screen. On phones the rider is framed lower, under the button.
- **Fallbacks:** reduced motion shows one still frame (the rider handing a parcel to a customer); without
  WebGL the still image stays.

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

## Section illustrations

Each of the three highlight blocks has an animated WebGL illustration (React Three Fiber) in
`src/illustrations`. All are scheduled on a 15-second clock, and each story's `TEMPO` (in its `timeline.ts`)
sets how much slower it plays: 1.6 gives a 24-second loop. Prices, companies and tracking details are samples;
each scene's accessible label says so, with no caption drawn over the picture.

**"Your delivery. Your budget. More choice."** (`src/illustrations/marketplace`)

1. **Set the budget (0–2 s).** A parcel appears over the map with a teal pin and pulsing rings; its card shows
   the N3,500 budget.
2. **Providers respond (2–4 s).** Three vans drive in from different sides and a route draws from each to the
   parcel.
3. **Compare offers (4–7 s).** An offer card appears by each van: price, time, and whether it is within budget.
4. **Choose (7–8.6 s).** The N3,300 offer lights up with a checkmark and its van gets a teal halo; the others
   step back.
5. **Delivery (8.6–13.2 s).** The van pulls up under the parcel, loads it and drives to the drop-off while the
   camera pans after it.

**"More delivery opportunities. Better control of your operations."** (`src/illustrations/operations`)

1. **Opportunities appear (0–3 s).** Requests from a restaurant, a pharmacy and a supermarket pop up around the
   provider's hub as pins with parcels and payouts.
2. **View and bid (3–6 s).** The restaurant request opens into a card and the provider places a bid.
3. **Job accepted (6–8 s).** The bid is won, a route draws from the hub and a van sets off for the pickup.
4. **Manage deliveries (8–11 s).** An "Active deliveries" panel tracks three jobs while the vans drive and a
   courier completes a drop.
5. **Operations in motion (11–15 s).** The vans carry on and a new bakery request comes in.

**"Know where your delivery stands."** (`src/illustrations/tracking`)

One van, one parcel and one tracking card, from a corner shop to a house across the river.

1. **Pickup confirmed (0–2 s).** The parcel waits outside the shop with a pulsing ring, a teal pin rises over
   the roof and the tracking card comes up: "Pickup confirmed".
2. **Route established (2–4 s).** The route draws over the bridge to the customer's door, the destination
   marker appears and the van pulls up with its headlights on to load the parcel ("Picked up").
3. **In transit (4–8 s).** The van follows the route with a tracking ring under it. The card rides above the
   van with a live progress bar and minutes counting down, and checkpoints light up as the van passes.
4. **Approaching (8–11 s).** The card changes to "Near destination", the destination brightens and the camera
   drifts after the van. As the van turns into the customer's street the card swings to its right, clear of
   the house.
5. **Delivered (11–15 s).** The van stops at the door, the whole route lights up, a check appears over the
   house and the card reads "Delivered"; the camera eases out and the loop fades and restarts.

On phones the camera follows the van from one half of the trip to the other so the scene stays readable, and
the card drops its icon and route line.

**Where to change things**

- **Offers, requests, prices, streets and paths:** each story's `config.ts`.
- **Timing and speed:** each story's `timeline.ts` (`TEMPO` for the overall speed).
- **Cards:** each story's `Labels.tsx`; styles in `kit/illustration.css`, `operations/operations.css` and
  `tracking/tracking.css`.
- **Inspecting a moment:** in `npm run dev`, add `#marketTime=8.2`, `#opsTime=10.9` or `#trackTime=9.2` to the
  URL to freeze a story at that many seconds of its schedule.

**Shared kit** (`src/illustrations/kit`): the frame and fallbacks (`Illustration.tsx`), the canvas, the clock,
camera, lighting, map, pins, parcel and fade (`scene.tsx`), the vans and courier (`Vehicles.tsx`), the
procedural city (`city.ts`) and its lit windows (`windows.ts`). The tracking story's river, bridge, trees,
streetlights, shop and house are in `tracking/Props.tsx`. It reuses the hero's map shaders and camera
fitting, so every animation on the page looks like one product.

**Performance and fallbacks.** Each illustration loads only as its section nears the screen, shares the
hero's three.js chunk, renders only while on screen, and shows a still for reduced motion. Without WebGL its
poster image shows instead. Frames narrower than 640px get compact cards and fewer elements, and the frame is
4:3 on phones.

## Network animation

Not on the page in the current design; the code is kept in case it comes back.

The "Small Search helps you move smarter" section shows a WebGL scene (Three.js
with React Three Fiber): separate vendors, a logistics partner and customers
connect into one network of roads and a rider carries a parcel across it. Once
it is delivered the roads fade away and the customer's confirmation arcs back
over the top to the logistics partner and then the vendor. It loops about every
20 seconds.

- **Entry point:** `src/components/SmallSearchNetworkAnimation.tsx` loads the
  scene only as the section nears the screen. People who prefer reduced motion
  see a still of the connected network with the rider on its way. Without
  WebGL 2 a static SVG stands in.
- **The city, routes and story timing:** `src/components/network/data.ts`. The
  story is scheduled on a 13.5-second clock and `TEMPO` sets how much slower it
  plays (1.5 gives the 20-second loop). Routes marked `key` (the rider's route
  and the confirmation arcs between the vendor, its logistics partner and the
  customer) are drawn thicker and brighter than the rest.
- **The timeline everything follows:** `src/components/network/timeline.ts`
- **Inspecting a moment:** in `npm run dev`, add `#networkTime=15` to the URL to
  freeze the loop at 15 seconds; change the number to scrub without reloading
  (development only).
