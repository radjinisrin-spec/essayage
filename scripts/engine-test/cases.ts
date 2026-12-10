import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import type { GarmentCategory, ImageData } from "../../src/lib/ai/types";

/**
 * Un cas de test = un dossier :
 *   test-cases/<id>/person.jpg        photo de la personne (corps entier)
 *   test-cases/<id>/garment.jpg       photo principale du vêtement (face)
 *   test-cases/<id>/garment-2.jpg …   autres angles (optionnel)
 *   test-cases/<id>/case.json         { "category": "robe", "fabric": "wax", "description": "...", "notes": "..." }
 */
const metaSchema = z.object({
  category: z.enum(["haut", "bas", "robe", "ensemble", "autre"]).default("autre"),
  fabric: z.string().max(40).default("inconnu"),
  description: z.string().max(300).optional(),
  notes: z.string().max(500).optional(),
});

export interface TestCase {
  id: string;
  dir: string;
  personFile: string;
  garmentFiles: string[];
  category: GarmentCategory;
  fabric: string;
  description?: string;
  notes?: string;
}

const IMG = /\.(jpe?g|png|webp)$/i;

export function loadCases(root: string): { cases: TestCase[]; problems: string[] } {
  const cases: TestCase[] = [];
  const problems: string[] = [];
  if (!existsSync(root)) return { cases, problems: [`Dossier introuvable : ${root}`] };
  for (const id of readdirSync(root).sort()) {
    const dir = path.join(root, id);
    if (!statSync(dir).isDirectory()) continue;
    const files = readdirSync(dir);
    const person = files.find((f) => /^person\./i.test(f) && IMG.test(f));
    const main = files.find((f) => /^garment\./i.test(f) && IMG.test(f));
    const extra = files
      .filter((f) => /^garment-.+/i.test(f) && IMG.test(f))
      .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
    if (!person) problems.push(`${id} : photo "person.jpg" manquante`);
    if (!main) problems.push(`${id} : photo "garment.jpg" manquante`);
    if (!person || !main) continue;
    let meta: z.infer<typeof metaSchema>;
    try {
      const raw = files.includes("case.json") ? JSON.parse(readFileSync(path.join(dir, "case.json"), "utf8")) : {};
      meta = metaSchema.parse(raw);
    } catch (e) {
      problems.push(`${id} : case.json invalide (${(e as Error).message.slice(0, 120)})`);
      continue;
    }
    cases.push({
      id,
      dir,
      personFile: path.join(dir, person),
      garmentFiles: [main, ...extra].map((f) => path.join(dir, f)),
      ...meta,
    });
  }
  return { cases, problems };
}

/**
 * Prépare une image avant envoi : redresse selon l'orientation EXIF, réduit à 1536 px max,
 * ré-encode en JPEG. Le ré-encodage SUPPRIME les métadonnées (position GPS, appareil…).
 */
export async function prepareImage(file: string, maxEdge = 1536): Promise<ImageData> {
  const data = await sharp(file)
    .rotate()
    .resize(maxEdge, maxEdge, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer();
  return { data, mimeType: "image/jpeg" };
}

/** Miniature pour le rapport (légère, pour téléphone). */
export async function thumbnail(input: Buffer | string, maxEdge = 640): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize(maxEdge, maxEdge, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 78 })
    .toBuffer();
}
