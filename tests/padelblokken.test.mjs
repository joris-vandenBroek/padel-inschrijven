import { test } from "node:test";
import assert from "node:assert/strict";
import { laadHelpers } from "./laad-helpers.mjs";

const { tijdNaarMinuten, tijdenOverlappen, padelblokkenSpecs, overlapConflict, lijstGrootteVoor, shiftUp, verwijderUitLijst, plaatsInLijst, sessieModus, normaliseerEventType } = laadHelpers();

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

const vals = o => Object.values(o);
const maten = { mainKey: "main_pa", reserveKey: "reserve_pa", mainSize: 4, reserveSize: 2 };

test("uitschrijven uit reserve met 3 reserves (admin-toevoeging) haalt de juiste persoon weg", () => {
  const s = { main_pa: ["a", "b", "c", "d"], reserve_pa: ["A", "B", "C"] };
  verwijderUitLijst(s, { ...maten, listType: "reserve", idx: 2 });
  assert.deepEqual(vals(s.reserve_pa), ["A", "B", ""]);
});

test("doorschuiven bij 3 reserves laat geen gat in de reserve achter", () => {
  const s = { main_pa: ["a", "b", "c", "d"], reserve_pa: ["A", "B", "C"] };
  verwijderUitLijst(s, { ...maten, listType: "main", idx: 0 });
  assert.deepEqual(vals(s.main_pa), ["b", "c", "d", "A"]);
  assert.deepEqual(vals(s.reserve_pa), ["B", "C", ""]);
});

test("tennis zonder reserveruimte: admin-reserve is te verwijderen en staat na doorschuiven niet dubbel", () => {
  const t = { mainKey: "main_tennis", reserveKey: "reserve_tennis", mainSize: 2, reserveSize: 0 };
  const a = { main_tennis: ["x", "y"], reserve_tennis: ["R"] };
  verwijderUitLijst(a, { ...t, listType: "reserve", idx: 0 });
  assert.deepEqual(vals(a.reserve_tennis), [""]);
  const b = { main_tennis: ["x", "y"], reserve_tennis: ["R"] };
  verwijderUitLijst(b, { ...t, listType: "main", idx: 0 });
  assert.deepEqual(vals(b.main_tennis), ["y", "R"]);
  assert.deepEqual(vals(b.reserve_tennis), [""]);
});

test("shiftUp met size 0 maakt geen sleutel -1", () => {
  assert.deepEqual(Object.keys(shiftUp({}, 0, 0)), []);
});

test("plaatsInLijst maakt een ontbrekende reservelijst aan als de hoofdlijst vol is", () => {
  const s = { main_pa: ["a", "b", "c", "d"] };
  assert.notEqual(plaatsInLijst(s, "main_pa", "reserve_pa", "N", 4, 2), null);
  assert.equal(s.reserve_pa[0], "N");
});

test("plaatsInLijst maakt een ontbrekende hoofdlijst aan", () => {
  const s = {};
  plaatsInLijst(s, "main_pa", "reserve_pa", "N", 4, 2);
  assert.equal(s.main_pa[0], "N");
});

test("plaatsInLijst geeft null als alles vol is", () => {
  const s = { main_pa: ["a", "b", "c", "d"], reserve_pa: ["A", "B"] };
  assert.equal(plaatsInLijst(s, "main_pa", "reserve_pa", "N", 4, 2), null);
});

test("sessieModus volgt het formaat van de sessie, ook als het event is teruggezet naar beide", () => {
  assert.equal(sessieModus("beide", { main_pa: [] }), "padelblokken");
  assert.equal(sessieModus("padelblokken", { main_padel: [] }), "beide");
  assert.equal(sessieModus("padelblokken", undefined), "padelblokken");
  assert.equal(sessieModus("beide", undefined), "beide");
  assert.equal(sessieModus("split", { main_pa: [] }), "split");
});

test("padelblokkenSpecs valt terug op standaardblokken als het event ze niet (meer) heeft", () => {
  const specs = padelblokkenSpecs({ sport: "beide", mainSize: 8, reserveSize: 0 });
  assert.deepEqual(specs.map(x => [x.key, x.mainSize, x.reserveSize, x.start, x.eind]),
    [["pa", 4, 2, "19:30", "20:30"], ["pb", 4, 2, "20:30", "21:30"], ["tennis", 8, 0, "20:00", "21:30"]]);
});

test("lijstGrootteVoor kent pa/pb ook als het event niet (meer) padelblokken is", () => {
  assert.deepEqual(lijstGrootteVoor({ sport: "beide", mainSize: 8, reserveSize: 0 }, "pa"), { mainSize: 4, reserveSize: 2 });
});

test("Losse Pols is altijd padelblokken, ook als het event nog op beide staat", () => {
  const et = normaliseerEventType({ id: "dinsdag_losse_pols", sport: "beide", mainSize: 8, reserveSize: 0, startTijd: "19:30", eindTijd: "21:30" });
  assert.equal(et.sport, "padelblokken");
  assert.deepEqual(padelblokkenSpecs(et).map(x => [x.key, x.mainSize, x.reserveSize]), [["pa", 4, 2], ["pb", 4, 2], ["tennis", 8, 0]]);
  assert.equal(et.mainSize, 8);
});

test("Losse Pols behoudt eigen blokinstellingen als die er al zijn", () => {
  const blokA = { label: { nl: "Eerste", en: "First" }, mainSize: 6, reserveSize: 1, startTijd: "19:00", eindTijd: "20:00" };
  const et = normaliseerEventType({ id: "dinsdag_losse_pols", sport: "padelblokken", mainSize: 8, reserveSize: 0, blokA });
  assert.equal(et.blokA.mainSize, 6);
  assert.equal(et.blokB.mainSize, 4);
});

test("andere events blijven ongewijzigd", () => {
  const vr = { id: "vrijdagochtend", sport: "padel", mainSize: 20, reserveSize: 4 };
  assert.deepEqual(normaliseerEventType(vr), vr);
});

test("volgordeVasteDeelnemers: vaste plekken eerst, random daarna zonder gaten", () => {
  const { volgordeVasteDeelnemers } = laadHelpers();
  const namen = ["A", "B", "C", "D", "E"];
  const uit = volgordeVasteDeelnemers(namen, ["B", "D"], () => 0);
  assert.deepEqual(uit.slice(0, 3), ["A", "C", "E"]);
  assert.deepEqual([...uit.slice(3)].sort(), ["B", "D"]);
  assert.equal(uit.length, 5);
});

test("volgordeVasteDeelnemers: zonder random-namen blijft de volgorde gelijk", () => {
  const { volgordeVasteDeelnemers } = laadHelpers();
  assert.deepEqual(volgordeVasteDeelnemers(["A", "B", "C"], []), ["A", "B", "C"]);
  assert.deepEqual(volgordeVasteDeelnemers(["A", "B"], undefined), ["A", "B"]);
});

test("volgordeVasteDeelnemers: random-volgorde wijkt af van de vorige lijst", () => {
  const { volgordeVasteDeelnemers } = laadHelpers();
  const namen = ["A", "B", "C", "D"];
  for (let i = 0; i < 200; i++) {
    const vorige = ["B", "C", "D"];
    const uit = volgordeVasteDeelnemers(namen, ["B", "C", "D"], null, vorige);
    assert.equal(uit[0], "A");
    assert.notDeepEqual(uit.slice(1), vorige);
  }
  // vaste rng die steeds dezelfde volgorde geeft: vangnet moet toch afwijken
  const uit = volgordeVasteDeelnemers(["B", "C"], ["B", "C"], () => 0.999, ["B", "C"]);
  assert.notDeepEqual(uit, ["B", "C"]);
});

test("uitgestelde random-vaste deelnemers komen tussen de handmatige inschrijvingen", () => {
  const { plaatsMetUitgesteld, maakUitgesteld } = laadHelpers();
  const rnd = () => 0; // volgendeNa = 2
  const u = maakUitgesteld(["R1", "R2"], 2, 8, 1000, rnd);
  assert.equal(u.deadline, 1000 + 2 * 3600 * 1000);
  assert.equal(u.volgendeNa, 2);
  const s = { main: { 0: "V1", 1: "V2", 2: "", 3: "", 4: "", 5: "", 6: "", 7: "" }, reserve: { 0: "", 1: "" }, uitgesteld: { main: u } };
  for (const n of ["M1", "M2", "M3", "M4"]) assert.ok(plaatsMetUitgesteld(s, "main", "reserve", n, 8, 2, rnd));
  const namen = Object.values(s.main).filter(Boolean);
  assert.deepEqual(namen, ["V1", "V2", "M1", "M2", "R1", "M3", "M4", "R2"]);
  assert.equal(s.uitgesteld, undefined);
});

test("uitgestelde plekken blijven gereserveerd; bij volle lijst komen ze er alsnog op", () => {
  const { plaatsMetUitgesteld, vrijVoorHandmatig } = laadHelpers();
  const rnd = () => 0.99; // volgendeNa = 3
  const s = { main: { 0: "V1", 1: "", 2: "", 3: "" }, reserve: { 0: "", 1: "" },
    uitgesteld: { main: { namen: ["R1"], teller: 0, volgendeNa: 3, deadline: 1 } } };
  assert.equal(vrijVoorHandmatig(s, "main", 4), 2);
  plaatsMetUitgesteld(s, "main", "reserve", "M1", 4, 2, rnd);
  plaatsMetUitgesteld(s, "main", "reserve", "M2", 4, 2, rnd);
  // lijst is nu vol voor handmatigen: R1 wordt direct geplaatst
  assert.deepEqual(Object.values(s.main), ["V1", "M1", "M2", "R1"]);
  plaatsMetUitgesteld(s, "main", "reserve", "M3", 4, 2, rnd);
  assert.equal(s.reserve[0], "M3");
});

test("plaatsUitgesteld(alle) zet alles neer en ruimt op; handmatig inschrijven haalt de naam uit uitgesteld", () => {
  const { plaatsUitgesteld, plaatsMetUitgesteld } = laadHelpers();
  const s = { main: { 0: "", 1: "", 2: "" }, reserve: {}, uitgesteld: { main: { namen: ["R1", "R2"], teller: 0, volgendeNa: 2, deadline: 1 } } };
  plaatsUitgesteld(s, "main", "reserve", 3, 0, true);
  assert.deepEqual(Object.values(s.main).slice(0, 2), ["R1", "R2"]);
  assert.equal(s.uitgesteld, undefined);
  const t = { main: { 0: "", 1: "", 2: "" }, reserve: {}, uitgesteld: { main: { namen: ["R1"], teller: 0, volgendeNa: 2, deadline: 1 } } };
  plaatsMetUitgesteld(t, "main", "reserve", "R1", 3, 0);
  assert.equal(t.uitgesteld, undefined);
  assert.equal(t.main[0], "R1");
});

test("random-vaste deelnemers wachten op een gereserveerde hoofdplek en gaan alleen als gewone reserve achteraan als de hoofdlijst vol is", () => {
  const { plaatsUitgesteld, plaatsMetUitgesteld, verwijderUitLijst } = laadHelpers();
  // main vol (door admin), reserve beschikbaar: uitgestelde gaat als gewone reserve achteraan, na de bestaande reserves
  const s = { main: { 0: "A", 1: "B" }, reserve: { 0: "X", 1: "" }, uitgesteld: { main: { namen: ["R1", "R2"], teller: 0, volgendeNa: 2, deadline: 1 } } };
  plaatsUitgesteld(s, "main", "reserve", 2, 3, true);
  assert.deepEqual(Object.values(s.reserve).filter(Boolean), ["X", "R1", "R2"]);
  assert.equal(s.uitgesteld, undefined);
  // zonder reserveplekken (tennis) blijft de naam uitgesteld staan
  const z = { main: { 0: "A", 1: "B" }, reserve: {}, uitgesteld: { main: { namen: ["R1"], teller: 0, volgendeNa: 2, deadline: 1 } } };
  plaatsUitgesteld(z, "main", "reserve", 2, 0, true);
  assert.deepEqual(z.uitgesteld.main.namen, ["R1"]);
  // onbekende mainSize (bijv. split-vangnet): niets naar de reserve zetten
  const sp = { main: { 0: "A" }, reserve: {}, uitgesteld: { main: { namen: ["R1"], teller: 0, volgendeNa: 2, deadline: 1 } } };
  plaatsUitgesteld(sp, "main", "reserve", undefined, undefined, true);
  assert.deepEqual(sp.uitgesteld.main.namen, ["R1"]);
  // admin voegt toe met gereserveerde plek: admin gaat naar reserve, plek blijft vrij voor R1
  const t = { main: { 0: "A", 1: "", 2: "" }, reserve: {}, uitgesteld: { main: { namen: ["R1", "R2"], teller: 0, volgendeNa: 3, deadline: 1 } } };
  plaatsMetUitgesteld(t, "main", "reserve", "Admin1", 3, 1000000);
  // 3 plekken, 1 bezet, 2 gereserveerd -> Admin1 naar reserve, R1 en R2 krijgen meteen hun plek
  assert.deepEqual(Object.values(t.main), ["A", "R1", "R2"]);
  assert.equal(t.reserve[0], "Admin1");
  // uitschrijven schuift reserve niet door naar een gereserveerde plek
  const u = { main: { 0: "A", 1: "B", 2: "C" }, reserve: { 0: "X", 1: "" }, uitgesteld: { main: { namen: ["R1"], teller: 0, volgendeNa: 2, deadline: 1 } } };
  verwijderUitLijst(u, { mainKey: "main", reserveKey: "reserve", listType: "main", idx: 0, mainSize: 3, reserveSize: 2 });
  assert.equal(u.reserve[0], "X");
  assert.deepEqual(Object.values(u.main).filter(Boolean), ["B", "C"]);  // 1 vrije plek, die is voor R1
});

// ── Lijsten met twee blokken (split): zelfde random-vaste logica als de andere lijsten ──
const splitEc = { sport: "split", blokA: { mainSize: 20 }, blokB: { mainSize: 12 } };
const legeSlots = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, ""]));

test("lijstGrootteVoor kent de maten van blok A en B bij een split-lijst (reserve onbeperkt)", () => {
  const { lijstGrootteVoor } = laadHelpers();
  assert.equal(lijstGrootteVoor(splitEc, "a").mainSize, 20);
  assert.equal(lijstGrootteVoor(splitEc, "b").mainSize, 12);
  assert.ok(lijstGrootteVoor(splitEc, "a").reserveSize >= 1000);
});

test("split blok A: random-vaste komen tussen de gewone inschrijvingen, plekken blijven vrij, daarna pas reserve", () => {
  const { plaatsInSplitBlok } = laadHelpers();
  const rnd = () => 0; // volgendeNa = 2
  const s = { main_a: { ...legeSlots(20), 0: "V1", 1: "V2", 2: "V3", 3: "V4", 4: "V5", 5: "V6" }, reserve_a: {}, main_b: legeSlots(12),
    uitgesteld: { main_a: { namen: ["R1", "R2", "R3"], teller: 0, volgendeNa: 2, deadline: 1e15 } } };
  for (let i = 1; i <= 13; i++) assert.ok(plaatsInSplitBlok(s, splitEc, "a", "M" + i, rnd), "M" + i + " moet een plek krijgen");
  const main = Object.values(s.main_a);
  assert.equal(main.filter(n => n && n.trim()).length, 20);
  assert.deepEqual([main[8], main[11], main[14]], ["R1", "R2", "R3"]);
  assert.deepEqual(Object.values(s.reserve_a), ["M12", "M13"]);
  assert.equal(s.uitgesteld, undefined);
});

test("split blok B werkt ook, met eigen uitgesteld-lijst", () => {
  const { plaatsInSplitBlok } = laadHelpers();
  const rnd = () => 0;
  const s = { main_a: legeSlots(20), main_b: { ...legeSlots(12), 0: "V1" }, reserve_b: {},
    uitgesteld: { main_b: { namen: ["R1"], teller: 0, volgendeNa: 2, deadline: 1e15 } } };
  for (let i = 1; i <= 10; i++) assert.ok(plaatsInSplitBlok(s, splitEc, "b", "M" + i, rnd));
  assert.equal(Object.values(s.main_b).filter(n => n && n.trim()).length, 12); // 1 vast + R1 + 10 gewone
  assert.ok(Object.values(s.main_b).includes("R1"));
  assert.equal(s.uitgesteld, undefined);
  assert.ok(plaatsInSplitBlok(s, splitEc, "b", "M11", rnd));
  assert.deepEqual(Object.values(s.reserve_b), ["M11"]);
});

test("split: zonder uitgestelde namen blijft inschrijven zoals voorheen (hoofdlijst, dan reserve achteraan)", () => {
  const { plaatsInSplitBlok } = laadHelpers();
  const s = { main_a: { 0: "A", 1: "B" }, reserve_a: {}, main_b: legeSlots(12) };
  const ec = { sport: "split", blokA: { mainSize: 2 }, blokB: { mainSize: 12 } };
  assert.ok(plaatsInSplitBlok(s, ec, "a", "C"));
  assert.ok(plaatsInSplitBlok(s, ec, "a", "D"));
  assert.deepEqual(Object.values(s.reserve_a), ["C", "D"]);
});

test("split: uitschrijven schuift de reserve niet door naar een plek die voor een random-vaste is gereserveerd", () => {
  const { verwijderUitSplitBlok } = laadHelpers();
  const s = { main_a: { 0: "A", 1: "B", 2: "C" }, reserve_a: { 0: "X" }, uitgesteld: { main_a: { namen: ["R1"], teller: 0, volgendeNa: 2, deadline: 1e15 } } };
  const ec = { sport: "split", blokA: { mainSize: 3 }, blokB: { mainSize: 1 } };
  verwijderUitSplitBlok(s, ec, "a", "main", 0);
  assert.deepEqual(Object.values(s.main_a).filter(Boolean), ["B", "C"]);
  assert.deepEqual(Object.values(s.reserve_a), ["X"]);
  // zonder uitgestelde namen schuift de reserve wel door
  const t = { main_a: { 0: "A", 1: "B", 2: "C" }, reserve_a: { 0: "X" } };
  verwijderUitSplitBlok(t, ec, "a", "main", 0);
  assert.deepEqual(Object.values(t.main_a).filter(Boolean), ["B", "C", "X"]);
});
