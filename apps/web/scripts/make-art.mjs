// Draws the demo catalog's product pictures as SVG. Run: node scripts/make-art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../public/products/", import.meta.url));
mkdirSync(out, { recursive: true });

const C = { indigo: "#2A3A8C", red: "#D2293D", green: "#1F7A52", yellow: "#F0B429", natural: "#D9B98A", white: "#F7F5EF", black: "#24262E", clay: "#B65A3A", sky: "#7FA8D9", brass: "#C99A3A" };
const G = { blue: "#DCE4F6", rose: "#F9DEDC", mint: "#D6ECDF", butter: "#FAEBBE", stone: "#E6E4EC" };

const mix = (hex, to, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + parseInt(to.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const dark = (c, t = 0.22) => mix(c, "#101430", t);
const light = (c, t = 0.3) => mix(c, "#ffffff", t);
const shadow = (cx, cy, rx, ry = rx * 0.13) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#1b2350" opacity=".16"/>`;
const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Woven gamcha check: two sets of translucent bands crossing. */
const check = (id, base, a, b, s = 80) => `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><rect width="${s}" height="${s}" fill="${base}"/><g opacity=".78"><rect width="${s * 0.45}" height="${s}" fill="${a}"/><rect x="${s * 0.68}" width="${s * 0.08}" height="${s}" fill="${b}"/></g><g opacity=".5"><rect width="${s}" height="${s * 0.45}" fill="${a}"/><rect y="${s * 0.68}" width="${s}" height="${s * 0.08}" fill="${b}"/></g></pattern>`;
const weave = (id, c, s = 16) => `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><rect width="${s}" height="${s}" fill="${c}"/><path d="M0 ${s / 4}H${s / 2}M${s / 2} ${(s * 3) / 4}H${s}" stroke="${dark(c, 0.18)}" stroke-width="${s / 4}"/><path d="M${s / 4} ${s / 2}V${s}M${(s * 3) / 4} 0V${s / 2}" stroke="${light(c, 0.22)}" stroke-width="${s / 4}"/></pattern>`;
const flower = (x, y, r, a, b) => `<g transform="translate(${x} ${y})">${range(6).map((i) => `<ellipse rx="${r * 0.3}" ry="${r * 0.55}" cy="${-r * 0.62}" transform="rotate(${i * 60})" fill="${a}"/>`).join("")}<circle r="${r * 0.26}" fill="${b}"/></g>`;

const shirtBody = "M285 250 L170 320 L112 545 L215 580 L240 480 V850 H560 V480 L585 580 L688 545 L630 320 L515 250 Q400 320 285 250Z";
const drawings = {
  "check-shirt": (c) => ({
    defs: check("p", C.white, c, c === C.red ? C.green : C.red, 74),
    body: `${shadow(400, 878, 190)}<path d="${shirtBody}" fill="url(#p)"/><path d="M240 480V850M560 480V850" stroke="${dark(c)}" stroke-width="5" opacity=".5"/><path d="M285 250 L400 372 L515 250 L470 226 H330Z" fill="${dark(c, 0.35)}"/><path d="M285 250 L330 226 L400 372 L342 402Z M515 250 L470 226 L400 372 L458 402Z" fill="${c}"/><path d="M400 372V850" stroke="${C.white}" stroke-width="22"/>${range(6).map((i) => `<circle cx="400" cy="${428 + i * 74}" r="7" fill="${dark(c)}"/>`).join("")}<path d="M455 470h72v78l-36 18-36-18z" fill="${c}" opacity=".85"/>`,
  }),
  "khadi-tee": (c) => ({
    body: `${shadow(400, 858, 190)}<path d="M290 262 L160 335 L118 520 L232 556 L250 500 V830 H550 V500 L568 556 L682 520 L640 335 L510 262 Q400 350 290 262Z" fill="${c}"/><path d="M290 262Q400 350 510 262L488 250Q400 318 312 250Z" fill="${dark(c, 0.3)}"/><path d="M250 500V400M550 500V400" stroke="${dark(c)}" stroke-width="6" stroke-linecap="round"/><path d="M250 806H550M126 486L240 522M674 486L560 522" stroke="${light(c, 0.35)}" stroke-width="4" stroke-dasharray="10 8"/>${flower(480, 440, 34, light(c, 0.75), C.yellow)}`,
  }),
  "handloom-scarf": (c) => ({
    defs: check("p", C.white, c, C.yellow, 64),
    body: `${shadow(400, 880, 210)}<path d="M262 250Q400 160 538 250L560 420Q400 330 240 420Z" fill="${dark(c, 0.3)}"/><path d="M240 300Q400 470 560 300L590 440Q470 590 330 560L240 470Z" fill="url(#p)"/><path d="M300 520L450 500L500 820L330 838Z" fill="url(#p)"/><path d="M300 520L450 500L456 540Q380 590 306 562Z" fill="${dark(c)}" opacity=".45"/><path d="M430 530L540 480L640 760L520 806Z" fill="url(#p)"/>${range(11).map((i) => `<path d="M${334 + i * 16.4} ${838 - i * 1.6}v38" stroke="${c}" stroke-width="5"/>`).join("")}${range(8).map((i) => `<path d="M${524 + i * 16} ${804 - i * 6}l12 34" stroke="${c}" stroke-width="5"/>`).join("")}`,
  }),
  "jute-tote": (c) => ({
    defs: weave("p", C.natural, 18),
    body: `${shadow(400, 868, 230)}<path d="M290 440Q280 190 400 190T510 440" fill="none" stroke="${dark(c, 0.3)}" stroke-width="24"/><path d="M180 420H620L654 860H146Z" fill="url(#p)"/><path d="M168 590H632L648 780H152Z" fill="${c}"/><path d="M290 480Q280 230 400 230T510 480" fill="none" stroke="${c}" stroke-width="24"/><path d="M272 470h36v44h-36zM492 470h36v44h-36z" fill="${c}"/>${range(5).map((i) => flower(224 + i * 88, 685, 40, C.white, C.yellow)).join("")}`,
  }),
  "canvas-backpack": (c) => ({
    body: `${shadow(400, 878, 210)}<path d="M340 250Q340 180 400 180T460 250" fill="none" stroke="${dark(c, 0.35)}" stroke-width="20"/><rect x="205" y="240" width="390" height="630" rx="110" fill="${c}"/><path d="M205 440H595V350Q595 240 485 240H315Q205 240 205 350Z" fill="${light(c, 0.14)}"/><path d="M205 440H595" stroke="${dark(c)}" stroke-width="7"/><rect x="250" y="560" width="300" height="250" rx="34" fill="${dark(c, 0.16)}"/><path d="M250 640H550" stroke="${light(c, 0.3)}" stroke-width="6" stroke-dasharray="12 8"/>${[300, 476].map((x) => `<rect x="${x}" y="380" width="26" height="150" fill="${C.natural}"/><rect x="${x - 9}" y="462" width="44" height="34" rx="5" fill="none" stroke="${C.brass}" stroke-width="8"/>`).join("")}<path d="M176 480Q150 640 200 800" fill="none" stroke="${dark(c, 0.35)}" stroke-width="26" stroke-linecap="round"/>`,
  }),
  "zip-pouch": (c) => ({
    body: `${shadow(400, 748, 240)}<path d="M160 370H640L668 700Q668 740 628 740H172Q132 740 132 700Z" fill="${c}"/><path d="M160 370H640L644 420H156Z" fill="${dark(c, 0.3)}"/><path d="M170 396H630" stroke="${C.brass}" stroke-width="10" stroke-dasharray="7 6"/><rect x="596" y="384" width="26" height="72" rx="13" fill="${C.brass}"/>${range(3).flatMap((r) => range(6 - (r % 2)).map((i) => flower(205 + (r % 2) * 40 + i * 78, 492 + r * 84, 27, r % 2 ? C.white : light(c, 0.55), C.yellow))).join("")}`,
  }),
  "clay-jug": (c) => ({
    body: `${shadow(400, 868, 180)}<path d="M340 330Q180 420 180 610T300 862H500Q620 800 620 610T460 330L470 210H330Z" fill="${c}"/><path d="M460 330L470 210H410Q440 420 520 500T500 862Q620 800 620 610T460 330Z" fill="${dark(c, 0.18)}"/><ellipse cx="400" cy="210" rx="78" ry="20" fill="${dark(c, 0.45)}"/><path d="M322 210Q322 184 400 184T478 210Q478 236 400 236T322 210Z" fill="none" stroke="${light(c, 0.18)}" stroke-width="14"/><path d="M188 560Q400 650 612 560M184 640Q400 730 616 640" fill="none" stroke="${C.white}" stroke-width="9"/>${range(9).map((i) => { const x = 215 + i * 46; const y = 648 - ((x - 400) / 200) ** 2 * 44 + 2; return `<path d="M${x} ${y - 26}l14 22-14 22-14-22z" fill="${C.white}"/>`; }).join("")}`,
  }),
  "tea-glasses": () => ({
    body: [[250, 800], [400, 860], [550, 800]].map(([x, y]) => `${shadow(x, y + 4, 92)}<path d="M${x - 70} ${y - 240}L${x - 52} ${y}H${x + 52}L${x + 70} ${y - 240}Z" fill="#ffffff" opacity=".55"/><path d="M${x - 65} ${y - 180}L${x - 50} ${y - 14}H${x + 50}L${x + 65} ${y - 180}Z" fill="#C06A2B"/><ellipse cx="${x}" cy="${y - 180}" rx="65" ry="13" fill="#DE9450"/>${range(5).map((i) => `<path d="M${x - 44 + i * 22} ${y - 120}L${x - 36 + i * 18} ${y - 6}" stroke="#ffffff" stroke-width="6" opacity=".5"/>`).join("")}<ellipse cx="${x}" cy="${y - 240}" rx="70" ry="14" fill="none" stroke="#fff" stroke-width="6"/>`).join("") + `<path d="M370 520q-30-50 0-100t0-100M430 520q-30-50 0-100t0-100" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round" opacity=".8"/>`,
  }),
  "tiffin-carrier": (c) => ({
    body: `${shadow(400, 872, 190)}<path d="M212 860V300Q212 200 312 200H488Q588 200 588 300V860" fill="none" stroke="#8d93a6" stroke-width="20"/><rect x="330" y="172" width="140" height="44" rx="22" fill="${C.black}"/>${[330, 500, 670].map((y, i) => `<rect x="232" y="${y}" width="336" height="${i === 2 ? 190 : 162}" rx="20" fill="${c}"/><rect x="500" y="${y}" width="68" height="${i === 2 ? 190 : 162}" rx="20" fill="${dark(c, 0.18)}"/><rect x="224" y="${y - 6}" width="352" height="18" rx="9" fill="${C.black}"/>${range(3).map((k) => flower(290 + k * 90, y + 92, 34, k % 2 ? C.white : light(c, 0.7), C.yellow)).join("")}`).join("")}<path d="M240 324Q250 262 400 262T560 324Z" fill="${light(c, 0.15)}"/><circle cx="400" cy="256" r="16" fill="${C.black}"/>`,
  }),
  "enamel-plates": (c) => ({
    body: `${shadow(400, 760, 250, 30)}${[[430, 590, 0.95], [370, 520, 1]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="245" fill="${c}"/><circle r="230" fill="${C.white}"/><circle r="165" fill="none" stroke="${c}" stroke-width="8"/>${range(16).map((i) => `<path d="M0-222l15 24-15 24-15-24z" transform="rotate(${i * 22.5})" fill="${c}"/>`).join("")}${flower(0, 0, 100, c, C.yellow)}</g>`).join("")}`,
  }),
  "hurricane-lantern": (c) => ({
    body: `${shadow(400, 880, 180)}<path d="M250 420Q190 220 400 150T550 420" fill="none" stroke="#8d93a6" stroke-width="12"/><path d="M262 400V780M538 400V780" stroke="${dark(c)}" stroke-width="24"/><path d="M300 330H500L530 400H270Z" fill="${c}"/><rect x="345" y="256" width="110" height="80" rx="12" fill="${dark(c)}"/><path d="M310 410Q240 560 320 690H480Q560 560 490 410Z" fill="#fff" opacity=".65"/><path d="M400 500Q452 590 400 656Q348 590 400 500Z" fill="${C.yellow}"/><path d="M400 566Q424 610 400 646Q376 610 400 566Z" fill="#fff6d8"/><rect x="312" y="686" width="176" height="44" rx="8" fill="${dark(c)}"/><path d="M250 764Q250 726 290 726H510Q550 726 550 764L575 872H225Z" fill="${c}"/><path d="M470 726H510Q550 726 550 764L575 872H500Z" fill="${dark(c, 0.18)}"/><circle cx="566" cy="800" r="18" fill="${C.brass}"/>`,
  }),
  "cane-pendant": (c) => ({
    defs: weave("p", c, 26),
    body: `<path d="M400 0V260" stroke="${C.black}" stroke-width="8"/><rect x="374" y="236" width="52" height="70" rx="10" fill="${C.black}"/><path d="M330 300H470Q640 420 668 660H132Q160 420 330 300Z" fill="url(#p)"/><ellipse cx="400" cy="660" rx="268" ry="40" fill="${dark(c, 0.4)}"/><ellipse cx="400" cy="664" rx="80" ry="22" fill="#fff3cf"/><path d="M132 660Q400 740 668 660" fill="none" stroke="${dark(c, 0.25)}" stroke-width="16"/><path d="M190 730L110 1000H690L610 730Q400 780 190 730Z" fill="#fff3cf" opacity=".5"/>`,
  }),
  "desk-lamp": (c) => ({
    body: `${shadow(420, 872, 200)}<path d="M250 850H590Q590 810 540 810H300Q250 810 250 850Z" fill="${c}"/><rect x="250" y="846" width="340" height="22" rx="8" fill="${dark(c)}"/><path d="M420 812L300 540L470 320" fill="none" stroke="${C.black}" stroke-width="18" stroke-linejoin="round"/><circle cx="300" cy="540" r="24" fill="${C.brass}"/><g transform="rotate(38 470 320)"><path d="M420 250H520L590 420H350Z" fill="${c}"/><path d="M480 250H520L590 420H510Z" fill="${dark(c, 0.18)}"/><rect x="436" y="206" width="68" height="50" rx="12" fill="${dark(c)}"/><ellipse cx="470" cy="420" rx="120" ry="20" fill="#fff3cf"/></g>`,
  }),
  "nakshi-cushion": (c) => ({
    body: `${shadow(400, 818, 250)}<path d="M150 270Q400 310 650 270Q610 530 650 800Q400 760 150 800Q190 530 150 270Z" fill="${c}"/><path d="M196 316Q400 346 604 316Q574 530 604 754Q400 724 196 754Q226 530 196 316Z" fill="none" stroke="${C.white}" stroke-width="6" stroke-dasharray="14 9"/>${flower(400, 535, 128, C.white, C.yellow)}${[[270, 400], [530, 400], [270, 670], [530, 670]].map(([x, y]) => flower(x, y, 46, C.yellow, C.white)).join("")}${range(12).map((i) => `<path d="M400 372v26" transform="rotate(${i * 30} 400 535)" stroke="${light(c, 0.6)}" stroke-width="7" stroke-linecap="round"/>`).join("")}`,
  }),
  "cane-stool": (c) => ({
    defs: weave("p", C.natural, 22),
    body: `${shadow(400, 862, 220)}${range(9).map((i) => { const x = 210 + i * 47.5; const m = 400 + (x - 400) * 0.62; return `<path d="M${x} 360Q${m} 600 ${x} 846M${x} 360L${800 - x} 846" stroke="${i % 2 ? C.natural : dark(C.natural, 0.2)}" stroke-width="13" fill="none"/>`; }).join("")}<rect x="262" y="582" width="276" height="42" rx="18" fill="${c}"/><ellipse cx="400" cy="848" rx="208" ry="26" fill="none" stroke="${c}" stroke-width="24"/><path d="M180 350V382Q400 470 620 382V350Z" fill="${c}"/><ellipse cx="400" cy="350" rx="220" ry="62" fill="url(#p)"/><ellipse cx="400" cy="350" rx="220" ry="62" fill="none" stroke="${c}" stroke-width="16"/>`,
  }),
  "woven-mat": (c) => ({
    defs: weave("p", C.natural, 28),
    body: `${shadow(400, 852, 280, 24)}<g transform="rotate(-8 400 540)"><rect x="170" y="230" width="460" height="600" fill="url(#p)"/><rect x="170" y="230" width="460" height="600" fill="none" stroke="${c}" stroke-width="28"/>${range(3).flatMap((r) => range(2).map((k) => `<path transform="translate(${285 + k * 230} ${350 + r * 180})" d="M0-74L74 0L0 74L-74 0Z M0-38L38 0L0 38L-38 0Z" fill="${c}" fill-rule="evenodd"/>`)).join("")}</g><g transform="rotate(-8 400 540)"><rect x="150" y="196" width="500" height="58" rx="29" fill="${dark(C.natural, 0.1)}"/><circle cx="179" cy="225" r="16" fill="${c}"/></g>`,
  }),
};

/** product -> ground, then color name -> hex. The seed script uses the same names. */
const catalog = {
  "check-shirt": ["butter", { Indigo: C.indigo, Red: C.red, Green: C.green }],
  "khadi-tee": ["rose", { Indigo: C.indigo, White: C.white, Black: C.black }],
  "handloom-scarf": ["blue", { Red: C.red, Green: C.green }],
  "jute-tote": ["mint", { Indigo: C.indigo, Red: C.red }],
  "canvas-backpack": ["rose", { Green: C.green, Indigo: C.indigo }],
  "zip-pouch": ["butter", { Red: C.red, Indigo: C.indigo }],
  "clay-jug": ["blue", { Clay: C.clay }],
  "tea-glasses": ["mint", { Clear: C.sky }],
  "tiffin-carrier": ["butter", { Red: C.red, Green: C.green }],
  "enamel-plates": ["rose", { Indigo: C.indigo, Red: C.red }],
  "hurricane-lantern": ["blue", { Red: C.red, Green: C.green }],
  "cane-pendant": ["stone", { Natural: C.natural }],
  "desk-lamp": ["mint", { Yellow: C.yellow, Indigo: C.indigo }],
  "nakshi-cushion": ["stone", { Red: C.red, Indigo: C.indigo }],
  "cane-stool": ["blue", { Red: C.red, Green: C.green }],
  "woven-mat": ["rose", { Green: C.green }],
};
const svg = (view, ground, { defs = "", body }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="800" height="1000"><defs>${defs}</defs><rect width="800" height="1000" fill="${ground}"/>${body}</svg>`;

for (const [name, [ground, colors]] of Object.entries(catalog))
  for (const [color, hex] of Object.entries(colors)) {
    const art = drawings[name](hex);
    writeFileSync(`${out}${name}-${color.toLowerCase()}.svg`, svg("0 0 800 1000", G[ground], art));
    writeFileSync(`${out}${name}-${color.toLowerCase()}-detail.svg`, svg("240 380 320 400", G[ground], art));
  }

// Cut-outs without a ground, for the homepage cloth.
for (const [name, color] of [["jute-tote", C.red], ["hurricane-lantern", C.green], ["clay-jug", C.clay], ["cane-stool", C.red]])
  writeFileSync(`${out}cutout-${name}.svg`, svg("90 120 620 780", "none", drawings[name](color)).replace('width="800" height="1000"', 'width="620" height="780"'));
