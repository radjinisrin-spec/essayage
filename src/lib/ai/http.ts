import { ProviderError } from "./types";

export const DEFAULT_TIMEOUT_MS = 180_000;

/** fetch avec délai maximum ; transforme les erreurs réseau en ProviderError. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number },
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = init;
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    return await fetchImpl(url, { ...rest, signal: combined });
  } catch (e) {
    if (timeout.aborted) {
      // Le fournisseur a peut-être traité (et facturé) la requête : l'appelant décide du coût.
      throw new ProviderError(`Délai dépassé (${Math.round(timeoutMs / 1000)} s)`, "timeout");
    }
    throw new ProviderError(`Erreur réseau : ${(e as Error).message}`, "network");
  }
}

/** Classe une réponse HTTP en erreur. Le corps est tronqué pour ne pas remplir les journaux. */
export async function errorFromResponse(res: Response, provider: string): Promise<ProviderError> {
  const body = (await res.text().catch(() => "")).slice(0, 500);
  const msg = `${provider} HTTP ${res.status} : ${body}`;
  if (res.status === 401 || res.status === 403) return new ProviderError(msg, "config", 0, res.status);
  if (res.status === 429) return new ProviderError(msg, "rate_limit", 0, res.status);
  if (res.status === 400 || res.status === 413 || res.status === 422) {
    const kind = /safety|moderation|policy|nsfw|blocked/i.test(body) ? "safety" : "rejected_input";
    return new ProviderError(msg, kind, 0, res.status);
  }
  return new ProviderError(msg, res.status >= 500 ? "network" : "provider", 0, res.status);
}

export function toDataUri(img: { data: Buffer; mimeType: string }): string {
  return `data:${img.mimeType};base64,${img.data.toString("base64")}`;
}

export function fromBase64(data: string, mimeType?: string) {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(data);
  const mt = (m ? m[1] : mimeType) ?? "image/png";
  return {
    data: Buffer.from(m ? m[2] : data, "base64"),
    mimeType: (["image/jpeg", "image/png", "image/webp"].includes(mt) ? mt : "image/png") as
      "image/jpeg" | "image/png" | "image/webp",
  };
}
