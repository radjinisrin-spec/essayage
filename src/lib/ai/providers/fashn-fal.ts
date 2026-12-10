import { errorFromResponse, fetchWithTimeout, fromBase64, toDataUri } from "../http";
import { PRICING } from "../pricing";
import { type GarmentCategory, type ImageProvider, ProviderError, type TryOnRequest } from "../types";

const CATEGORY: Record<GarmentCategory, string> = {
  haut: "tops",
  bas: "bottoms",
  robe: "one-pieces",
  ensemble: "auto",
  autre: "auto",
};

/**
 * FASHN Virtual Try-On v1.6 via fal.ai (moteur spécialisé essayage).
 * N'accepte qu'UNE image de vêtement. Appel synchrone documenté : POST https://fal.run/{endpoint}.
 * `sync_mode: true` : le résultat revient directement et n'est pas conservé dans l'historique fal.
 */
export function fashnFalProvider(opts: { apiKey?: string; fetchImpl?: typeof fetch }): ImageProvider {
  const model = PRICING.fashnFal.endpoint;
  return {
    id: "fashn",
    label: "FASHN v1.6 (fal)",
    model,
    maxGarmentImages: 1,
    estimateTryOnCostUsd: (req) => PRICING.fashnFal.perImageUsd * Number(req.options?.num_samples ?? 1),
    async generateTryOn(req: TryOnRequest) {
      if (!opts.apiKey) throw new ProviderError("FAL_KEY manquante", "config");
      const started = Date.now();
      const res = await fetchWithTimeout(
        `https://fal.run/${model}`,
        {
          method: "POST",
          headers: { Authorization: `Key ${opts.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model_image: toDataUri(req.personImage),
            garment_image: toDataUri(req.garmentImages[0]),
            category: CATEGORY[req.category],
            mode: req.options?.mode ?? "balanced",
            garment_photo_type: req.options?.garment_photo_type ?? "auto",
            moderation_level: "permissive",
            num_samples: 1,
            output_format: "jpeg",
            sync_mode: true,
          }),
          signal: req.signal,
        },
        opts.fetchImpl,
      );
      if (!res.ok) throw await errorFromResponse(res, "fal");
      const json = (await res.json()) as { images?: { url: string }[] };
      const url = json.images?.[0]?.url;
      if (!url) throw new ProviderError("fal : aucune image renvoyée", "provider");
      let image;
      if (url.startsWith("data:")) {
        image = fromBase64(url);
      } else {
        const imgRes = await fetchWithTimeout(url, { timeoutMs: 60_000 }, opts.fetchImpl);
        if (!imgRes.ok) throw await errorFromResponse(imgRes, "fal-cdn");
        image = fromBase64(Buffer.from(await imgRes.arrayBuffer()).toString("base64"), "image/jpeg");
      }
      return {
        image,
        provider: "fal",
        model,
        costUsd: PRICING.fashnFal.perImageUsd,
        costIsExact: true, // prix fixe par génération réussie
        durationMs: Date.now() - started,
        providerRequestId: res.headers.get("x-fal-request-id") ?? undefined,
      };
    },
  };
}
