# Small-Search

Marketing site for **SmallSearch**, a delivery dispatch and tracking platform. The first piece is the hero
animation: a WebGL scene that tells the opening of a delivery journey. A vendor creates an order, and a nearby
rider gets assigned to it.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
npm run preview    # serve the production build
```

## The hero animation

`src/delivery-hero` is a self-contained component built with React Three Fiber.

```tsx
import { DeliveryNetworkHero } from './delivery-hero'

<DeliveryNetworkHero />                 // dark (default)
<DeliveryNetworkHero theme="light" />   // warm off-white (#F5F3EF)
<DeliveryNetworkHero freezeAt={7.5} />  // a still frame, e.g. for a poster
```

| Prop       | Default  | Description                                                                        |
| ---------- | -------- | ---------------------------------------------------------------------------------- |
| `theme`    | `'dark'` | `'dark'` or `'light'`. Every colour is a token in `config/theme.ts`.               |
| `freezeAt` | —        | Freeze the story at a cycle time in seconds.                                       |
| `parallax` | `true`   | Subtle camera drift that follows the mouse (desktop only, off for reduced motion). |
| `label`    | built-in | Accessible description announced for the animation.                                |

The component fills its container's width at a 16:9 aspect ratio. Labels scale with the container through
container-query units, and narrow containers drop secondary card details.

### Visual language

The map is drawn in a _linear_, line-art style. Buildings are dark solids with hairline edges, and the depth
buffer removes hidden lines. The map sits on a dotted grid with wide roads, filleted intersections and an
elliptical vignette, so the city fades into the page. The motorcycle is the one solid, lit object: a procedural
commuter bike, modelled in metres with real proportions, carrying a branded SmallSearch delivery box. It has teal
accents on the brake caliper, shock springs, tank pinstripe, seat piping and rims.

### Story (12 s loop, after a 1.6 s intro)

| Time (s)  | Beat                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------- |
| intro     | Map grows out from the centre; neighbourhood markers and pills pop in                              |
| 0.2       | Vendor pickup marker pops in Wuse; **New order** card ("Creating order")                           |
| 1.1       | "Order created" ✓                                                                                  |
| 1.9       | Radar sweeps out from the vendor; nearby candidate riders light up                                 |
| 3.7 – 5.6 | Route draws from vendor to rider along the boulevard, with a glowing head                          |
| 5.6       | Rider marker pops; motorcycle lights up, indicators blink, headlight beam; **Rider assigned** card |
| 10.4      | Cards, route and lights ease out, then the loop restarts                                           |

Timings live in `config/timeline.ts`. WebGL objects sample one shared clock every frame. The HTML overlay only
re-renders when the discrete phase changes, and CSS transitions handle its motion.

### Performance and robustness

- **Lazy and code-split.** three.js loads in its own chunk (~264 KB gzip) only when the hero nears the viewport.
  A CSS dotted poster shows until the first frame.
- **Pauses when not visible.** Rendering stops when the hero is off-screen or the tab is hidden.
- **Cheap to draw.** About 40 draw calls and 70k triangles. The city is two draw calls (merged fills and one
  line layer). The ground (dots, roads, curbs, lane dashes) is one analytic shader. The motorcycle's ~130 parts
  are merged into one mesh per material on the first frame.
- **Baked lighting.** The contact shadow and the studio environment map are each baked once. Neither needs an
  image download.
- **Accessible and resilient.** `prefers-reduced-motion` gets a still frame. Missing or failing WebGL falls back
  to the poster. The canvas is `role="img"` with a description.

### Layout

```
src/delivery-hero/
  DeliveryNetworkHero.tsx   public component: visibility, reduced motion, lazy canvas, fallbacks
  DeliveryNetworkCanvas.tsx <Canvas> setup (lazy chunk)
  config/
    theme.ts                dark + light palettes
    timeline.ts             story beats and phases
    camera.ts               isometric camera
    cityLayout.ts           streets, story points, procedural buildings (kept clear of key elements)
  scene/
    DeliveryScene.tsx       clock, camera rig, lighting, composition
    MapLayer.tsx            ground, city, markers, radar, route
    Motorcycle.tsx          procedural motorcycle + delivery box
    ContactShadow.tsx       baked soft contact shadow
    Labels.tsx              floating DOM pills and cards
  shaders/                  ground, building, marker and route materials
```

### Notes for maintainers

- **Contact shadow.** `ContactShadow` replaces drei's `<ContactShadows>`. drei's blur pass draws a quad at the
  world origin through the shadow camera, so a shadow placed away from the origin blurs to nothing.
- **Label portal.** Labels are portalled into a DOM layer owned by the hero (`OverlayContext`). This avoids a
  drei `<Html>` issue where a label mounted before the canvas's event target settles never renders.
- **Changing the layout.** Building heights are capped automatically: none can hide the route, a marker, a
  label anchor or the motorcycle from the camera. So you can move story points in `cityLayout.ts` and the city
  re-flows around them.
