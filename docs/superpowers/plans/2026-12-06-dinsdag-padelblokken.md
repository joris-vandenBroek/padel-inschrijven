# Dinsdag padelblokken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Het event Losse Pols (`dinsdag_losse_pols`) krijgt links "Padel blok 1" en "Padel blok 2" (elk 4 plekken, 2 reserve) en rechts Tennis, met een overlapregel voor dubbel inschrijven.

**Architecture:** Nieuw sporttype `padelblokken` in de bestaande single-file app. Sessiekeys `main_pa/reserve_pa/main_pb/reserve_pb` naast `main_tennis/reserve_tennis`, met vaste-grootte reserve-arrays (zoals `beide`). Een klein set pure helpers (tijdoverlap, lijstspecificaties) is los testbaar; de rest wordt bestaande per-sport-code die per lijstsleutel (`"pa"`, `"pb"`, `"tennis"`) in plaats van met `eventConfig.mainSize` rekent. Oud-formaat sessies (`main_padel` aanwezig) blijven de bestaande `beide`-paden gebruiken.

**Tech Stack:** Vanilla JS in `inschrijflijst.html`, Firebase Realtime Database, `node --test` voor de pure helpers.

**Spec:** `docs/superpowers/specs/2026-12-06-dinsdag-padelblokken-design.md`

## Global Constraints

- Padel blok 1: 19:30–20:30, blok 2: 20:30–21:30; elk blok 4 plekken, 2 reserve.
- Tennis: 8 plekken, 0 reserve (bestaande `mainSize`/`reserveSize`), tijd standaard 20:00–21:30.
- Overlapregel: een naam mag niet op twee lijsten staan waarvan de tijden overlappen; aansluiten (20:30 = 20:30) is geen overlap; lijsten zonder tijd gelden als overlappend met alles.
- Tijdnotatie in config: `"19:30"` / `"9:00"` (geen verplichte leading zero), invoer 24-uurs (`fromTimeInput`).
- Bestaande types `beide`, `split` en enkelvoudig, en oud-formaat sessies, mogen niet van gedrag veranderen.
- Geen nieuw event; sporttype-waarde is `"padelblokken"`, dropdown-label "Padel in 2 blokken & Tennis".
- App blijft één bestand zonder build; geen nieuwe dependencies. Alleen `node:test` voor tests.

## Review Focus

- Oude sessie (`main_padel` aanwezig, zoals 8 december) onder een event dat al op `padelblokken` staat: moet de bestaande `beide`-weergave en logica gebruiken, zonder fout.
- Reservelijst van een padelblok is vol (2 gevuld): inschrijven geeft "geen plek", geen derde reserve.
- Uitschrijven uit `main_pa` met reserve gevuld: eerste reserve schuift door naar main en `reserve_pa` krijgt vaste grootte 2 terug, zonder `main_pb` te raken.
- Naam staat in blok 1 en probeert tennis: geweigerd (overlap); naam in blok 1 probeert blok 2: toegestaan.
- Vaste deelnemers voor `_pa`, `_pb`, `_tennis`: meer dan 4 per blok worden afgekapt; ontbrekende keys geven lege lijsten.
- Hoofdletters/spaties in namen bij overlapcontrole (`"  chris "` = `"Chris"`).

---

### Task 1: Pure helpers voor tijdoverlap en lijstspecificaties

**Files:**
- Modify: `inschrijflijst.html` (nieuw blok tussen de markers `// ═══ PADELBLOKKEN-HELPERS ═══` / `// ═══ EINDE PADELBLOKKEN-HELPERS ═══`, vlak vóór `function isBeideSport()`)
- Create: `tests/padelblokken.test.mjs`, `tests/laad-helpers.mjs`

**Interfaces:**
- Produces: `tijdNaarMinuten(t: string): number | null`; `tijdenOverlappen(a: {start?: string, eind?: string}, b: {start?: string, eind?: string}): boolean`; `padelblokkenSpecs(ec): Array<{key: "pa"|"pb"|"tennis", sport: "padel"|"tennis", label: {nl, en}, mainKey: string, reserveKey: string, mainSize: number, reserveSize: number, start?: string, eind?: string}>`; `overlapConflict(session, naam: string, key: string, specs): spec | null` (geeft de spec terug waar `naam` al op staat en die overlapt met `key`, of `null`).
- `tests/laad-helpers.mjs` exporteert de helpers door de tekst tussen de markers uit `inschrijflijst.html` te lezen en met `new Function` uit te voeren.

- [ ] **Step 1: Write the failing tests** in `tests/padelblokken.test.mjs`: `tijdNaarMinuten("19:30") === 1170`, `("9:00") === 540`, `("x") === null`; `tijdenOverlappen({start:"19:30",eind:"20:30"},{start:"20:30",eind:"21:30"}) === false`; `({start:"19:30",eind:"20:30"},{start:"20:00",eind:"21:30"}) === true`; `({},{start:"20:00",eind:"21:30"}) === true`; `padelblokkenSpecs` met `{blokA,blokB,tennis,mainSize:8,reserveSize:0}` geeft keys `["pa","pb","tennis"]`, sizes `[4,4,8]`, reserve `[2,2,0]`; `overlapConflict` voor naam `"  chris "` in `main_pa` en key `"pb"` is `null`, voor key `"tennis"` is `.key === "pa"`, en matcht hoofdletterongevoelig over `main_*` én `reserve_*`.
- [ ] **Step 2: Run** `node --test tests/` — Expected: FAIL (helpers niet gedefinieerd / markers ontbreken).
- [ ] **Step 3: Implement** de vier functies tussen de markers; `padelblokkenSpecs` leest `ec.blokA`, `ec.blokB` (`mainSize`, `reserveSize`, `startTijd`, `eindTijd`, `label`) en voor tennis `ec.tennis` (`startTijd`, `eindTijd`) plus `ec.mainSize`/`ec.reserveSize`; `overlapConflict` vergelijkt getrimd en lowercase.
- [ ] **Step 4: Run** `node --test tests/` — Expected: PASS.
- [ ] **Step 5: Commit** `git add tests inschrijflijst.html && git commit -m "feat(padelblokken): helpers voor tijdoverlap en lijstspecificaties"`.

### Task 2: Config en beheer-formulier

**Files:**
- Modify: `inschrijflijst.html` — sporttype-dropdown (`<option value="beide">` bij `etSport`), `toggleEtSportVelden()`, nieuw veldblok `#etPadelblokkenVelden` naast `#etSplitVelden`, `openEventTypeModal` (vult velden), `slaEventTypeOp()`, lijstregel in `renderEventTypeLijst` (`maxTekst`, tijden).

**Interfaces:**
- Consumes: `fromTimeInput`/`toTimeInput` (bestaand, 24-uurs).
- Produces: eventtype-record met `sport:"padelblokken"`, `blokA/blokB: {label:{nl,en}, mainSize, reserveSize, startTijd, eindTijd}`, `tennis: {startTijd, eindTijd}`, plus top-level `mainSize`/`reserveSize` voor tennis; `startTijd`/`eindTijd` top-level = begin blok 1 / eind van het laatste einde (voor header en sessie-`time`).

- [ ] **Step 1:** Voeg `<option value="padelblokken">🎾 Padel in 2 blokken &amp; Tennis</option>` toe; `toggleEtSportVelden()` toont `#etPadelblokkenVelden` alleen voor dit type en verbergt dan `#etCapaciteitGrid` voor padel maar laat tennis-aantallen staan (hergebruik `etMainSize`/`etReserveSize` met label "Tennis: max deelnemers/reserve").
- [ ] **Step 2:** Veldblok met per padelblok: label NL/EN, start, eind (tekstvelden, 24-uurs), max deelnemers (standaard 4), max reserve (standaard 2); plus tennis start/eind (standaard `20:00`/`21:30`). Opslaan valideert in `slaEventTypeOp()` dat alle tijden geldig zijn (`fromTimeInput` niet leeg) en schrijft het record zoals boven; top-level `startTijd` = `blokA.startTijd`, `eindTijd` = de latere van `blokB.eindTijd` en `tennis.eindTijd`.
- [ ] **Step 3: Verify** in de browser (zie Task 6 testroute): formulier openen voor een testevent, kiezen "Padel in 2 blokken & Tennis", opslaan, heropenen — velden blijven staan; Expected: Firebase-record bevat `blokA`, `blokB`, `tennis`.
- [ ] **Step 4: Commit** `feat(padelblokken): sporttype en beheerformulier`.

### Task 3: Modus-helpers, sessie-initialisatie en vaste deelnemers

**Files:**
- Modify: `inschrijflijst.html` — `isBeideSport()`, nieuw `isPadelblokkenSport()`, `initialiseerSessie()`, `telDeelnemersSessie()`, `laadVasteDeelnemers()`, `renderVasteDeelnemers()`, vaste-deelnemers-sectie in de HTML (naast `#vdBeideSection`), `vdLijstConfig(sport)` (de functie rond regel 3479 met de `_padel`/`_a`-paden), `verwijderVasteDeelnemer`.

**Interfaces:**
- Produces: `isBeideSport(): boolean` = `eventConfig.sport === "beide" || (eventConfig.sport === "padelblokken" && currentSession?.main_padel !== undefined)`; `isPadelblokkenSport(): boolean` = `eventConfig.sport === "padelblokken" && !isBeideSport()`. Vaste-deelnemerspaden `instellingen/vasteDeelnemersPerType/<id>_pa`, `_pb`, `_tennis` (max per sleutel uit `padelblokkenSpecs`).

- [ ] **Step 1:** Herdefinieer `isBeideSport()` en voeg `isPadelblokkenSport()` toe zoals boven (oude lijsten blijven door alle bestaande `beide`-paden lopen).
- [ ] **Step 2:** In `initialiseerSessie` een tak `padelblokken` die `main_pa/reserve_pa/main_pb/reserve_pb/main_tennis/reserve_tennis` aanmaakt met `leeg(spec.mainSize)`/`leeg(spec.reserveSize)` en de vaste deelnemers per sleutel invult (afkappen op `mainSize`). Return-waarde = totaal aantal vaste deelnemers.
- [ ] **Step 3:** `telDeelnemersSessie` telt ook `main_pa/pb/tennis` (en reserve-prefix); `laadVasteDeelnemers`/`renderVasteDeelnemers`/`vdLijstConfig`/toevoegen/verwijderen kennen de sleutels `pa`, `pb`, `tennis`, met een eigen sectie `#vdPadelblokkenSection` (3 lijsten).
- [ ] **Step 4: Verify** met `node --test tests/` (ongewijzigd groen) en in de browser: vaste deelnemer toevoegen aan blok 1, nieuwe lijst aanmaken; Expected: de naam staat in `main_pa[0]`.
- [ ] **Step 5: Commit** `feat(padelblokken): sessie-initialisatie en vaste deelnemers`.

### Task 4: Weergave

**Files:**
- Modify: `inschrijflijst.html` — `render()` (dispatch en verbergen van `doeMeeBtn`/`iemandAndersBtn`), nieuw `renderPadelblokken()`, hergebruik van `createBeideSlot`, CSS naast `.beide-kolommen`.

**Interfaces:**
- Consumes: `padelblokkenSpecs(eventConfig)`, `slotArray`, `isLijstVerlopen`.
- Produces: `renderPadelblokken()`; knoppen `onclick="joinFirstFree('pa'|'pb'|'tennis')"`; elementen `#countPA`, `#countPB`, `#countTennis`.

- [ ] **Step 1:** In `render()`: `if (isPadelblokkenSport()) renderPadelblokken(); else if (isBeideSport()) renderBeide(); …`; verberg de algemene knoppen ook voor `padelblokken`.
- [ ] **Step 2:** `renderPadelblokken()` toont links twee gestapelde padelblokken (kop met naam, tijd, teller, "Doe mee", dan 4 slots, reserve-divider "Reserve (max 2)" en 2 reserveslots) en rechts de tennislijst zoals `renderBeide`; reserve-aantal per lijst is `max(spec.reserveSize, aantal gevuld)`. Teller in `#countBadge` is totaal van alle drie de mainlijsten.
- [ ] **Step 3: Verify** in browser: nieuwe testlijst toont 3 koppen met juiste tijden en 4/4/8 lege plekken; op mobiel (375 px) staan de kolommen naast elkaar of netjes gestapeld zoals bij `beide`.
- [ ] **Step 4: Commit** `feat(padelblokken): weergave links twee padelblokken, rechts tennis`.

### Task 5: Inschrijven, uitschrijven en beheer met overlapregel

**Files:**
- Modify: `inschrijflijst.html` — `joinFirstFree`, `doJoinTransaction`, `confirmRemove`, `doRemoveTransaction`, `adminRemove` (+ zijn transactiefunctie), de beheerder-toevoegfunctie (blok met `pendingAdminSlot`, rond `alles = isBeideSport()`), `_pendingJoinSport`-afhandeling na identiteit.

**Interfaces:**
- Consumes: `padelblokkenSpecs`, `overlapConflict`, `isPadelblokkenSport()`.
- Produces: `lijstGrootte(sport: string | null): {mainSize: number, reserveSize: number}` — voor `pa/pb/tennis` uit de specs onder `padelblokken`, anders `eventConfig.mainSize/reserveSize`; alle bovengenoemde functies gebruiken dit in plaats van `eventConfig.mainSize/reserveSize`.

- [ ] **Step 1:** Voeg `lijstGrootte(sport)` toe en vervang in de zes functies elk gebruik van `eventConfig.mainSize`/`eventConfig.reserveSize` door de waarden uit `lijstGrootte(sport)`.
- [ ] **Step 2:** In `joinFirstFree` en de beheerder-tak: onder `isPadelblokkenSport()` de "al op de lijst"-controle vervangen door `overlapConflict(currentSession, identity, sport, specs)`; bij conflict `showToast(t("alOpLijst"))` en stoppen. Een naam in blok 1 mag dus in blok 2, niet op tennis. Bij toestemmen in het andere padelblok toon de bestaande bevestiging `alInAnderBlokBevestigMsg` met de labels van beide blokken.
- [ ] **Step 3:** Voeg een nieuwe i18n-tekst `overlapMelding` (NL/EN: "Je staat al op {lijst}; die tijd overlapt.") toe en gebruik die in plaats van `alOpLijst` bij een tijdoverlap met een ander blok of tennis.
- [ ] **Step 4: Verify** (browser, testlijst): vijf namen op blok 1 → de vijfde komt op reserve, de zevende krijgt "geen plek"; uitschrijven van de eerste schuift de eerste reserve door; naam in blok 1 → blok 2 lukt, tennis geweigerd met `overlapMelding`.
- [ ] **Step 5: Commit** `feat(padelblokken): inschrijven en uitschrijven met overlapregel`.

### Task 6: Reset, kopiëren, delen, exporteren, docs en uitrol

**Files:**
- Modify: `inschrijflijst.html` — `confirmClearList`, kopieer-lijst (`lines.push` bij `— Padel —`), `shareLink`, PDF/export (functies rond `appendRow`), `inschrijvenTekst…`-hulptekst; `CLAUDE.md`, `README.md`.

- [ ] **Step 1:** `confirmClearList`: onder `padelblokken` `update = {main_pa: leeg(a.mainSize), reserve_pa: leeg(a.reserveSize), main_pb: …, reserve_pb: …, main_tennis: leeg(s), reserve_tennis: leeg(r)}`.
- [ ] **Step 2:** Kopiëren, export en `shareLink` krijgen een tak met koppen "Padel blok 1 (19:30–20:30)", "Padel blok 2 (20:30–21:30)" en "Tennis (20:00–21:30)"; deellink toont de overkoepelende tijd uit `currentSession.time`.
- [ ] **Step 3:** Hulptekst `inschrijvenTekstPadelblokken` (NL/EN) en gebruik die in de helpfunctie naast Split/Beide.
- [ ] **Step 4:** `CLAUDE.md` en `README.md`: sporttype `padelblokken`, datastructuur, `_pa/_pb/_tennis` vaste deelnemers, overlapregel, en dat oud-formaat sessies `beide`-gedrag houden.
- [ ] **Step 5: Verify** — `node --test tests/` groen; testroute: maak in het beheer tijdelijk een event `test_padelblokken` (niet `dinsdag_losse_pols`), maak een lijst op een verre datum, doorloop Tasks 2–5, leeg en verwijder het testevent en de testlijst daarna.
- [ ] **Step 6: Commit en push** pas na akkoord van de gebruiker: `feat(padelblokken): reset, export, deellink en docs`.
- [ ] **Step 7 (uitrol, handmatig door de gebruiker):** in het beheer het event Losse Pols openen, sport op "Padel in 2 blokken & Tennis", tijden en aantallen controleren, opslaan; vaste deelnemers per blok invullen; oud-formaat lijsten (zoals 8 december) blijven de oude weergave houden.
