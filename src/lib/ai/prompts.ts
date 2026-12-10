import type { GarmentCategory } from "./types";

const CATEGORY_EN: Record<GarmentCategory, string> = {
  haut: "top",
  bas: "bottom (skirt or trousers)",
  robe: "dress",
  ensemble: "two-piece outfit",
  autre: "garment",
};

/**
 * Consigne d'essayage pour les moteurs « à consigne » (Gemini, GPT Image).
 * En anglais : ces modèles suivent mieux les consignes en anglais.
 */
export function tryOnPrompt(opts: {
  category: GarmentCategory;
  garmentImageCount: number;
  description?: string;
}): string {
  const g = CATEGORY_EN[opts.category];
  const garmentRef =
    opts.garmentImageCount > 1
      ? `Images 2 to ${opts.garmentImageCount + 1} show the SAME ${g} from different angles (front, back, sides, fabric detail).`
      : `Image 2 shows the ${g}.`;
  return [
    "Virtual try-on. Image 1 is a photo of a real person.",
    garmentRef,
    `Generate one photorealistic full-body image of the person from image 1 wearing exactly this ${g}.`,
    "Keep the person identical: same face, skin tone, hair, body shape and proportions, pose and background.",
    "Reproduce the garment faithfully: same fabric print and pattern (including African wax prints) at the same scale,",
    "same colours, cut, neckline, sleeves, length and embellishments. Do not invent or simplify the pattern.",
    "Replace only the clothing covered by the garment; keep other clothing unchanged. Natural fit and lighting.",
    opts.description ? `Garment description: ${opts.description}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
