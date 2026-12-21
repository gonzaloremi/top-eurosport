import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreCategory, scoreProgressive, normalize, rankBy } from "./scoring.ts";

// Données réelles de l'édition 2025 (Google Sheet familial)
const monde = ["Pogacar", "Duplantis", "Alcaraz", "Marquez", "Sinner", "Mc Intosh", "Jefferson-Wooden", "Dembélé", "Ferrand-Prevost", "Mc Laughlin"];
const france = ["Dembele ", "Ferrand-Prevost", "Gressier", "Marchand", "Ogier", "Dalin", "Grousset", "Bielle-Biarrey", "Simon", "Lebrun"];

test("normalisation des noms", () => {
  assert.equal(normalize("Dembélé "), normalize("dembele"));
  assert.equal(normalize("Mc Intosh"), normalize("McIntosh"));
  assert.equal(normalize("Ferrand-Prevost"), normalize("Ferrand Prévost"));
});

test("scores 2025 (le tableur ratait « Dembele » vs « Dembélé » : +1 France)", () => {
  const laurent = {
    m: ["Pogacar", "Marquez", "Mc Ilroy", "Mc Intosh", "Mc Laughlin", "Duplantis", "Sinner", "Norris", "Gilgeous-Alexander", "Van der Poel"],
    f: ["Ferrand-Prevost", "Dembélé", "Gressier", "Bielle-Biarrey", "Marchand", "Grousset", "Dalin", "Ogier", "Gaba", "Wembanyama"],
  };
  const pierre = {
    m: ["Pogacar", "Mc Intosh", "Marquez", "Duplantis", "Mc Laughlin", "Alcaraz", "Sinner", "Odermatt", "Boe", "Van der Poel"],
    f: ["Gressier", "Dembélé", "Ferrand-Prevost", "Marchand", "Ogier", "Dalin", "Grousset", "Gaba", "Bielle-Biarrey", "Lebrun"],
  };
  const corentin = {
    m: ["Pogacar", "Duplantis", "Mc Intosh", "Mc Laughlin", "Sinner", "Alcaraz", "Odermatt", "Marquez", "Ledecky", "Marchand"],
    f: ["Marchand", "Gressier", "Ferrand-Prevost", "Dembélé", "Grousset", "Ogier", "Bielle-Biarrey", "Gaba", "Jeanmonot", "Mbappé"],
  };
  assert.equal(scoreCategory(laurent.m, monde).total, 8);
  assert.equal(scoreCategory(laurent.f, france).total, 10);
  assert.equal(scoreCategory(pierre.m, monde).total, 9);
  assert.equal(scoreCategory(pierre.f, france).total, 19);
  assert.equal(scoreCategory(corentin.m, monde).total, 13);
  assert.equal(scoreCategory(corentin.f, france).total, 7);
});

test("alias pour fautes de frappe", () => {
  const aliases = new Map([["mbape", "mbappe"]]);
  assert.equal(scoreCategory(["Mbape"], ["Mbappé"], aliases).total, 3);
});

test("pas de résultats officiels => 0", () => {
  assert.equal(scoreCategory(monde, Array(10).fill("")).total, 0);
});

test("ex aequo", () => {
  const r = rankBy([{ s: 10, e: 1 }, { s: 12, e: 0 }, { s: 10, e: 1 }], (x) => x.s, (x) => x.e);
  assert.deepEqual(r.map((x) => x.rank), [1, 2, 2]);
});

test("révélation progressive : places cachées, score croissant, score final identique", () => {
  const off = "abcdefghij".split("");
  const pick = ["a", "c", "b", "z", "e", "j", "y", "h", "d", "x"]; // a,e,h exacts ; c,b,j,d mal placés
  const full = scoreCategory(pick, off, new Map(), (k) => k).total;
  let last = -1;
  for (let depth = 10; depth >= 1; depth--) {
    const partial = off.map((k, i) => (i + 1 >= depth ? k : ""));
    const r = scoreProgressive(pick, partial);
    assert.ok(r.total >= last, "le score ne baisse jamais");
    last = r.total;
    // seuls les athlètes déjà dévoilés sont visibles
    if (depth > 1) r.details.forEach((d) => assert.equal(d.hidden, d.points === 0));
    // un athlète déjà dévoilé ailleurs rapporte son point tout de suite
    r.details.forEach((d) => d.early && assert.equal(d.points, 1));
    if (depth > 1) assert.ok(r.details.every((d) => !d.pending || d.points === 0));
  }
  assert.equal(last, full);
  // dévoilé jusqu'à la 8e : seules les places 8-10 comptent ; « d » (prono 9e) est 4e officiel → en attente
  const r8 = scoreProgressive(pick, off.map((k, i) => (i >= 7 ? k : "")));
  assert.equal(r8.total, 4); // h exact à la 8e + j (prono 6e) déjà dévoilé 10e → 1 pt tout de suite
  assert.equal(r8.details[5].early, true);
  assert.equal(r8.details[8].hidden, true); // « d » à la 9e : pas encore dévoilé → caché
  assert.equal(r8.details[9].hidden, true); // « x » à la 10e : pas dans le top → caché tant que tout n'est pas dévoilé
  assert.equal(r8.details[0].points, 0);
});

test("révélation : 1 pt dès que l'athlète est dévoilé, même si ma place ne l'est pas encore", () => {
  const off = ["", "", "", "", "", "", "", "", "", "x"]; // seule la 10e est dévoilée
  const r = scoreProgressive(["", "", "", "", "x", "", "", "", "", "y"], off);
  assert.equal(r.total, 1);
  assert.equal(r.details[4].points, 1);
  assert.equal(r.details[4].early, true);
  assert.equal(r.details[4].hidden, false);
  assert.equal(r.details[0].hidden, true);
});

test("ex-aequo : deux athlètes à la même place, les deux valent la bonne place", () => {
  const off = [["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"], ["i"], ["j", "k"]];
  assert.equal(scoreCategory(["", "", "", "", "", "", "", "", "", "k"], off, new Map(), (x) => x).total, 3);
  assert.equal(scoreCategory(["", "", "", "", "", "", "", "", "", "j"], off, new Map(), (x) => x).total, 3);
  assert.equal(scoreCategory(["k", "", "", "", "", "", "", "", "", "j"], off, new Map(), (x) => x).total, 4);
  const partial = off.map((o, i) => (i === 9 ? o : []));
  const r = scoreProgressive(["", "", "", "k", "", "", "", "", "", "j"], partial);
  assert.equal(r.total, 4);
  assert.equal(r.details[3].early, true);
});
