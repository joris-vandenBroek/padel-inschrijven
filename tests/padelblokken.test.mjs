import { test } from "node:test";
import assert from "node:assert/strict";
import { laadHelpers } from "./laad-helpers.mjs";

const { tijdNaarMinuten, tijdenOverlappen, padelblokkenSpecs, overlapConflict, lijstGrootteVoor } = laadHelpers();

const ec = {
  sport: "padelblokken", mainSize: 8, reserveSize: 0,
  blokA: { label: { nl: "Padel blok 1", en: "Padel block 1" }, mainSize: 4, reserveSize: 2, startTijd: "19:30", eindTijd: "20:30" },
  blokB: { label: { nl: "Padel blok 2", en: "Padel block 2" }, mainSize: 4, reserveSize: 2, startTijd: "20:30", eindTijd: "21:30" },
  tennis: { startTijd: "20:00", eindTijd: "21:30" },
};

test("tijdNaarMinuten leest H:MM en HH:MM", () => {
  assert.equal(tijdNaarMinuten("19:30"), 1170);
  assert.equal(tijdNaarMinuten("9:00"), 540);
});

test("tijdNaarMinuten geeft null bij ongeldige invoer", () => {
  assert.equal(tijdNaarMinuten("x"), null);
  assert.equal(tijdNaarMinuten(""), null);
  assert.equal(tijdNaarMinuten(undefined), null);
});

test("aansluitende tijden overlappen niet", () => {
  assert.equal(tijdenOverlappen({ start: "19:30", eind: "20:30" }, { start: "20:30", eind: "21:30" }), false);
});

test("deels overlappende tijden overlappen", () => {
  assert.equal(tijdenOverlappen({ start: "19:30", eind: "20:30" }, { start: "20:00", eind: "21:30" }), true);
});

test("lijst zonder tijd geldt als overlappend", () => {
  assert.equal(tijdenOverlappen({}, { start: "20:00", eind: "21:30" }), true);
});

test("padelblokkenSpecs geeft pa, pb en tennis met juiste maten", () => {
  const specs = padelblokkenSpecs(ec);
  assert.deepEqual(specs.map(s => s.key), ["pa", "pb", "tennis"]);
  assert.deepEqual(specs.map(s => s.mainSize), [4, 4, 8]);
  assert.deepEqual(specs.map(s => s.reserveSize), [2, 2, 0]);
  assert.deepEqual(specs.map(s => s.mainKey), ["main_pa", "main_pb", "main_tennis"]);
  assert.equal(specs[2].start, "20:00");
});

const session = { main_pa: ["Anna", "Chris", "", ""], reserve_pa: ["Dirk", ""], main_pb: ["", "", "", ""], main_tennis: ["Els"] };

test("overlapConflict: blok 1 en blok 2 mogen samen, ook met spaties en hoofdletters", () => {
  assert.equal(overlapConflict(session, "  chris ", "pb", padelblokkenSpecs(ec)), null);
});

test("overlapConflict: tennis botst met blok 1 voor wie in blok 1 staat", () => {
  assert.equal(overlapConflict(session, "  chris ", "tennis", padelblokkenSpecs(ec)).key, "pa");
});

test("overlapConflict kijkt ook in de reserve", () => {
  assert.equal(overlapConflict(session, "DIRK", "tennis", padelblokkenSpecs(ec)).key, "pa");
});

test("overlapConflict: dezelfde lijst telt als conflict", () => {
  assert.equal(overlapConflict(session, "Anna", "pa", padelblokkenSpecs(ec)).key, "pa");
});

test("lijstGrootteVoor geeft per padelblok 4/2 en voor tennis 8/0", () => {
  assert.deepEqual(lijstGrootteVoor(ec, "pa"), { mainSize: 4, reserveSize: 2 });
  assert.deepEqual(lijstGrootteVoor(ec, "pb"), { mainSize: 4, reserveSize: 2 });
  assert.deepEqual(lijstGrootteVoor(ec, "tennis"), { mainSize: 8, reserveSize: 0 });
});

test("lijstGrootteVoor valt voor oude sporten terug op mainSize/reserveSize van het event", () => {
  const beide = { sport: "beide", mainSize: 8, reserveSize: 3 };
  assert.deepEqual(lijstGrootteVoor(beide, "padel"), { mainSize: 8, reserveSize: 3 });
  assert.deepEqual(lijstGrootteVoor(beide, null), { mainSize: 8, reserveSize: 3 });
  assert.deepEqual(lijstGrootteVoor(ec, "padel"), { mainSize: 8, reserveSize: 0 });
});
