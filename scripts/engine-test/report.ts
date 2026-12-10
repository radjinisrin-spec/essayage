import { readFileSync } from "node:fs";
import path from "node:path";
import type { BenchmarkData } from "./runner";

/** Copie des données où chaque chemin d'image est remplacé par l'image elle-même (fichier unique à partager). */
export function embedImages(data: BenchmarkData, dir: string): BenchmarkData {
  const uri = (rel: string) => `data:image/jpeg;base64,${readFileSync(path.join(dir, rel)).toString("base64")}`;
  return {
    ...data,
    cases: data.cases.map((c) => ({ ...c, personThumb: uri(c.personThumb), garmentThumbs: c.garmentThumbs.map(uri) })),
    results: data.results.map((r) => (r.imageFile ? { ...r, imageFile: uri(r.imageFile) } : r)),
  };
}

/**
 * Rapport HTML autonome (un seul fichier + dossier d'images), lisible sur téléphone.
 * Les notes de la propriétaire sont enregistrées dans le navigateur (localStorage)
 * et exportables en fichier JSON. Le résumé et la recommandation se recalculent en direct.
 */
export function renderReport(data: BenchmarkData): string {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Banc d'essai des moteurs d'essayage</title>
<style>
  :root { --b:#e7e5e4; --t:#1c1917; --m:#57534e; --a:#9a3412; --ok:#15803d; --ko:#b91c1c; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color:var(--t); background:#fafaf9; line-height:1.45; }
  main { max-width: 1100px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 1.4rem; margin: 0 0 4px; }
  h2 { font-size: 1.15rem; margin: 28px 0 10px; }
  .muted { color: var(--m); font-size: .9rem; }
  .box { background:#fff; border:1px solid var(--b); border-radius:12px; padding:14px; margin:12px 0; }
  .warn { background:#fff7ed; border-color:#fed7aa; }
  .reco { background:#f0fdf4; border-color:#bbf7d0; }
  .reco.none { background:#fef2f2; border-color:#fecaca; }
  table { border-collapse: collapse; width: 100%; font-size: .88rem; }
  th, td { border-bottom:1px solid var(--b); padding:6px 8px; text-align:left; vertical-align: top; }
  th { background:#f5f5f4; position: sticky; top: 0; }
  .scroll { overflow-x:auto; }
  tr.best td { background:#f0fdf4; font-weight:600; }
  .case { background:#fff; border:1px solid var(--b); border-radius:12px; padding:12px; margin:16px 0; }
  .inputs { display:flex; gap:8px; overflow-x:auto; }
  .inputs figure { margin:0; flex:0 0 auto; }
  .inputs img { height:160px; border-radius:8px; border:1px solid var(--b); }
  figcaption { font-size:.75rem; color:var(--m); }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap:8px; margin-top:12px; }
  .card { border:1px solid var(--b); border-radius:10px; padding:8px; background:#fff; }
  .card img { width:100%; border-radius:8px; display:block; cursor: zoom-in; }
  .card .ph { aspect-ratio: 2/3; display:flex; align-items:center; justify-content:center; background:#f5f5f4; border-radius:8px; color:var(--m); padding:10px; text-align:center; font-size:.85rem; }
  .tag { display:inline-block; font-size:.72rem; padding:1px 6px; border-radius:999px; background:#f5f5f4; margin-top:4px; }
  .indic { font-size:.7rem; color:var(--m); font-style: italic; }
  .q { margin-top:6px; font-size:.85rem; }
  .q .lbl { display:block; margin-bottom:2px; }
  .seg { display:flex; gap:4px; flex-wrap: wrap; }
  .seg button { min-width:30px; min-height:34px; padding:0 4px; border:1px solid var(--b); background:#fff; border-radius:8px; font-size:.9rem; }
  .seg button.on { background:var(--a); color:#fff; border-color:var(--a); }
  .seg button.yes.on { background:var(--ok); border-color:var(--ok); }
  .seg button.no.on { background:var(--ko); border-color:var(--ko); }
  .toolbar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  .toolbar button, .toolbar label.btn { border:1px solid var(--b); background:#fff; padding:8px 12px; border-radius:8px; font-size:.9rem; cursor:pointer; }
  dialog { padding:0; border:none; background:transparent; max-width:96vw; }
  dialog img { max-width:96vw; max-height:92vh; border-radius:8px; }
  dialog::backdrop { background: rgba(0,0,0,.8); }
</style>
</head>
<body>
<main>
  <h1>Banc d'essai des moteurs d'essayage</h1>
  <p class="muted" id="meta"></p>

  <div class="box warn">
    <strong>Comment noter</strong> (sur chaque image) :
    <ul style="margin:6px 0 0; padding-left:18px">
      <li><b>Motif</b>, <b>Couleur</b>, <b>Coupe</b> : le vêtement est-il fidèle ? (1 = pas du tout, 5 = parfait)</li>
      <li><b>Ressemblance</b> : est-ce bien la même personne ? (1 à 5)</li>
      <li><b>Utilisable</b> : pourriez-vous montrer cette image à une cliente ? (Oui / Non) — c'est la note qui décide.</li>
    </ul>
    <p class="muted" style="margin:8px 0 0">Les notes sont enregistrées dans ce navigateur. Pensez à « Exporter mes notes » à la fin et à m'envoyer le fichier.
    Chaque image générée est un <i>aperçu indicatif</i>.</p>
  </div>

  <div class="toolbar">
    <button id="blind"></button>
    <button id="export">Exporter mes notes</button>
    <label class="btn">Importer des notes<input type="file" id="import" accept="application/json" hidden></label>
    <button id="reset">Effacer mes notes</button>
  </div>

  <h2>Résumé et recommandation</h2>
  <div id="reco" class="box reco"></div>
  <div class="scroll"><table id="summary"></table></div>
  <h2>Images utilisables par type de tissu</h2>
  <div class="scroll"><table id="fabric"></table></div>

  <h2>Cas de test</h2>
  <div id="cases"></div>
</main>
<dialog id="zoom"><img alt="Agrandissement"></dialog>
<script type="application/json" id="data">${json}</script>
<script>
(function () {
  var D = JSON.parse(document.getElementById("data").textContent);
  var KEY = "essai-notes-" + D.createdAt;
  var notes = {};
  try { notes = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) {}
  var blind = localStorage.getItem(KEY + "-blind") !== "0";

  // Lettres « à l'aveugle » : ordre mélangé, stable pour ce rapport.
  var letters = {};
  var order = D.variants.map(function (v) { return v.id; });
  var seed = 0; for (var i = 0; i < D.createdAt.length; i++) seed = (seed * 31 + D.createdAt.charCodeAt(i)) >>> 0;
  for (var j = order.length - 1; j > 0; j--) { seed = (seed * 1103515245 + 12345) >>> 0; var m = seed % (j + 1); var t = order[j]; order[j] = order[m]; order[m] = t; }
  order.forEach(function (id, n) { letters[id] = "Moteur " + String.fromCharCode(65 + n); });
  var byId = {}; D.variants.forEach(function (v) { byId[v.id] = v; });
  function name(id) { return blind ? letters[id] : byId[id].label; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]; }); }
  function usd(n) { return n == null || isNaN(n) ? "—" : n.toFixed(n < 0.1 ? 4 : 2) + " $"; }
  function pct(a, b) { return b ? Math.round(100 * a / b) + " %" : "—"; }
  function save() { localStorage.setItem(KEY, JSON.stringify(notes)); renderSummary(); }
  function k(r) { return r.caseId + "|" + r.variantId; }

  document.getElementById("meta").textContent =
    "Généré le " + new Date(D.createdAt).toLocaleString("fr-FR") + " · " + D.cases.length + " cas · " +
    D.variants.length + " moteurs · dépense totale " + usd(D.spentUsd) + " (plafond " + usd(D.capUsd) + ") · prix vérifiés le " +
    D.pricingVerifiedOn.split("-").reverse().join("/");

  function variantOrder() {
    var ids = D.variants.map(function (v) { return v.id; });
    return blind ? ids.slice().sort(function (a, b) { return letters[a] < letters[b] ? -1 : 1; }) : ids;
  }

  function stats(vid, filter) {
    var s = { tried: 0, ok: 0, failed: 0, cost: 0, dur: 0, graded: 0, usable: 0, f: [0, 0], r: [0, 0], exact: true };
    D.results.forEach(function (r) {
      if (r.variantId !== vid || (filter && !filter(r))) return;
      if (r.status === "not_applicable" || r.status === "skipped_budget") return;
      s.tried++; s.cost += r.costUsd; if (!r.costIsExact) s.exact = false;
      if (r.status === "succeeded") { s.ok++; s.dur += r.durationMs; } else { s.failed++; }
      var n = notes[k(r)];
      if (r.status === "succeeded" && n && n.usable != null) {
        s.graded++; if (n.usable) s.usable++;
      }
      if (n) {
        ["motif", "couleur", "coupe"].forEach(function (c) { if (n[c]) { s.f[0] += n[c]; s.f[1]++; } });
        if (n.ressemblance) { s.r[0] += n.ressemblance; s.r[1]++; }
      }
    });
    return s;
  }

  function renderSummary() {
    var rows = variantOrder().map(function (vid) { return { vid: vid, s: stats(vid) }; });
    // Recommandation : le moins cher par image utilisable parmi ceux à >= 80 % d'images utilisables,
    // en comptant les échecs comme non utilisables. Toutes les images réussies doivent être notées.
    var candidates = rows.filter(function (x) {
      var s = x.s; return s.ok > 0 && s.graded === s.ok && s.tried > 0 && s.usable / s.tried >= 0.8;
    }).sort(function (a, b) { return a.s.cost / a.s.usable - b.s.cost / b.s.usable; });
    var best = candidates[0] && candidates[0].vid;
    var allGraded = rows.every(function (x) { return x.s.graded === x.s.ok; });
    var totalOk = rows.reduce(function (a, x) { return a + x.s.ok; }, 0);
    var totalGraded = rows.reduce(function (a, x) { return a + x.s.graded; }, 0);
    var reco = document.getElementById("reco");
    if (best) {
      var b = candidates[0].s;
      reco.className = "box reco";
      reco.innerHTML = "<b>Recommandation provisoire : " + esc(name(best)) + "</b> — " + pct(b.usable, b.tried) +
        " d'images utilisables, " + usd(b.cost / b.usable) + " par image utilisable." +
        (allGraded ? "" : " <span class='muted'>(" + totalGraded + "/" + totalOk + " images notées : à confirmer)</span>");
    } else {
      reco.className = "box reco none";
      reco.innerHTML = totalGraded === 0
        ? "Notez les images pour voir la recommandation (" + totalOk + " images à noter)."
        : "Aucun moteur n'atteint 80 % d'images utilisables pour l'instant (" + totalGraded + "/" + totalOk + " notées). " +
          "Si cela se confirme, il faudra limiter l'essayage aux modèles simples.";
    }
    var h = "<tr><th>Moteur</th><th>Réussies / tentées</th><th>Notées</th><th>Utilisables</th><th>Coût total</th>" +
      "<th>Coût moyen / image</th><th>Coût / image utilisable</th><th>Durée moy.</th><th>Fidélité moy.</th><th>Ressemblance moy.</th></tr>";
    rows.forEach(function (x) {
      var s = x.s;
      h += "<tr class='" + (x.vid === best ? "best" : "") + "'><td>" + esc(name(x.vid)) + "</td><td>" + s.ok + " / " + s.tried +
        "</td><td>" + s.graded + "</td><td>" + (s.graded ? s.usable + " (" + pct(s.usable, s.tried) + ")" : "—") +
        "</td><td>" + usd(s.cost) + (s.exact ? "" : "*") + "</td><td>" + (s.tried ? usd(s.cost / s.tried) : "—") +
        "</td><td>" + (s.usable ? usd(s.cost / s.usable) : "—") + "</td><td>" + (s.ok ? (s.dur / s.ok / 1000).toFixed(1) + " s" : "—") +
        "</td><td>" + (s.f[1] ? (s.f[0] / s.f[1]).toFixed(1) + " / 5" : "—") + "</td><td>" + (s.r[1] ? (s.r[0] / s.r[1]).toFixed(1) + " / 5" : "—") + "</td></tr>";
    });
    h += "<tr><td colspan='10' class='muted'>* coût estimé (l'API n'a pas renvoyé le coût exact). Les échecs comptent comme non utilisables.</td></tr>";
    document.getElementById("summary").innerHTML = h;

    var fabrics = []; D.cases.forEach(function (c) { if (fabrics.indexOf(c.fabric) < 0) fabrics.push(c.fabric); });
    var fabricOf = {}; D.cases.forEach(function (c) { fabricOf[c.id] = c.fabric; });
    var fh = "<tr><th>Moteur</th>" + fabrics.map(function (f) { return "<th>" + esc(f) + "</th>"; }).join("") + "</tr>";
    variantOrder().forEach(function (vid) {
      fh += "<tr><td>" + esc(name(vid)) + "</td>" + fabrics.map(function (f) {
        var s = stats(vid, function (r) { return fabricOf[r.caseId] === f; });
        return "<td>" + (s.graded ? s.usable + "/" + s.tried + " (" + pct(s.usable, s.tried) + ")" : "—") + "</td>";
      }).join("") + "</tr>";
    });
    document.getElementById("fabric").innerHTML = fh;
  }

  var STATUS = { failed: "Échec", skipped_budget: "Non lancé (plafond atteint)", not_applicable: "Sans objet (une seule photo du vêtement)" };

  function seg(key, field, values, cls) {
    var cur = (notes[key] || {})[field];
    return "<div class='seg'>" + values.map(function (v, i) {
      var val = v[0], lbl = v[1];
      return "<button type='button' class='" + (cls ? cls[i] : "") + (cur === val ? " on" : "") + "' data-k='" + esc(key) +
        "' data-f='" + field + "' data-v='" + JSON.stringify(val) + "'>" + lbl + "</button>";
    }).join("") + "</div>";
  }
  var FIVE = [[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]];

  function renderCases() {
    var out = "";
    D.cases.forEach(function (c) {
      out += "<section class='case'><h3 style='margin:0 0 4px'>" + esc(c.id) + "</h3><p class='muted' style='margin:0 0 8px'>" +
        esc(c.category) + " · tissu : " + esc(c.fabric) + (c.description ? " · " + esc(c.description) : "") +
        (c.notes ? " · " + esc(c.notes) : "") + "</p><div class='inputs'><figure><img loading='lazy' src='" + esc(c.personThumb) +
        "' alt='Personne'><figcaption>Personne</figcaption></figure>" +
        c.garmentThumbs.map(function (g, i) {
          return "<figure><img loading='lazy' src='" + esc(g) + "' alt='Vêtement " + (i + 1) + "'><figcaption>Vêtement " + (i + 1) + "</figcaption></figure>";
        }).join("") + "</div><div class='grid'>";
      variantOrder().forEach(function (vid) {
        var r = D.results.filter(function (x) { return x.caseId === c.id && x.variantId === vid; })[0];
        if (!r) return;
        var key = k(r);
        out += "<div class='card'><b>" + esc(name(vid)) + "</b><br>";
        if (r.status === "succeeded") {
          out += "<img loading='lazy' src='" + esc(r.imageFile) + "' alt='Essayage'><div class='indic'>Aperçu indicatif</div>" +
            "<span class='tag'>" + usd(r.costUsd) + (r.costIsExact ? "" : "*") + " · " + (r.durationMs / 1000).toFixed(1) + " s</span>" +
            "<div class='q'><span class='lbl'>Motif</span>" + seg(key, "motif", FIVE) + "</div>" +
            "<div class='q'><span class='lbl'>Couleur</span>" + seg(key, "couleur", FIVE) + "</div>" +
            "<div class='q'><span class='lbl'>Coupe</span>" + seg(key, "coupe", FIVE) + "</div>" +
            "<div class='q'><span class='lbl'>Ressemblance</span>" + seg(key, "ressemblance", FIVE) + "</div>" +
            "<div class='q'><span class='lbl'><b>Utilisable ?</b></span>" + seg(key, "usable", [[true, "Oui"], [false, "Non"]], ["yes", "no"]) + "</div>";
        } else {
          out += "<div class='ph'>" + esc(STATUS[r.status] || r.status) + (r.error ? "<br><small>" + esc(r.error) + "</small>" : "") + "</div>" +
            (r.costUsd ? "<span class='tag'>" + usd(r.costUsd) + " facturé</span>" : "");
        }
        out += "</div>";
      });
      out += "</div></section>";
    });
    document.getElementById("cases").innerHTML = out;
    document.getElementById("blind").textContent = blind ? "Révéler les noms des moteurs" : "Revenir à la notation à l'aveugle";
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".seg button");
    if (b) {
      var key = b.getAttribute("data-k"), f = b.getAttribute("data-f"), v = JSON.parse(b.getAttribute("data-v"));
      notes[key] = notes[key] || {};
      if (notes[key][f] === v) delete notes[key][f]; else notes[key][f] = v;
      b.parentNode.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", JSON.parse(x.getAttribute("data-v")) === notes[key][f]); });
      save();
      return;
    }
    var img = e.target.closest && e.target.closest(".card img, .inputs img");
    if (img) { var d = document.getElementById("zoom"); d.querySelector("img").src = img.src; d.showModal(); return; }
    if (e.target.id === "zoom") e.target.close();
  });
  document.getElementById("blind").onclick = function () {
    blind = !blind; localStorage.setItem(KEY + "-blind", blind ? "1" : "0"); renderCases(); renderSummary();
  };
  document.getElementById("export").onclick = function () {
    var blob = new Blob([JSON.stringify({ report: D.createdAt, notes: notes }, null, 2)], { type: "application/json" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "notes-essayage.json"; a.click();
  };
  document.getElementById("import").onchange = function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.text().then(function (t) { var j = JSON.parse(t); notes = j.notes || {}; save(); renderCases(); });
  };
  document.getElementById("reset").onclick = function () {
    if (confirm("Effacer toutes les notes de ce rapport ?")) { notes = {}; save(); renderCases(); }
  };
  renderCases(); renderSummary();
})();
</script>
</body>
</html>
`;
}
