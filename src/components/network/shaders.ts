/*
 * Shaders for the network scene. Colors are sRGB values written straight to
 * the screen (the canvas runs with `linear` and `flat`), so the palette
 * matches the hex codes exactly. Shared state arrives through uniform arrays
 * indexed by node or route, which keeps each layer to a single draw call.
 */

const common = /* glsl */ `
  uniform vec3 uBg;
  uniform vec2 uFadeRadius;

  // 0 inside the miniature city, 1 where it dissolves into the dark.
  float sceneFade(vec2 xz) {
    return smoothstep(0.55, 1.05, length(xz / uFadeRadius));
  }

  // Breaks up banding in the dark gradients.
  float dither(vec2 fc) {
    return (fract(sin(dot(fc, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  }
`

const lighting = /* glsl */ `
  uniform vec4 uNodeLight[NODES];
  uniform vec4 uMarkerLight;

  // Soft teal light spilling from active nodes and the rider onto their surroundings.
  float poolLight(vec2 xz) {
    float acc = 0.0;
    for (int i = 0; i < NODES; i++) {
      vec4 l = uNodeLight[i];
      vec2 d = xz - l.xy;
      float dd = dot(d, d);
      // Beyond ~2 units the light is negligible; skip the exp.
      if (l.z > 0.001 && dd < 4.0) acc += l.z * exp(-dd * 2.2);
    }
    vec2 m = xz - uMarkerLight.xy;
    acc += uMarkerLight.z * exp(-dot(m, m) * 7.0) * 0.6;
    return acc;
  }
`

export const groundShader = {
  vertex: /* glsl */ `
    varying vec3 vWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragment: /* glsl */ `
    ${common}
    ${lighting}
    uniform vec3 uGround;
    uniform vec3 uTeal;
    uniform float uEnv;
    varying vec3 vWorld;
    void main() {
      vec2 xz = vWorld.xz;
      float fade = sceneFade(xz);
      if (fade >= 1.0) {
        gl_FragColor = vec4(uBg + dither(gl_FragCoord.xy), 1.0);
        return;
      }
      vec3 col = mix(uBg, uGround, uEnv);
      col += vec3(0.006, 0.009, 0.009) * (1.0 - smoothstep(0.0, 0.85, length(xz / uFadeRadius)));
      col += uTeal * poolLight(xz) * 0.11;
      vec2 m = xz - uMarkerLight.xy;
      col *= 1.0 - 0.6 * uMarkerLight.w * exp(-dot(m, m) * 45.0);
      col = mix(col, uBg, fade);
      gl_FragColor = vec4(col + dither(gl_FragCoord.xy), 1.0);
    }
  `,
}

/*
 * City blocks (instanced), participant buildings and the rider all share this
 * simulated lighting: a key light from the upper left, a faint cool rim from
 * behind, contact darkening at the base and teal spill from the network.
 * aTone picks a surface color; aEmit marks lit details (awnings, windows,
 * the headlight) that respond to their node's state.
 */
export const solidShader = {
  vertex: /* glsl */ `
    attribute float aTone;
    #ifndef IS_BLOCK
      attribute float aNode;
      attribute float aEmit;
      uniform vec4 uNodeState[NODES];
      uniform vec2 uSelf;
    #endif
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying float vTone;
    varying float vEmit;
    varying float vLevel;
    varying float vPulse;
    void main() {
      mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
      vec4 world = m * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormal = normalize(mat3(m) * normal);
      vTone = aTone;
      #ifdef IS_BLOCK
        vEmit = 0.0;
        vLevel = 0.0;
        vPulse = 0.0;
      #else
        vEmit = aEmit;
        vec2 s = aNode >= 0.0 ? uNodeState[int(aNode + 0.5)].xy : uSelf;
        vLevel = s.x;
        vPulse = s.y;
      #endif
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragment: /* glsl */ `
    ${common}
    ${lighting}
    uniform vec3 uTeal;
    uniform vec3 uMint;
    uniform vec3 uWarm;
    uniform vec3 uTones[7];
    uniform float uEnv;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying float vTone;
    varying float vEmit;
    varying float vLevel;
    varying float vPulse;

    vec3 tone(float t) {
      int i = int(t + 0.5);
      for (int k = 0; k < 7; k++) if (k == i) return uTones[k];
      return uTones[0];
    }

    void main() {
      vec3 n = normalize(vNormal);
      vec3 base = tone(vTone);
      float key = max(dot(n, normalize(vec3(-0.45, 0.85, 0.4))), 0.0);
      float rim = max(dot(n, normalize(vec3(0.6, 0.25, -0.75))), 0.0);
      vec3 col = base * (0.5 + 0.85 * key) + uMint * rim * 0.018;
      col *= mix(0.55, 1.0, smoothstep(0.0, 0.32, vWorld.y));
      col += uTeal * poolLight(vWorld.xz) * 0.14 * (0.55 + 0.45 * max(n.y, 0.0));

      if (vEmit > 0.5 && vEmit < 1.5) {
        // Teal accents: awnings, loading doors, the rider's helmet.
        col += mix(uTeal, uMint, vPulse * 0.5) * (0.1 + 0.8 * vLevel + 0.7 * vPulse);
      } else if (vEmit > 1.5 && vEmit < 2.5) {
        // Windows, warmly lit.
        col += uWarm * (0.03 + 0.2 * vLevel);
      } else if (vEmit > 2.5 && vEmit < 3.5) {
        // Headlight.
        col += uWarm * (0.3 + 0.6 * vLevel);
      } else if (vEmit > 3.5) {
        // Parcel tape.
        col = mix(col, uTeal * 1.15, 0.75) + uMint * vPulse * 0.4;
      }

      #ifdef IS_BLOCK
        // The city stays in the background: darker, and darker still toward its edges.
        col *= 0.95 * (1.0 - 0.3 * smoothstep(0.2, 0.8, length(vWorld.xz / uFadeRadius)));
      #endif

      col = mix(uBg, col, uEnv);
      col = mix(col, uBg, sceneFade(vWorld.xz));
      gl_FragColor = vec4(col + dither(gl_FragCoord.xy), 1.0);
    }
  `,
}

/*
 * Routes are ribbons expanded in screen space, so lines keep the same pixel
 * width at every depth. Each vertex knows its route and its progress along
 * it; the visible window [tail, head] animates the draw-on and wind-down, and
 * two bumps of light ride along: a signal (with a trail) and the arrival wave.
 * Undrawn roads show as faint dashes, the city's streets waiting to connect.
 */
export const routeShader = {
  vertex: /* glsl */ `
    ${common}
    uniform vec4 uRouteState[ROUTES];
    uniform vec4 uRouteSig[ROUTES];
    uniform vec2 uResolution;
    uniform float uPixelRatio;
    attribute vec3 aDir;
    attribute float aSide;
    attribute float aProg;
    attribute float aRoute;
    attribute float aWidth;
    attribute float aKind;
    attribute float aKey;
    varying float vProg;
    varying float vAcross;
    varying float vHw;
    varying float vKind;
    varying float vKey;
    varying float vFade;
    varying vec4 vState;
    varying vec4 vSig;
    void main() {
      int r = int(aRoute + 0.5);
      vKey = aKey;
      vState = uRouteState[r];
      vSig = uRouteSig[r];
      vProg = aProg;
      vKind = aKind;
      vFade = 1.0 - sceneFade(position.xz);

      mat4 mvp = projectionMatrix * modelViewMatrix;
      vec4 c0 = mvp * vec4(position, 1.0);
      vec4 c1 = mvp * vec4(position + aDir * 0.02, 1.0);
      vec2 halfRes = uResolution * 0.5;
      vec2 dir = c1.xy / c1.w * halfRes - c0.xy / c0.w * halfRes;
      float len = length(dir);
      dir = len > 1e-5 ? dir / len : vec2(1.0, 0.0);
      vec2 normal2d = vec2(-dir.y, dir.x);
      float hw = aWidth * uPixelRatio * 0.5;
      float ext = hw * 3.4 + 1.5;
      vHw = hw;
      vAcross = aSide * ext;
      c0.xy += normal2d * aSide * ext / halfRes * c0.w;
      gl_Position = c0;
    }
  `,
  fragment: /* glsl */ `
    uniform vec3 uTeal;
    uniform vec3 uMint;
    uniform vec3 uGhostColor;
    uniform float uGhost;
    varying float vProg;
    varying float vAcross;
    varying float vHw;
    varying float vKind;
    varying float vKey;
    varying float vFade;
    varying vec4 vState;
    varying vec4 vSig;

    // A bright head at progress s moving in the sign of k, with a fading trail behind it.
    float bump(float p, float s, float k, float len) {
      if (k == 0.0) return 0.0;
      float x = (p - s) * len * sign(k);
      float head = exp(-x * x * 55.0);
      float trail = x < 0.0 ? exp(x * 1.5) * 0.5 : 0.0;
      return abs(k) * max(head, trail);
    }

    // The arrival wave: broader and softer than a signal.
    float wave(float p, float s, float k, float len) {
      if (k == 0.0) return 0.0;
      float x = (p - s) * len * sign(k);
      float front = exp(-x * x * 10.0);
      float trail = x < 0.0 ? exp(x * 2.2) * 0.35 : 0.0;
      return abs(k) * max(front, trail) * 1.3;
    }

    void main() {
      float head = vState.x;
      float tail = vState.y;
      float glow = vState.z;
      float len = vState.w;
      float soft = 0.08 / len;
      float vis = smoothstep(tail - 1e-4, tail + soft, vProg) * (1.0 - smoothstep(head - soft, head + 1e-4, vProg));
      vis *= step(1e-4, head) * step(tail, 0.9999);

      float d = abs(vAcross);
      float core = clamp(vHw + 0.6 - d, 0.0, 1.0);
      float halo = exp(-pow(d / (vHw * 3.0 + 1.0), 2.0) * 2.5);

      float s = bump(vProg, vSig.x, vSig.y, len);
      float w = wave(vProg, vSig.z, vSig.w, len);
      float energy = glow + s * 1.4 + w;
      // The vendor-partner-customer lines are a touch lighter and glow more.
      vec3 base = mix(mix(uTeal, uMint, vKind * 0.7), uMint, vKey * 0.22);
      vec3 col = mix(base, uMint, clamp(s + w, 0.0, 1.0) * 0.7);
      float a = vis * (core * (0.22 + 0.78 * energy) + halo * energy * (0.3 + 0.25 * vKey));

      float dash = step(0.45, fract(vProg * len / 0.17));
      float ghost = (1.0 - vKind) * (1.0 - vis) * uGhost * core * dash * 0.06;

      gl_FragColor = vec4((col * a + uGhostColor * ghost) * vFade, 1.0);
    }
  `,
}

/* Ground rings under each node: a fine ring, a soft pool and the expanding pulse. */
export const decalShader = {
  vertex: /* glsl */ `
    ${common}
    uniform vec4 uNodeState[NODES];
    uniform vec4 uNodeLight[NODES];
    attribute float aNode;
    attribute float aRing;
    varying vec2 vLocal;
    varying vec4 vState;
    varying float vRing;
    varying float vMaxR;
    varying float vExt;
    varying float vFade;
    void main() {
      int i = int(aNode + 0.5);
      vState = uNodeState[i];
      vRing = aRing;
      vMaxR = uNodeLight[i].w;
      float ext = max(aRing * 2.2, vMaxR + 0.12);
      vExt = ext;
      vLocal = position.xy * ext;
      vec4 world = modelMatrix * instanceMatrix * vec4(position.x * ext, 0.0, -position.y * ext, 1.0);
      vFade = 1.0 - sceneFade(world.xz);
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragment: /* glsl */ `
    uniform vec3 uTeal;
    uniform vec3 uMint;
    varying vec2 vLocal;
    varying vec4 vState;
    varying float vRing;
    varying float vMaxR;
    varying float vExt;
    varying float vFade;
    void main() {
      float r = length(vLocal);
      float aa = fwidth(r) * 1.2;
      float level = vState.x;
      float pulse = vState.y;
      float phase = vState.z;
      float strength = vState.w;

      float ring = 1.0 - smoothstep(0.004, 0.01 + aa, abs(r - vRing));
      float pool = exp(-r * r / (vRing * vRing + 0.02) * 1.8);
      vec3 col = uTeal * (ring * (0.06 + 0.5 * level + 0.7 * pulse) + pool * (0.03 + 0.2 * level + 0.35 * pulse));

      if (phase >= 0.0) {
        float e = 1.0 - pow(1.0 - phase, 3.0);
        float pr = mix(vRing * 0.7, vMaxR, e);
        float band = 1.0 - smoothstep(0.006, 0.012 + aa + 0.02 * phase, abs(r - pr));
        col += uMint * band * pow(1.0 - phase, 1.6) * strength * 0.85;
      }

      col *= 1.0 - smoothstep(vExt * 0.9, vExt, r);
      gl_FragColor = vec4(col * vFade, 1.0);
    }
  `,
}

/* Glowing points: node beacons, drawing heads, signals and the rider's halo. */
export const spriteShader = {
  vertex: /* glsl */ `
    ${common}
    uniform float uScale;
    uniform float uMaxSize;
    attribute float aSize;
    attribute float aAlpha;
    attribute float aTint;
    attribute float aRing;
    varying float vAlpha;
    varying float vTint;
    varying float vRing;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      vAlpha = aAlpha * (1.0 - sceneFade(position.xz));
      vTint = aTint;
      vRing = aRing;
      gl_PointSize = vAlpha > 0.001 ? min(aSize * uScale / -mv.z, uMaxSize) : 0.0;
    }
  `,
  fragment: /* glsl */ `
    uniform vec3 uTeal;
    uniform vec3 uMint;
    varying float vAlpha;
    varying float vTint;
    varying float vRing;
    void main() {
      vec2 c = gl_PointCoord * 2.0 - 1.0;
      float r = length(c);
      if (r > 1.0) discard;
      vec3 tint = mix(uTeal, uMint, vTint);
      float core = 1.0 - smoothstep(0.07, 0.17, r);
      float halo = exp(-r * r * 6.0) * (1.0 - r);
      float ring = vRing * (1.0 - smoothstep(0.0, 0.05, abs(r - 0.6))) * 0.3;
      vec3 col = tint * (halo * 0.65 + ring) + mix(tint, vec3(1.0), 0.5) * core * 0.85;
      gl_FragColor = vec4(col * vAlpha, 1.0);
    }
  `,
}
