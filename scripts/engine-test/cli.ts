/**
 * Banc d'essai des moteurs d'essayage (phase 1).
 *
 *   npm run engine-test                         -> ESTIMATION seulement (aucun appel payant)
 *   npm run engine-test -- --engines simulation -> essai gratuit hors ligne
 *   npm run engine-test -- --simulate-all       -> démo gratuite du rapport avec tous les moteurs simulés
 *   npm run engine-test -- --confirm --max-usd 10
 *                                               -> appels RÉELS et payants, plafonnés à 10 $
 *   npm run engine-test -- --report-only engine-reports/2026-12-10T12-00-00
 *                                               -> régénère le rapport HTML
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { BudgetGuard } from "../../src/lib/ai/budget";
import { mockProvider } from "../../src/lib/ai/providers/mock";
import { buildVariants, DEFAULT_VARIANTS } from "../../src/lib/ai/registry";
import { loadCases } from "./cases";
import { embedImages, renderReport } from "./report";
import { type BenchmarkData, planBenchmark, runBenchmark, totalEstimate } from "./runner";

const ENV_KEY: Record<string, "FAL_KEY" | "GEMINI_API_KEY" | "OPENAI_API_KEY"> = {
  fal: "FAL_KEY",
  google: "GEMINI_API_KEY",
  openai: "OPENAI_API_KEY",
};

const PROVIDER_OF: Record<string, string> = { fashn: "fal", nano: "google", gpt: "openai" };

async function main() {
  const { values } = parseArgs({
    options: {
      cases: { type: "string", default: "test-cases" },
      engines: { type: "string", default: DEFAULT_VARIANTS.join(",") },
      "max-usd": { type: "string" },
      confirm: { type: "boolean", default: false },
      out: { type: "string" },
      "report-only": { type: "string" },
      "simulate-all": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help) {
    console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
    return;
  }

  if (values["report-only"]) {
    const dir = values["report-only"];
    const data = JSON.parse(readFileSync(path.join(dir, "results.json"), "utf8")) as BenchmarkData;
    writeFileSync(path.join(dir, "rapport.html"), renderReport(data));
    writeFileSync(path.join(dir, "rapport-autonome.html"), renderReport(embedImages(data, dir)));
    console.log(`Rapport régénéré : ${path.join(dir, "rapport.html")} (+ rapport-autonome.html, images intégrées)`);
    return;
  }

  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const env = process.env;

  const all = buildVariants({
    FAL_KEY: env.FAL_KEY,
    GEMINI_API_KEY: env.GEMINI_API_KEY,
    OPENAI_API_KEY: env.OPENAI_API_KEY,
  });
  const wanted = values
    .engines!.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = wanted.filter((w) => !all.some((v) => v.id === w));
  if (unknown.length) {
    console.error(`Moteur(s) inconnu(s) : ${unknown.join(", ")}. Disponibles : ${all.map((v) => v.id).join(", ")}`);
    process.exit(1);
  }
  let variants = all.filter((v) => wanted.includes(v.id));
  if (values["simulate-all"]) {
    // Démo gratuite : chaque moteur est remplacé par la simulation (aucun appel réseau).
    variants = variants.map((v) => ({ ...v, label: `[SIMULÉ] ${v.label}`, provider: mockProvider() }));
  }

  const { cases, problems } = loadCases(values.cases!);
  problems.forEach((p) => console.warn(`⚠ ${p}`));
  if (!cases.length) {
    console.error(`Aucun cas de test valide dans "${values.cases}". Voir scripts/engine-test/README.md`);
    process.exit(1);
  }

  const plan = planBenchmark(cases, variants);
  const calls = plan.filter((p) => p.applicable);
  const estimate = totalEstimate(plan);
  const cap = Number(values["max-usd"] ?? env.DAILY_SPEND_CAP_USD ?? 5);

  console.log(`\n${cases.length} cas × ${variants.length} moteur(s) = ${calls.length} générations prévues`);
  for (const v of variants) {
    const items = calls.filter((p) => p.variant === v);
    const cost = items.reduce((s, p) => s + p.estimateUsd, 0);
    console.log(`  - ${v.label.padEnd(48)} ${String(items.length).padStart(3)} images  ≈ ${cost.toFixed(2)} $`);
  }
  console.log(`Coût estimé total : ≈ ${estimate.toFixed(2)} $ (plafond : ${cap} $)\n`);

  const paid = variants.filter((v) => v.provider.model !== "mock");
  if (paid.length && !values.confirm) {
    console.log("Aucun appel payant n'a été effectué. Pour lancer réellement, ajoutez --confirm.");
    return;
  }
  const missing = [...new Set(paid.map((v) => ENV_KEY[PROVIDER_OF[v.provider.id]]))].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`Clé(s) manquante(s) dans .env.local : ${missing.join(", ")}`);
    process.exit(1);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outDir = values.out ?? path.join("engine-reports", stamp);
  const budget = new BudgetGuard(cap);
  const data = await runBenchmark(cases, variants, { outDir, budget, log: console.log });
  writeFileSync(path.join(outDir, "rapport.html"), renderReport(data));
  writeFileSync(path.join(outDir, "rapport-autonome.html"), renderReport(embedImages(data, outDir)));
  const ok = data.results.filter((r) => r.status === "succeeded").length;
  console.log(`\nTerminé : ${ok} images réussies, dépense ${data.spentUsd} $.`);
  console.log(`Rapport : ${path.join(outDir, "rapport.html")}`);
  console.log(`Version fichier unique (à envoyer sur téléphone) : ${path.join(outDir, "rapport-autonome.html")}`);
  if (data.abortedReason) process.exitCode = 2;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
