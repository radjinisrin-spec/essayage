import sharp from "sharp";
import { type ImageProvider, ProviderError, type TryOnRequest } from "../types";

/**
 * Moteur de SIMULATION, gratuit et hors ligne : colle le vêtement à côté de la personne
 * avec la mention « SIMULATION ». Sert uniquement à tester le banc d'essai et le rapport.
 */
export function mockProvider(opts: { delayMs?: number; failEvery?: number } = {}): ImageProvider {
  let calls = 0;
  return {
    id: "simulation",
    label: "Simulation (gratuit, hors ligne)",
    model: "mock",
    maxGarmentImages: 6,
    estimateTryOnCostUsd: () => 0,
    async generateTryOn(req: TryOnRequest) {
      calls++;
      const started = Date.now();
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      if (opts.failEvery && calls % opts.failEvery === 0) {
        throw new ProviderError("échec simulé", "provider");
      }
      const W = 576;
      const H = 864;
      const person = await sharp(req.personImage.data).resize(W, H, { fit: "cover" }).toBuffer();
      const garment = await sharp(req.garmentImages[0].data)
        .resize(260, 340, { fit: "contain", background: "#ffffff" })
        .toBuffer();
      const label = Buffer.from(
        `<svg width="${W}" height="${H}"><rect x="0" y="${H - 70}" width="${W}" height="70" fill="rgba(0,0,0,0.6)"/>` +
          `<text x="${W / 2}" y="${H - 25}" font-family="sans-serif" font-size="34" fill="#fff" text-anchor="middle">SIMULATION</text></svg>`,
      );
      const data = await sharp(person)
        .composite([
          { input: garment, top: 40, left: W - 290 },
          { input: label, top: 0, left: 0 },
        ])
        .jpeg({ quality: 80 })
        .toBuffer();
      return {
        image: { data, mimeType: "image/jpeg" },
        provider: "simulation",
        model: "mock",
        costUsd: 0,
        costIsExact: true,
        durationMs: Date.now() - started,
      };
    },
  };
}
