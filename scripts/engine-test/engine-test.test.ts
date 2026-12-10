import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BudgetGuard } from "../../src/lib/ai/budget";
import { mockProvider } from "../../src/lib/ai/providers/mock";
import type { EngineVariant } from "../../src/lib/ai/registry";
import { type ImageProvider, ProviderError } from "../../src/lib/ai/types";
import { loadCases } from "./cases";
import { renderReport } from "./report";
import { planBenchmark, runBenchmark } from "./runner";
import { createSamples } from "./samples";

let tmp: string;
let casesDir: string;

beforeAll(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), "engine-test-"));
  casesDir = path.join(tmp, "cases");
  await createSamples(casesDir);
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function variant(id: string, provider: ImageProvider, garmentMode: "single" | "multi" = "single"): EngineVariant {
  return { id, label: id, provider, options: {}, garmentMode };
}

/** Faux moteur payant : coûte 0,05 $, peut échouer selon un scénario. */
function paidFake(script: (call: number) => "ok" | ProviderError): ImageProvider & { calls: number } {
  const base = mockProvider();
  const p = {
    ...base,
    id: "fake",
    model: "fake",
    calls: 0,
    estimateTryOnCostUsd: () => 0.05,
    async generateTryOn(req: Parameters<ImageProvider["generateTryOn"]>[0]) {
      p.calls++;
      const s = script(p.calls);
      if (s !== "ok") throw s;
      return { ...(await base.generateTryOn(req)), costUsd: 0.05 };
    },
  };
  return p;
}

describe("chargement des cas de test", () => {
  it("lit les dossiers, les métadonnées et les angles dans l'ordre", () => {
    const { cases, problems } = loadCases(casesDir);
    expect(problems).toEqual([]);
    expect(cases.map((c) => c.id)).toEqual(["exemple-01-robe-wax", "exemple-02-haut-uni", "exemple-03-robe-bazin"]);
    expect(cases[0].garmentFiles.map((f) => path.basename(f))).toEqual([
      "garment.jpg",
      "garment-2.jpg",
      "garment-3.jpg",
    ]);
    expect(cases[0]).toMatchObject({ category: "robe", fabric: "wax" });
  });

  it("signale les dossiers incomplets ou mal remplis", () => {
    const bad = path.join(tmp, "bad");
    const dirA = path.join(bad, "a");
    const dirB = path.join(bad, "b");
    for (const d of [dirA, dirB]) mkdirSync(d, { recursive: true });
    writeFileSync(path.join(dirA, "person.jpg"), "");
    writeFileSync(path.join(dirB, "person.jpg"), "");
    writeFileSync(path.join(dirB, "garment.jpg"), "");
    writeFileSync(path.join(dirB, "case.json"), JSON.stringify({ category: "chaussure" }));
    const { cases, problems } = loadCases(bad);
    expect(cases).toEqual([]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/garment.jpg/);
    expect(problems[1]).toMatch(/case.json invalide/);
  });
});

describe("plan et exécution", () => {
  it("« plusieurs angles » est sans objet quand le cas n'a qu'une photo du vêtement", () => {
    const { cases } = loadCases(casesDir);
    const plan = planBenchmark(cases, [variant("multi", mockProvider(), "multi")]);
    expect(plan.map((p) => [p.testCase.id, p.applicable, p.garmentCount])).toEqual([
      ["exemple-01-robe-wax", true, 3],
      ["exemple-02-haut-uni", false, 1],
      ["exemple-03-robe-bazin", true, 2],
    ]);
  });

  it("s'arrête au plafond de dépense sans jamais le dépasser", async () => {
    const { cases } = loadCases(casesDir);
    const fake = paidFake(() => "ok");
    const budget = new BudgetGuard(0.1);
    const data = await runBenchmark(cases, [variant("fake", fake)], {
      outDir: path.join(tmp, "out-budget"),
      budget,
    });
    expect(fake.calls).toBe(2);
    expect(data.results.map((r) => r.status)).toEqual(["succeeded", "succeeded", "skipped_budget"]);
    expect(data.spentUsd).toBeLessThanOrEqual(0.1);
  });

  it("réessaie une fois une erreur réseau non facturée, jamais une erreur de sécurité", async () => {
    const { cases } = loadCases(casesDir);
    const fake = paidFake((n) =>
      n === 1 ? new ProviderError("coupure", "network") : n === 3 ? new ProviderError("refus", "safety") : "ok",
    );
    const data = await runBenchmark(cases, [variant("fake", fake)], {
      outDir: path.join(tmp, "out-retry"),
      budget: new BudgetGuard(5),
      sleep: async () => {},
    });
    expect(data.results.map((r) => [r.status, r.attempts])).toEqual([
      ["succeeded", 2],
      ["failed", 1],
      ["succeeded", 1],
    ]);
    expect(data.results[1].errorKind).toBe("safety");
  });

  it("compte l'estimation quand le délai est dépassé (facturation incertaine)", async () => {
    const { cases } = loadCases(casesDir);
    const fake = paidFake(() => new ProviderError("trop long", "timeout"));
    const data = await runBenchmark(cases.slice(0, 1), [variant("fake", fake)], {
      outDir: path.join(tmp, "out-timeout"),
      budget: new BudgetGuard(5),
    });
    expect(data.results[0]).toMatchObject({ status: "failed", costUsd: 0.05, costIsExact: false });
    expect(data.spentUsd).toBe(0.05);
  });

  it("arrête tout proprement si la clé est invalide", async () => {
    const { cases } = loadCases(casesDir);
    const fake = paidFake(() => new ProviderError("401", "config"));
    const data = await runBenchmark(cases, [variant("fake", fake)], {
      outDir: path.join(tmp, "out-config"),
      budget: new BudgetGuard(5),
    });
    expect(fake.calls).toBe(1);
    expect(data.abortedReason).toBe("401");
  });

  it("produit results.json, les images et un rapport HTML sans données brutes injectables", async () => {
    const { cases } = loadCases(casesDir);
    cases[0].notes = "</script><script>alert(1)</script>";
    const out = path.join(tmp, "out-report");
    const data = await runBenchmark(cases, [variant("a", mockProvider()), variant("b", mockProvider(), "multi")], {
      outDir: out,
      budget: new BudgetGuard(0),
    });
    const saved = JSON.parse(readFileSync(path.join(out, "results.json"), "utf8"));
    expect(saved.results).toHaveLength(6);
    expect(saved.results.filter((r: { status: string }) => r.status === "succeeded")).toHaveLength(5);
    const html = renderReport(data);
    expect(html).toContain("Banc d'essai des moteurs d'essayage");
    expect(html).not.toContain("</script><script>alert(1)");
    expect(html).toContain("Utilisable");
  });
});
