#!/usr/bin/env node
/**
 * Deterministic asset generator for NEON FLUX.
 *
 * Produces every SVG costume/backdrop and WAV sound under ../assets/.
 * Run with: node games/neon-flux/tools/generate-assets.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const assetsDir = fileURLToPath(new URL("../assets/", import.meta.url));
mkdirSync(assetsDir, { recursive: true });

function writeAsset(name: string, content: string | Uint8Array): void {
  writeFileSync(join(assetsDir, name), content);
}

const SANS = "Arial, Helvetica, sans-serif";

// ---------------------------------------------------------------------------
// SVG: backdrop, grid tile, sprites
// ---------------------------------------------------------------------------

function svg(width: number, height: number, body: string, viewBox?: string): string {
  const vb = viewBox ?? `0 0 ${width} ${height}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${vb}">${body}</svg>\n`;
}

const stars = [
  [36, 96, 1.2, "#7df9ff"], [88, 132, 1, "#ffffff"], [148, 84, 1.4, "#ff8bea"],
  [205, 122, 0.9, "#ffffff"], [262, 92, 1.1, "#7df9ff"], [322, 141, 1.3, "#ffffff"],
  [381, 88, 1, "#ff8bea"], [435, 126, 1.2, "#7df9ff"], [60, 246, 1.1, "#ffffff"],
  [128, 268, 1.3, "#ff8bea"], [190, 236, 0.9, "#7df9ff"], [251, 262, 1.1, "#ffffff"],
  [316, 244, 1.2, "#7df9ff"], [388, 268, 0.9, "#ffffff"], [449, 238, 1.3, "#ff8bea"],
  [110, 180, 0.8, "#7df9ff"], [364, 190, 0.8, "#ffffff"],
];
const starMarkup = stars
  .map(([cx, cy, r, fill]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" opacity="0.7"/>`)
  .join("");

writeAsset(
  "backdrop_grid.svg",
  svg(
    480,
    360,
    `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#04050f"/>
    <stop offset="0.5" stop-color="#090b24"/>
    <stop offset="1" stop-color="#05040f"/>
  </linearGradient>
  <linearGradient id="play" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#081434"/>
    <stop offset="0.5" stop-color="#0a0b24"/>
    <stop offset="1" stop-color="#170a2c"/>
  </linearGradient>
</defs>
<rect width="480" height="360" fill="url(#bg)"/>
<rect x="0" y="70" width="480" height="220" fill="url(#play)"/>
<ellipse cx="240" cy="180" rx="230" ry="108" fill="#13266b" opacity="0.16"/>
${starMarkup}
<line x1="0" y1="125" x2="480" y2="125" stroke="#1a3470" stroke-width="1" stroke-dasharray="4 10" opacity="0.55"/>
<line x1="0" y1="180" x2="480" y2="180" stroke="#1a3470" stroke-width="1" stroke-dasharray="4 10" opacity="0.55"/>
<line x1="0" y1="235" x2="480" y2="235" stroke="#1a3470" stroke-width="1" stroke-dasharray="4 10" opacity="0.55"/>
<rect x="0" y="0" width="480" height="70" fill="#050612" opacity="0.86"/>
<rect x="0" y="290" width="480" height="70" fill="#050612" opacity="0.86"/>
<line x1="0" y1="70" x2="480" y2="70" stroke="#22e6ff" stroke-width="7" opacity="0.16"/>
<line x1="0" y1="70" x2="480" y2="70" stroke="#22e6ff" stroke-width="2.4"/>
<line x1="0" y1="290" x2="480" y2="290" stroke="#ff2bd6" stroke-width="7" opacity="0.16"/>
<line x1="0" y1="290" x2="480" y2="290" stroke="#ff2bd6" stroke-width="2.4"/>
<text x="14" y="12" font-family="${SANS}" font-size="9" font-weight="bold" letter-spacing="1.8" fill="#72f4ff" opacity="0.9">SCORE</text>
<text x="295" y="12" text-anchor="middle" font-family="${SANS}" font-size="9" font-weight="bold" letter-spacing="1.8" fill="#ff8bea" opacity="0.9">COMBO</text>
<text x="466" y="12" text-anchor="end" font-family="${SANS}" font-size="9" font-weight="bold" letter-spacing="1.8" fill="#ff8bea" opacity="0.9">LIVES</text>
<text x="48" y="314" font-family="${SANS}" font-size="9" font-weight="bold" letter-spacing="1.8" fill="#7df9ff" opacity="0.9">CORE SYNC</text>
<text x="432" y="314" text-anchor="end" font-family="${SANS}" font-size="8.5" font-weight="bold" letter-spacing="1.2" fill="#a9b8ff" opacity="0.9">SPACE / UP / DOWN / CLICK = FLIP</text>
<rect x="44" y="325" width="392" height="14" rx="7" fill="#0a0f2c" stroke="#1d2a55" stroke-width="1"/>
`,
  ),
);

writeAsset(
  "grid_tile.svg",
  svg(
    480,
    220,
    `
<g stroke="#1e3f9e" stroke-width="2" opacity="0.72">
${[24, 72, 120, 168, 216, 264, 312, 360, 408, 456]
  .map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="220"/>`)
  .join("\n")}
</g>
<g stroke="#22e6ff" stroke-width="7" opacity="0.06">
${[24, 72, 120, 168, 216, 264, 312, 360, 408, 456]
  .map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="220"/>`)
  .join("\n")}
</g>
`,
  ),
);

const playerShape = (flip: boolean): string => {
  const transform = flip ? ` transform="translate(0,44) scale(1,-1)"` : "";
  return svg(
    44,
    44,
    `
<g${transform}>
  <path d="M22 2 L41 22 L22 42 L3 22 Z" fill="#22e6ff" opacity="0.16"/>
  <path d="M22 5 L39 22 L22 39 L5 22 Z" fill="#0b2038" stroke="#22e6ff" stroke-width="3" stroke-linejoin="round"/>
  <path d="M22 12 L31 22 L22 32 L13 22 Z" fill="#7df9ff" opacity="0.95"/>
  <path d="M15 27 L22 38 L29 27" fill="none" stroke="#ff2bd6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17 12 L22 7 L27 12" fill="none" stroke="#bffcff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
  <circle cx="22" cy="22" r="3.6" fill="#ffffff"/>
</g>
`,
  );
};
writeAsset("player_down.svg", playerShape(false));
writeAsset("player_up.svg", playerShape(true));

writeAsset(
  "spark_core.svg",
  svg(
    20,
    20,
    `
<circle cx="10" cy="10" r="10" fill="#22e6ff" opacity="0.18"/>
<circle cx="10" cy="10" r="6.4" fill="#7df9ff" opacity="0.82"/>
<circle cx="10" cy="10" r="3" fill="#ffffff"/>
`,
  ),
);

function hazardSvg(flip: boolean): string {
  const main =
    flip
      ? `M19 54 L28 37 L25 35 L33 18 L29 16 L31 2 L7 2 L9 16 L5 18 L13 35 L10 37 Z`
      : `M19 2 L28 19 L25 21 L33 38 L29 40 L31 54 L7 54 L9 40 L5 38 L13 21 L10 19 Z`;
  const inner =
    flip
      ? `M19 44 L23 35 L21 33 L26 18 L23 16 L24 6 L14 6 L15 16 L12 18 L17 33 L15 35 Z`
      : `M19 12 L23 21 L21 23 L26 38 L23 40 L24 50 L14 50 L15 40 L12 38 L17 23 L15 21 Z`;
  const edge =
    flip
      ? `M19 38 L19 12`
      : `M19 18 L19 44`;
  return svg(
    38,
    56,
    `
<path d="${main}" fill="#ff2bd6" opacity="0.18" transform="translate(19 28) scale(1.1) translate(-19 -28)"/>
<path d="${main}" fill="#2b0a33" stroke="#ff2bd6" stroke-width="2.6" stroke-linejoin="round"/>
<path d="${inner}" fill="#ff5ce6"/>
<path d="${edge}" stroke="#ffd6fb" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
<circle cx="19" cy="${flip ? 45 : 11}" r="2.2" fill="#fff1fd" opacity="0.9"/>
`,
  );
}
writeAsset("hazard_floor.svg", hazardSvg(false));
writeAsset("hazard_ceiling.svg", hazardSvg(true));

writeAsset(
  "shard_core.svg",
  svg(
    32,
    32,
    `
<path d="M16 1 L31 16 L16 31 L1 16 Z" fill="#ffd23f" opacity="0.2"/>
<path d="M16 4 L28 16 L16 28 L4 16 Z" fill="#3a2900" stroke="#ffd23f" stroke-width="2.6" stroke-linejoin="round"/>
<path d="M16 9 L23 16 L16 23 L9 16 Z" fill="#ffe66d"/>
<path d="M16 12 L20 16 L16 20 L12 16 Z" fill="#fffbe0"/>
<path d="M16 6 L16 10 M16 22 L16 26" stroke="#ffd23f" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>
`,
  ),
);

// 7-segment digits (26 x 36)
const SEGMENTS: Record<string, readonly string[]> = {
  "0": ["A", "B", "C", "D", "E", "F"],
  "1": ["B", "C"],
  "2": ["A", "B", "D", "E", "G"],
  "3": ["A", "B", "C", "D", "G"],
  "4": ["B", "C", "F", "G"],
  "5": ["A", "C", "D", "F", "G"],
  "6": ["A", "C", "D", "E", "F", "G"],
  "7": ["A", "B", "C"],
  "8": ["A", "B", "C", "D", "E", "F", "G"],
  "9": ["A", "B", "C", "D", "F", "G"],
};
const SEG_LINES: Record<string, [number, number, number, number]> = {
  A: [5, 5, 21, 5],
  F: [4, 8, 4, 17],
  B: [22, 8, 22, 17],
  G: [5, 18, 21, 18],
  E: [4, 19, 4, 28],
  C: [22, 19, 22, 28],
  D: [5, 31, 21, 31],
};

function segmentsMarkup(
  digit: string,
  color: string,
  ox: number,
  oy: number,
  lit = true,
  outline = "#142142",
): string {
  const on = new Set(SEGMENTS[digit] ?? []);
  const parts: string[] = [];
  for (const [key, [x1, y1, x2, y2]] of Object.entries(SEG_LINES)) {
    const isOn = on.has(key);
    if (isOn && lit) {
      parts.push(
        `<line x1="${ox + x1}" y1="${oy + y1}" x2="${ox + x2}" y2="${oy + y2}" stroke="${color}" stroke-width="7.4" stroke-linecap="round" opacity="0.22"/>`,
      );
      parts.push(
        `<line x1="${ox + x1}" y1="${oy + y1}" x2="${ox + x2}" y2="${oy + y2}" stroke="${color}" stroke-width="3.5" stroke-linecap="round"/>`,
      );
    } else {
      parts.push(
        `<line x1="${ox + x1}" y1="${oy + y1}" x2="${ox + x2}" y2="${oy + y2}" stroke="${isOn ? color : outline}" stroke-width="3.4" stroke-linecap="round" opacity="${isOn ? "0.55" : "0.9"}"/>`,
      );
    }
  }
  return parts.join("");
}

for (let d = 0; d <= 9; d++) {
  writeAsset(`digit_${d}.svg`, svg(26, 36, segmentsMarkup(String(d), "#7df9ff", 0, 0, true)));
}

writeAsset(
  "pip_dim.svg",
  svg(12, 14, `<rect x="1" y="1" width="10" height="12" rx="3" fill="#101a38" stroke="#22335f" stroke-width="1.4"/>`),
);
writeAsset(
  "pip_lit.svg",
  svg(
    12,
    14,
    `
<rect x="0.5" y="0.5" width="11" height="13" rx="3.2" fill="#52ffd0" opacity="0.26"/>
<rect x="1.5" y="1.5" width="9" height="11" rx="2.5" fill="#52ffd0"/>
<rect x="3" y="3" width="3" height="7" rx="1.2" fill="#eafffb" opacity="0.65"/>
`,
  ),
);

function heartPath(cx: number, cy: number): string {
  return `M ${cx} ${cy + 6.5} C ${cx - 2} ${cy + 3.5} ${cx - 9.5} ${cy + 1.5} ${cx - 9.5} ${cy - 3.5} C ${cx - 9.5} ${cy - 7.5} ${cx - 5} ${cy - 9} ${cx} ${cy - 5.2} C ${cx + 5} ${cy - 9} ${cx + 9.5} ${cy - 7.5} ${cx + 9.5} ${cy - 3.5} C ${cx + 9.5} ${cy + 1.5} ${cx + 2} ${cy + 3.5} ${cx} ${cy + 6.5} Z`;
}
for (let count = 0; count <= 3; count++) {
  const hearts: string[] = [];
  for (let i = 0; i < 3; i++) {
    const cx = 13 + i * 25;
    const cy = 11;
    if (i < count) {
      hearts.push(
        `<path d="${heartPath(cx, cy)}" fill="#ff4f9a" opacity="0.25" transform="translate(${cx} ${cy}) scale(1.18) translate(${-cx} ${-cy})"/>`,
        `<path d="${heartPath(cx, cy)}" fill="#ff4f9a" stroke="#ffc0e2" stroke-width="1.2"/>`,
      );
    } else {
      hearts.push(
        `<path d="${heartPath(cx, cy)}" fill="#160f28" stroke="#3b2a52" stroke-width="1.4"/>`,
      );
    }
  }
  writeAsset(`lives_${count}.svg`, svg(76, 22, hearts.join("")));
}

const COMBO_COLORS: Record<number, string> = {
  1: "#7df9ff",
  2: "#7df9ff",
  3: "#8dff7a",
  4: "#8dff7a",
  5: "#ffd23f",
  6: "#ffd23f",
  7: "#ff6be6",
  8: "#ff6be6",
};
for (let n = 1; n <= 8; n++) {
  const color = COMBO_COLORS[n]!;
  const x = `
<line x1="9" y1="12" x2="27" y2="28" stroke="#ff2bd6" stroke-width="8" stroke-linecap="round" opacity="0.2"/>
<line x1="27" y1="12" x2="9" y2="28" stroke="#ff2bd6" stroke-width="8" stroke-linecap="round" opacity="0.2"/>
<line x1="9" y1="12" x2="27" y2="28" stroke="#ff5ce6" stroke-width="4" stroke-linecap="round"/>
<line x1="27" y1="12" x2="9" y2="28" stroke="#ff5ce6" stroke-width="4" stroke-linecap="round"/>
`;
  writeAsset(
    `combo_${n}.svg`,
    svg(74, 40, `${x}${segmentsMarkup(String(n), color, 40, 2, true)}`),
  );
}

// ---------------------------------------------------------------------------
// SVG: full screen overlays
// ---------------------------------------------------------------------------

const titleScreen = svg(
  480,
  360,
  `
<defs>
  <linearGradient id="tfade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#04030d"/>
    <stop offset="0.55" stop-color="#0a0722"/>
    <stop offset="1" stop-color="#04030d"/>
  </linearGradient>
</defs>
<rect width="480" height="360" fill="url(#tfade)" opacity="0.86"/>
<circle cx="372" cy="96" r="150" fill="#ff2bd6" opacity="0.1"/>
<circle cx="92" cy="264" r="150" fill="#22e6ff" opacity="0.1"/>
<g stroke="#22e6ff" stroke-width="1" opacity="0.14">
${[24, 48, 72, 96].map((y) => `<line x1="0" y1="${y}" x2="480" y2="${y}"/>`).join("")}
${[288, 312, 336].map((y) => `<line x1="0" y1="${y}" x2="480" y2="${y}"/>`).join("")}
</g>
<path d="M16 26 L16 12 L30 12 M464 26 L464 12 L450 12 M16 334 L16 348 L30 348 M464 334 L464 348 L450 348" fill="none" stroke="#22e6ff" stroke-width="2" opacity="0.7"/>
<text x="240" y="44" text-anchor="middle" font-family="${SANS}" font-size="9.5" font-weight="bold" letter-spacing="3" fill="#63a9ff" opacity="0.85">SECTOR 07 // NEON GRID</text>
<path d="M240 54 L248 64 L240 74 L232 64 Z" fill="none" stroke="#ff2bd6" stroke-width="1.8" opacity="0.9"/>
<text x="236" y="112" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="74" font-weight="900" font-style="italic" letter-spacing="6" fill="#ff2bd6" opacity="0.75">NEON</text>
<text x="244" y="112" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="74" font-weight="900" font-style="italic" letter-spacing="6" fill="#22e6ff" opacity="0.8">NEON</text>
<text x="240" y="112" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="74" font-weight="900" font-style="italic" letter-spacing="6" fill="#f4fdff" stroke="#7df9ff" stroke-width="1">NEON</text>
<text x="236" y="184" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="74" font-weight="900" font-style="italic" letter-spacing="6" fill="#ff2bd6" opacity="0.75">FLUX</text>
<text x="244" y="184" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="74" font-weight="900" font-style="italic" letter-spacing="6" fill="#22e6ff" opacity="0.8">FLUX</text>
<text x="240" y="184" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="74" font-weight="900" font-style="italic" letter-spacing="6" fill="#f4fdff" stroke="#7df9ff" stroke-width="1">FLUX</text>
<text x="240" y="213" text-anchor="middle" font-family="${SANS}" font-size="13.5" font-weight="bold" letter-spacing="5" fill="#ff8bea">GRAVITY-FLIP ARCADE</text>
<rect x="68" y="230" width="344" height="82" rx="11" fill="#060a20" opacity="0.88" stroke="#2a5f9e" stroke-width="1.3"/>
<rect x="68" y="230" width="344" height="82" rx="11" fill="none" stroke="#22e6ff" stroke-width="6" opacity="0.08"/>
<text x="240" y="256" text-anchor="middle" font-family="${SANS}" font-size="19" font-weight="bold" letter-spacing="2.2" fill="#9dfbff">SPACE / CLICK TO START</text>
<text x="240" y="278" text-anchor="middle" font-family="${SANS}" font-size="10.2" font-weight="bold" letter-spacing="0.7" fill="#c7d4ff">FLIP GRAVITY: SPACE / UP / DOWN / CLICK</text>
<text x="240" y="297" text-anchor="middle" font-family="${SANS}" font-size="10.2" font-weight="bold" letter-spacing="0.7" fill="#c7d4ff">COLLECT 24 CORES / DODGE SPIKES / COMBO x8</text>
<text x="240" y="338" text-anchor="middle" font-family="sans-serif" font-size="10.8" fill="#ffa4ef">スペース / クリックで重力反転 ・ コアを24個集めてクリア</text>
`,
);
writeAsset("screen_title.svg", titleScreen);

const clearScreen = svg(
  480,
  360,
  `
<rect x="0" y="70" width="480" height="220" fill="#020b12" opacity="0.55"/>
<rect x="44" y="92" width="392" height="176" rx="16" fill="#03141a" opacity="0.95" stroke="#52ffd0" stroke-width="2.4"/>
<rect x="44" y="92" width="392" height="176" rx="16" fill="none" stroke="#52ffd0" stroke-width="9" opacity="0.14"/>
<path d="M58 110 L72 110 M408 110 L422 110 M58 250 L72 250 M408 250 L422 250" stroke="#52ffd0" stroke-width="2" opacity="0.7"/>
<text x="240" y="142" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="33" font-weight="900" letter-spacing="2" fill="#eafffb" stroke="#52ffd0" stroke-width="0.8">CORE STABILIZED</text>
<text x="240" y="168" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="bold" letter-spacing="6" fill="#81ffb7">MISSION CLEAR</text>
<line x1="104" y1="184" x2="376" y2="184" stroke="#1f6a5f" stroke-width="1.2"/>
<text x="240" y="208" text-anchor="middle" font-family="${SANS}" font-size="12.5" font-weight="bold" letter-spacing="2.4" fill="#bff5ff">24 / 24 CORES SECURED</text>
<text x="240" y="234" text-anchor="middle" font-family="${SANS}" font-size="11.5" font-weight="bold" letter-spacing="1.2" fill="#eafffb">SPACE / CLICK: RETRY  |  GREEN FLAG: TITLE</text>
<text x="240" y="252" text-anchor="middle" font-family="${SANS}" font-size="8" letter-spacing="2" fill="#6bd9c4" opacity="0.95">FLUX SYSTEM ONLINE</text>
<path d="M98 122 L104 130 L98 138 L92 130 Z M382 122 L388 130 L382 138 L376 130 Z" fill="#52ffd0" opacity="0.85"/>
`,
);
writeAsset("screen_clear.svg", clearScreen);

const gameoverScreen = svg(
  480,
  360,
  `
<rect x="0" y="70" width="480" height="220" fill="#0c020a" opacity="0.62"/>
<rect x="44" y="92" width="392" height="176" rx="16" fill="#170414" opacity="0.95" stroke="#ff2bd6" stroke-width="2.4"/>
<rect x="44" y="92" width="392" height="176" rx="16" fill="none" stroke="#ff2bd6" stroke-width="9" opacity="0.14"/>
<g opacity="0.6">
  <rect x="58" y="103" width="38" height="2.4" fill="#ff2bd6"/>
  <rect x="58" y="109" width="22" height="2" fill="#22e6ff"/>
  <rect x="392" y="251" width="32" height="2.4" fill="#ff2bd6"/>
  <rect x="402" y="257" width="22" height="2" fill="#22e6ff"/>
</g>
<text x="240" y="144" text-anchor="middle" font-family="'Arial Black', ${SANS}" font-size="39" font-weight="900" font-style="italic" letter-spacing="3" fill="#ffeaf8" stroke="#ff2bd6" stroke-width="1">SIGNAL LOST</text>
<text x="240" y="170" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="bold" letter-spacing="6" fill="#ff7bda">GAME OVER</text>
<line x1="104" y1="184" x2="376" y2="184" stroke="#6a1f5a" stroke-width="1.2"/>
<text x="240" y="208" text-anchor="middle" font-family="${SANS}" font-size="12" font-weight="bold" letter-spacing="2.2" fill="#ffc7f3">CORE SYNC INTERRUPTED</text>
<text x="240" y="234" text-anchor="middle" font-family="${SANS}" font-size="11.5" font-weight="bold" letter-spacing="1.2" fill="#fff1fb">SPACE / CLICK: RETRY  |  GREEN FLAG: TITLE</text>
<text x="240" y="252" text-anchor="middle" font-family="${SANS}" font-size="8" letter-spacing="2" fill="#ff9be8" opacity="0.95">RECONNECTING TO GRID</text>
`,
);
writeAsset("screen_gameover.svg", gameoverScreen);

writeAsset("flash_white.svg", svg(480, 360, `<rect width="480" height="360" fill="#ffffff"/>`));

// ---------------------------------------------------------------------------
// WAV synthesis (22050 Hz, mono, 16-bit PCM)
// ---------------------------------------------------------------------------

const SR = 22050;

interface SoundBuffer {
  data: Float64Array;
  add(startSec: number, samples: Float64Array): void;
}

function createBuffer(durationSec: number): SoundBuffer {
  const data = new Float64Array(Math.ceil(durationSec * SR));
  return {
    data,
    add(startSec, samples) {
      const offset = Math.round(startSec * SR);
      for (let i = 0; i < samples.length; i++) {
        const j = offset + i;
        if (j >= 0 && j < data.length) data[j] = data[j]! + samples[i]!;
      }
    },
  };
}

function synth(
  durationSec: number,
  fn: (t: number, progress: number) => number,
  envelope: (t: number, d: number) => number,
): Float64Array {
  const n = Math.max(1, Math.round(durationSec * SR));
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = fn(t, i / n) * envelope(t, durationSec);
  }
  return out;
}

const envPluck = (attack = 0.004, decay = 6) => (t: number, d: number) =>
  Math.min(1, t / attack) * Math.exp(-t * decay) * (t > d - 0.004 ? Math.max(0, (d - t) / 0.004) : 1);
const envSustain = (attack = 0.01, release = 0.08, decay = 1.5) => (t: number, d: number) => {
  const a = Math.min(1, t / attack);
  const r = t > d - release ? Math.max(0, (d - t) / release) : 1;
  return a * r * Math.exp(-t * decay);
};

const sine = (freq: number, phase = 0) => (t: number) => Math.sin(2 * Math.PI * freq * t + phase);
const triangle = (freq: number) => (t: number) => {
  const p = (t * freq) % 1;
  return 1 - 4 * Math.abs(p - 0.5);
};
const saw = (freq: number) => (t: number) => {
  const p = (t * freq) % 1;
  return 2 * p - 1;
};
const square = (freq: number, duty = 0.5) => (t: number) => ((t * freq) % 1 < duty ? 1 : -1);
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

function normalize(data: Float64Array, peak = 0.88): Float64Array {
  let max = 0;
  for (const v of data) max = Math.max(max, Math.abs(v));
  if (max === 0) return data;
  const gain = peak / max;
  for (let i = 0; i < data.length; i++) data[i] = data[i]! * gain;
  return data;
}

function fadeEdges(data: Float64Array, fadeInSec = 0.003, fadeOutSec = 0.008): Float64Array {
  const ni = Math.round(fadeInSec * SR);
  const no = Math.round(fadeOutSec * SR);
  for (let i = 0; i < ni && i < data.length; i++) data[i] = data[i]! * (i / ni);
  for (let i = 0; i < no && i < data.length; i++) {
    const idx = data.length - 1 - i;
    data[idx] = data[idx]! * (i / no);
  }
  return data;
}

function encodeWav(data: Float64Array): Uint8Array {
  const bytesPerSample = 2;
  const dataSize = data.length * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * bytesPerSample, 28);
  buf.writeUInt16LE(bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < data.length; i++) {
    const clamped = Math.max(-1, Math.min(1, data[i]!));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return new Uint8Array(buf);
}

function writeWav(name: string, data: Float64Array, peak = 0.82): void {
  writeAsset(name, encodeWav(normalize(fadeEdges(data), peak)));
}

let noiseState = 0x12345678;
function noise(): number {
  noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
  return (noiseState / 0xffffffff) * 2 - 1;
}

// --- SFX ---
{
  const dur = 0.16;
  const samples = synth(
    dur,
    (t, p) => {
      const f = 360 + 620 * p * p;
      const ph = 2 * Math.PI * (360 * t + (620 * (p * p * dur)) / 3);
      return Math.sin(ph) * 0.72 + saw(f) * 0.18 + noise() * 0.05;
    },
    envPluck(0.004, 11),
  );
  writeWav("flip.wav", samples, 0.7);
}

{
  const buf = createBuffer(0.3);
  const notes = [76, 81, 88]; // E5 A5 E6
  notes.forEach((n, i) => {
    const freq = midi(n);
    const s = synth(
      0.16,
      (t) => (triangle(freq)(t) * 0.55 + sine(freq * 2)(t) * 0.25 + square(freq, 0.25)(t) * 0.14),
      envPluck(0.003, 14),
    );
    buf.add(i * 0.055, s);
  });
  writeWav("collect.wav", buf.data, 0.78);
}

{
  const dur = 0.34;
  const samples = synth(
    dur,
    (t, p) => {
      const f = 190 - 130 * p;
      const thump = Math.sin(2 * Math.PI * (190 * t - (130 * p * t) / 2)) * 0.85;
      const grit = noise() * (1 - p) * 0.55;
      return thump * (1 - p * 0.4) + grit;
    },
    (t, d) => Math.min(1, t / 0.004) * Math.exp(-t * 5) * (t > d - 0.02 ? Math.max(0, (d - t) / 0.02) : 1),
  );
  writeWav("hit.wav", samples, 0.85);
}

{
  const buf = createBuffer(0.5);
  const notes = [69, 73, 76, 81]; // A4 C#5 E5 A5
  notes.forEach((n, i) => {
    const freq = midi(n);
    const s = synth(
      0.26,
      (t) => (square(freq, 0.35)(t) * 0.32 + triangle(freq)(t) * 0.5 + sine(freq * 2)(t) * 0.16),
      envPluck(0.004, 9),
    );
    buf.add(i * 0.07, s);
  });
  writeWav("start.wav", buf.data, 0.78);
}

{
  const buf = createBuffer(1.05);
  const notes = [72, 76, 79, 84, 79, 84, 88]; // C5 E5 G5 C6 G5 C6 E6
  notes.forEach((n, i) => {
    const freq = midi(n);
    const dur = i === notes.length - 1 ? 0.55 : 0.22;
    const s = synth(
      dur,
      (t) => (square(freq, 0.4)(t) * 0.24 + triangle(freq)(t) * 0.5 + sine(freq * 2)(t) * 0.22),
      envPluck(0.004, 7),
    );
    buf.add(i * 0.095, s);
  });
  // Sparkle tail
  for (let k = 0; k < 5; k++) {
    const freq = midi(96 + [0, 4, 7, 12, 16][k]!);
    const s = synth(0.25, (t) => sine(freq)(t) * 0.14, envPluck(0.002, 18));
    buf.add(0.52 + k * 0.07, s);
  }
  writeWav("clear.wav", buf.data, 0.82);
}

{
  const buf = createBuffer(1.05);
  const notes = [69, 65, 62, 57]; // A4 F4 D4 A3
  notes.forEach((n, i) => {
    const freq = midi(n);
    const dur = i === notes.length - 1 ? 0.6 : 0.25;
    const s = synth(
      dur,
      (t) => {
        const vib = Math.sin(2 * Math.PI * 5 * t) * 0.4;
        return (
          saw(freq * 2 ** (vib / 24))(t) * 0.3 +
          triangle(freq * 2 ** (vib / 24))(t) * 0.45 +
          sine(freq * 0.5)(t) * 0.25
        );
      },
      envSustain(0.008, 0.12, 2.6),
    );
    buf.add(i * 0.19, s);
  });
  writeWav("gameover.wav", buf.data, 0.8);
}

// --- BGM loop: 128 BPM, 4 bars (7.5 s), Am - F - C - G ---
{
  const bpm = 128;
  const beat = 60 / bpm;
  const bars = 4;
  const total = bars * 4 * beat; // 7.5
  const buf = createBuffer(total);
  const chords = [
    { root: 45, tones: [57, 60, 64, 69] }, // Am: A2 + A3 C4 E4 A4
    { root: 41, tones: [53, 57, 60, 65] }, // F
    { root: 48, tones: [55, 60, 64, 67] }, // C
    { root: 43, tones: [55, 59, 62, 67] }, // G
  ];
  for (let bar = 0; bar < bars; bar++) {
    const chord = chords[bar]!;
    const barStart = bar * 4 * beat;
    // Bass: driving eighths
    for (let i = 0; i < 8; i++) {
      const step = i * (beat / 2);
      const n = chord.root + (i % 4 === 2 ? 12 : 0);
      const freq = midi(n);
      const s = synth(
        0.21,
        (t) => (saw(freq)(t) * 0.42 + square(freq, 0.45)(t) * 0.24 + sine(freq)(t) * 0.5),
        envPluck(0.006, 8),
      );
      buf.add(barStart + step, s.map((v) => v * 0.42));
    }
    // Pad: sustained chord
    const pad = synth(
      4 * beat,
      (t) => {
        let v = 0;
        for (const n of chord.tones.slice(1)) {
          const f = midi(n);
          v += saw(f * 1.003)(t) * 0.9 + saw(f * 0.997)(t) * 0.9;
        }
        return v * 0.06;
      },
      (t, d) => {
        const attack = Math.min(1, t / 0.12);
        const rel = t > d - 0.12 ? Math.max(0, (d - t) / 0.12) : 1;
        return attack * rel;
      },
    );
    buf.add(barStart, pad);
    // Arp lead: 16ths
    const pattern = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 1];
    for (let i = 0; i < 16; i++) {
      const step = i * (beat / 4);
      const tone = chord.tones[pattern[i]! % chord.tones.length]!;
      const n = tone + (bar === 3 && i >= 12 ? 12 : 0);
      const freq = midi(n);
      const s = synth(
        0.16,
        (t) => (
          square(freq, 0.3)(t) * 0.24 +
          triangle(freq)(t) * 0.45 +
          sine(freq * 2)(t) * 0.15
        ),
        envPluck(0.003, 16),
      );
      buf.add(barStart + step, s.map((v) => v * 0.16));
      // Slap-back echo
      buf.add(barStart + step + beat * 0.75, s.map((v) => v * 0.055));
    }
    // Drums
    for (let b = 0; b < 4; b++) {
      const t0 = barStart + b * beat;
      // Kick
      const kick = synth(
        0.18,
        (t, p) => {
          const f = 150 - 105 * p;
          return Math.sin(2 * Math.PI * (150 * t - (105 * p * t) / 2)) * 0.8;
        },
        envPluck(0.002, 18),
      );
      buf.add(t0, kick.map((v) => v * 0.55));
      if (b % 2 === 1) {
        // Snare-ish noise
        const snare = synth(0.14, () => noise(), envPluck(0.002, 22));
        buf.add(t0, snare.map((v) => v * 0.13));
      }
      // Off-beat hats
      for (let h = 0; h < 2; h++) {
        const hat = synth(
          0.045,
          () => noise() * (h === 0 ? 0.7 : 1),
          envPluck(0.001, 55),
        );
        buf.add(t0 + beat * 0.25 + h * beat * 0.5, hat.map((v) => v * 0.055));
      }
    }
  }
  writeWav("bgm.wav", buf.data, 0.78);
}

console.log(`Generated assets in ${assetsDir}`);
