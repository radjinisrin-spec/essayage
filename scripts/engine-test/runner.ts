import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BudgetGuard } from "../../src/lib/ai/budget";
import { PRICING, roundUsd } from "../../src/lib/ai/pricing";
import type { EngineVariant } from "../../src/lib/ai/registry";
import { ProviderError, type ImageData, type TryOnRequest } from "../../src/lib/ai/types";
import { prepareImage, type TestCase, thumbnail } from "./cases";

export type RunStatus = "succeeded" | "failed" | "skipped_budget" | "not_applicable";

export interface RunResult {
  caseId: string;
  variantId: string;
  status: RunStatus;
  costUsd: number;
  costIsExact: boolean;
  durationMs: number;
  attempts: number;
  error?: string;
  errorKind?: string;
  imageFile?: string; // relatif au dossier du rapport
  providerRequestId?: string;
}

export interface BenchmarkData {
  createdAt: string;
  pricingVerifiedOn: string;
  capUsd: number;
  spentUsd: number;
  variants: { id: string; label: string; model: string; garmentMode: string }[];
  cases: {
    id: string;
    category: string;
    fabric: string;
    description?: string;
    notes?: string;
    personThumb: string;
    garmentThumbs: string[];
  }[];
  results: RunResult[];
  /** Arrêt anticipé (ex. clé d'API invalide). */
  abortedReason?: string;
}

export interface PlanItem {
  testCase: TestCase;
  variant: EngineVariant;
  applicable: boolean;
  garmentCount: number;
  estimateUsd: number;
}

/** Liste des appels prévus et leur coût estimé, SANS rien appeler. */
export function planBenchmark(cases: TestCase[], variants: EngineVariant[]): PlanItem[] {
  const items: PlanItem[] = [];
  for (const testCase of cases) {
    for (const variant of variants) {
      const garmentCount =
        variant.garmentMode === "single"
          ? 1
          : Math.min(testCase.garmentFiles.length, variant.provider.maxGarmentImages);
      // « plusieurs angles » sur un cas qui n'a qu'une photo = doublon inutile (et payant)
      const applicable = variant.garmentMode === "single" || testCase.garmentFiles.length > 1;
      const fakeImages = Array.from({ length: garmentCount }) as ImageData[];
      const estimateUsd = applicable
        ? variant.provider.estimateTryOnCostUsd({ garmentImages: fakeImages, options: variant.options })
        : 0;
      items.push({ testCase, variant, applicable, garmentCount, estimateUsd });
    }
  }
  return items;
}

export function totalEstimate(plan: PlanItem[]) {
  return roundUsd(plan.reduce((s, p) => s + p.estimateUsd, 0));
}

export interface RunOptions {
  outDir: string;
  budget: BudgetGuard;
  maxAttempts?: number; // 2 = une nouvelle tentative au plus
  log?: (msg: string) => void;
  sleep?: (ms: number) => Promise<void>;
}

export async function runBenchmark(
  cases: TestCase[],
  variants: EngineVariant[],
  opts: RunOptions,
): Promise<BenchmarkData> {
  const log = opts.log ?? (() => {});
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const maxAttempts = opts.maxAttempts ?? 2;
  mkdirSync(path.join(opts.outDir, "images"), { recursive: true });
  mkdirSync(path.join(opts.outDir, "inputs"), { recursive: true });

  const data: BenchmarkData = {
    createdAt: new Date().toISOString(),
    pricingVerifiedOn: PRICING.verifiedOn,
    capUsd: opts.budget.capUsd,
    spentUsd: 0,
    variants: variants.map((v) => ({ id: v.id, label: v.label, model: v.provider.model, garmentMode: v.garmentMode })),
    cases: [],
    results: [],
  };

  const plan = planBenchmark(cases, variants);

  outer: for (const testCase of cases) {
    const person = await prepareImage(testCase.personFile);
    const garments = await Promise.all(testCase.garmentFiles.map((f) => prepareImage(f)));
    const personThumb = `inputs/${testCase.id}__person.jpg`;
    writeFileSync(path.join(opts.outDir, personThumb), await thumbnail(person.data));
    const garmentThumbs: string[] = [];
    for (const [i, g] of garments.entries()) {
      const rel = `inputs/${testCase.id}__garment-${i + 1}.jpg`;
      writeFileSync(path.join(opts.outDir, rel), await thumbnail(g.data));
      garmentThumbs.push(rel);
    }
    data.cases.push({
      id: testCase.id,
      category: testCase.category,
      fabric: testCase.fabric,
      description: testCase.description,
      notes: testCase.notes,
      personThumb,
      garmentThumbs,
    });

    for (const item of plan.filter((p) => p.testCase === testCase)) {
      const { variant } = item;
      const base = {
        caseId: testCase.id,
        variantId: variant.id,
        costUsd: 0,
        costIsExact: true,
        durationMs: 0,
        attempts: 0,
      };
      if (!item.applicable) {
        data.results.push({ ...base, status: "not_applicable" });
        continue;
      }
      const req: TryOnRequest = {
        personImage: person,
        garmentImages: garments.slice(0, item.garmentCount),
        category: testCase.category,
        garmentDescription: testCase.description,
        options: variant.options,
      };
      let result: RunResult | undefined;
      for (let attempt = 1; attempt <= maxAttempts && !result; attempt++) {
        if (!opts.budget.canSpend(item.estimateUsd)) {
          log(`  ${testCase.id} × ${variant.id} : ignoré (plafond de ${opts.budget.capUsd} $ atteint)`);
          result = { ...base, attempts: attempt - 1, status: "skipped_budget" };
          break;
        }
        try {
          const r = await variant.provider.generateTryOn(req);
          opts.budget.record(r.costUsd);
          const rel = `images/${testCase.id}__${variant.id}.jpg`;
          writeFileSync(path.join(opts.outDir, rel), await thumbnail(r.image.data, 1024));
          result = {
            ...base,
            status: "succeeded",
            attempts: attempt,
            costUsd: r.costUsd,
            costIsExact: r.costIsExact,
            durationMs: r.durationMs,
            imageFile: rel,
            providerRequestId: r.providerRequestId,
          };
          log(`  ${testCase.id} × ${variant.id} : OK (${r.costUsd} $, ${(r.durationMs / 1000).toFixed(1)} s)`);
        } catch (e) {
          const err =
            e instanceof ProviderError ? e : new ProviderError(String((e as Error)?.message ?? e), "provider");
          // Délai dépassé : le fournisseur a pu facturer ; on compte l'estimation par prudence.
          const billed = err.kind === "timeout" ? item.estimateUsd : err.billedUsd;
          opts.budget.record(billed);
          if (err.retryable && attempt < maxAttempts) {
            log(`  ${testCase.id} × ${variant.id} : erreur ${err.kind}, nouvelle tentative…`);
            await sleep(2000 * attempt);
            continue;
          }
          result = {
            ...base,
            status: "failed",
            attempts: attempt,
            costUsd: roundUsd(billed),
            costIsExact: err.kind !== "timeout",
            error: err.message.slice(0, 300),
            errorKind: err.kind,
          };
          log(`  ${testCase.id} × ${variant.id} : ÉCHEC ${err.kind} — ${err.message.slice(0, 120)}`);
          if (err.kind === "config") data.abortedReason = err.message; // clé absente/invalide
        }
      }
      data.results.push(result!);
      data.spentUsd = opts.budget.spentUsd;
      if (data.abortedReason) {
        log(`Arrêt : ${data.abortedReason}`);
        break outer;
      }
    }
  }
  data.spentUsd = opts.budget.spentUsd;
  writeFileSync(path.join(opts.outDir, "results.json"), JSON.stringify(data, null, 2));
  return data;
}
