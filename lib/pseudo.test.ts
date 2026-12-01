import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPseudo, isValidPseudo } from "./pseudo.ts";

test("nettoyage des pseudos", () => {
  assert.equal(cleanPseudo("François"), "francois");
  assert.equal(cleanPseudo("Controlorienté"), "controloriente");
  assert.equal(cleanPseudo("Turbo_M"), "turbo_m");
  assert.equal(cleanPseudo("Big-Bad-Bibs"), "big-bad-bibs");
  assert.equal(cleanPseudo("daviet.alexis@gmail.com"), "daviet.alexis");
  assert.equal(cleanPseudo("Jean Pierre!!"), "jean_pierre");
  assert.equal(cleanPseudo("  __Zoé😀 "), "zoe");
  assert.ok(isValidPseudo("malo6"));
  assert.ok(!isValidPseudo("a"));
  assert.ok(!isValidPseudo("Maj"));
});
