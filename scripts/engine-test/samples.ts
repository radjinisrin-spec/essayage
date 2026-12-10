/**
 * Crée 3 cas de test SYNTHÉTIQUES (dessins simples, aucune vraie personne) dans test-cases/.
 * Ils servent seulement à vérifier que le banc d'essai et le rapport fonctionnent.
 * Pour la vraie évaluation, il faut de vraies photos (voir README).
 *
 *   npm run engine-test:samples
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const W = 640;
const H = 960;

function personSvg(skin: string, bg: string, body: number) {
  const bw = 120 * body;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="100%" height="100%" fill="${bg}"/>
  <circle cx="${W / 2}" cy="150" r="62" fill="${skin}"/>
  <rect x="${W / 2 - 22}" y="205" width="44" height="40" fill="${skin}"/>
  <rect x="${W / 2 - bw / 2}" y="240" rx="40" width="${bw}" height="330" fill="#d6d3d1"/>
  <rect x="${W / 2 - bw / 2 - 42}" y="255" rx="20" width="40" height="280" fill="${skin}"/>
  <rect x="${W / 2 + bw / 2 + 2}" y="255" rx="20" width="40" height="280" fill="${skin}"/>
  <rect x="${W / 2 - 60}" y="560" rx="20" width="52" height="340" fill="${skin}"/>
  <rect x="${W / 2 + 8}" y="560" rx="20" width="52" height="340" fill="${skin}"/>
  <text x="20" y="${H - 20}" font-family="sans-serif" font-size="22" fill="#57534e">IMAGE SYNTHÉTIQUE — personne</text>
</svg>`;
}

function waxPattern(c1: string, c2: string, c3: string) {
  return `<defs><pattern id="p" width="80" height="80" patternUnits="userSpaceOnUse">
    <rect width="80" height="80" fill="${c1}"/>
    <circle cx="40" cy="40" r="30" fill="${c2}"/><circle cx="40" cy="40" r="18" fill="${c3}"/>
    <circle cx="40" cy="40" r="7" fill="${c1}"/><circle cx="0" cy="0" r="12" fill="${c3}"/>
    <circle cx="80" cy="80" r="12" fill="${c3}"/><circle cx="80" cy="0" r="12" fill="${c3}"/><circle cx="0" cy="80" r="12" fill="${c3}"/>
  </pattern></defs>`;
}

function dressSvg(view: string, fill: string, defs = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  ${defs}<rect width="100%" height="100%" fill="#ffffff"/>
  <path d="M250 120 L390 120 L420 260 L520 840 L120 840 L220 260 Z" fill="${fill}" stroke="#44403c" stroke-width="3"/>
  <path d="M250 120 L190 240 L230 260 Z M390 120 L450 240 L410 260 Z" fill="${fill}" stroke="#44403c" stroke-width="3"/>
  <text x="20" y="${H - 20}" font-family="sans-serif" font-size="22" fill="#57534e">IMAGE SYNTHÉTIQUE — ${view}</text>
</svg>`;
}

function topSvg(fill: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <path d="M220 250 L420 250 L520 360 L470 410 L430 370 L430 650 L210 650 L210 370 L170 410 L120 360 Z" fill="${fill}" stroke="#44403c" stroke-width="3"/>
  <text x="20" y="${H - 20}" font-family="sans-serif" font-size="22" fill="#57534e">IMAGE SYNTHÉTIQUE — haut uni</text>
</svg>`;
}

async function png(svg: string, file: string) {
  writeFileSync(file, await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer());
}

export async function createSamples(root: string) {
  const wax = waxPattern("#f59e0b", "#1d4ed8", "#dc2626");
  const cases = [
    {
      id: "exemple-01-robe-wax",
      meta: { category: "robe", fabric: "wax", description: "robe longue évasée en wax orange, bleu et rouge" },
      person: personSvg("#8d5524", "#e7e5e4", 1),
      garments: [
        dressSvg("robe face", "url(#p)", wax),
        dressSvg("robe dos", "url(#p)", wax),
        dressSvg("robe côté", "url(#p)", wax),
      ],
    },
    {
      id: "exemple-02-haut-uni",
      meta: { category: "haut", fabric: "uni", description: "haut ample vert émeraude" },
      person: personSvg("#5c3a1e", "#dbeafe", 1.3),
      garments: [topSvg("#047857")],
    },
    {
      id: "exemple-03-robe-bazin",
      meta: { category: "robe", fabric: "bazin", description: "robe bazin violet" },
      person: personSvg("#c68642", "#fef3c7", 0.85),
      garments: [dressSvg("robe face", "#6d28d9"), dressSvg("robe détail", "#7c3aed")],
    },
  ];
  for (const c of cases) {
    const dir = path.join(root, c.id);
    mkdirSync(dir, { recursive: true });
    await png(c.person, path.join(dir, "person.jpg"));
    for (const [i, g] of c.garments.entries()) {
      await png(g, path.join(dir, i === 0 ? "garment.jpg" : `garment-${i + 1}.jpg`));
    }
    writeFileSync(path.join(dir, "case.json"), JSON.stringify({ ...c.meta, notes: "exemple synthétique" }, null, 2));
  }
  return cases.map((c) => c.id);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createSamples("test-cases").then((ids) => console.log(`Exemples créés dans test-cases/ : ${ids.join(", ")}`));
}
