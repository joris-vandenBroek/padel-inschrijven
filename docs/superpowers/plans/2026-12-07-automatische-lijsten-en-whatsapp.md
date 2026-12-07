# Automatische lijsten en WhatsApp-melding — Implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Elke dinsdag maakt een geplande taak de vrijdaglijst (14:00) en de Losse Pols-lijst (21:30) aan in Firebase en kondigt een bot ze aan in WhatsApp, eerst in een testgroep.

**Architecture:** Een nieuwe **privé** GitHub-repo `padel-automatisering` met kleine Node-modules (tijd, sessie bouwen, Firebase-REST, aanmaken, bericht, versturen) en twee workflows. De app-repo blijft ongewijzigd, op een notitie in CLAUDE.md na. Fase 0 is een wegwerp-spike van de WhatsApp-bot; fase 1 (lijsten) staat los van de uitkomst daarvan.

**Tech Stack:** Node 20+ (ESM, `node --test`, geen build), GitHub Actions, Firebase Realtime Database via REST, voor WhatsApp een niet-officiële bibliotheek (Baileys of gelijkwaardig, vast te leggen in de spike).

**Spec:** `docs/superpowers/specs/2026-12-07-automatische-lijsten-en-whatsapp-design.md` (app-repo `padel-inschrijven`). Het sessieformaat komt uit `inschrijflijst.html`: `initialiseerSessie` (regel ~1866), `normaliseerEventType` (~2046), `padelblokkenSpecs` (~2057), `datumNaarTitel` (~1977), `volgendeSessiedag` (~1969).

## Global Constraints

- Tijdzone **Europe/Amsterdam**; GitHub-cron rekent in UTC, dus het script beslist zelf of het binnen het venster valt.
- Vrijdag: event `vrijdagmorgen_2_blokken`, aanmaken **dinsdag 14:00**, doeldatum = eerstvolgende vrijdag na vandaag (+3 dagen). Losse Pols: event `dinsdag_losse_pols`, aanmaken **dinsdag 21:30**, doeldatum = +7 dagen.
- Het script draait elke **30 minuten** in een venster na het doeltijdstip en is herhaalbaar. Vrijdag: **180 minuten**. Losse Pols: **150 minuten** (21:30–24:00), zodat het venster niet over middernacht loopt — na 00:00 geeft de doeldatum-berekening de verkeerde dag.
- Het script **verwijdert nooit**, **overschrijft nooit** een bestaande sessie en **zet de actieve datum nooit terug**. Bestaat de datum met een ander event type: fout, geen schrijfactie.
- `dinsdag_losse_pols` staat in Firebase als `sport: "beide"` en moet worden genormaliseerd naar `padelblokken` (blokken 19:30–20:30 en 20:30–21:30, 4 plekken + 2 reserve per blok, tennis 8 plekken + 0 reserve). Alleen sporten `split` en `padelblokken` zijn ondersteund; andere geven een fout.
- Berichten: vrijdag-link `https://tinyurl.com/padel-inschrijven`, dinsdag-link `https://tinyurl.com/DeLossePols`. Tekst is `🎾 <titel> · <tijd>` / `De inschrijving is geopend – schrijf je snel in, vol = vol!` / `Sign-up is open – register quickly, spots fill up fast!` / link. Pin: **7 dagen**.
- Een lijst wordt alleen aangekondigd als de automatisering hem zelf heeft aangemaakt en hij nog niet is aangekondigd. De status staat in de privé-repo, niet in Firebase.
- De WhatsApp-sessie staat alleen **versleuteld** in de privé-repo; de sleutel is een GitHub-geheim. Nooit in de app-repo (publiek), nooit in logs.
- Geen persoonsgegevens (namen van deelnemers) in testbestanden of fixtures.
- Fase 1 en 2 gebruiken tot de testweken voorbij zijn **alleen een testgroep** voor WhatsApp.
- Geen runtime-afhankelijkheden behalve de WhatsApp-bibliotheek.

## Review Focus

- Zomer-/wintertijdwissel (Amsterdam 14:00 is 13:00Z in winter, 12:00Z in zomer): het venster moet na 29 maart en 25 oktober blijven kloppen.
- Vaste deelnemers ontbreken, zijn `null`, geen array of zijn er meer dan er plekken zijn: lege lijst of afgekapt op `mainSize`, nooit een crash.
- Reserve van grootte 0 (tennis): Firebase bewaart een lege lijst niet, de terugleescontrole mag daar niet op falen.
- De datum bestaat al **met inschrijvingen**: niets wijzigen, ook niet de lijst "vers" aanmaken.
- Twee runs tegelijk (handmatig gestart naast de planning): maximaal één aanmaak en één bericht.
- Jaarwisseling: dinsdag 29 december 2026 geeft vrijdag 1 januari 2027 en dinsdag 5 januari 2027.

## Bestandsstructuur (repo `padel-automatisering`)

```
package.json                     scripts: test = node --test tests/
config.json                      regels per event (zie Task 6)
lib/tijd.mjs                     Amsterdamse tijd, doeldatum, venster, titel
lib/sessie.mjs                   normaliseren en bouwen van sessies
lib/firebase.mjs                 REST-client met voorwaardelijk schrijven
lib/maak-lijst.mjs               orkestratie per event
lib/bericht.mjs                  berichttekst
lib/status.mjs                   aangemaakt/aangekondigd-status
lib/sessie-crypto.mjs            versleutelen van de WhatsApp-sessie
lib/whatsapp.mjs                 verbinden, plaatsen en pinnen
scripts/lijsten.mjs              CLI: maakt lijsten en bericht-opdrachten
scripts/aankondigen.mjs          CLI: plaatst berichten voor nieuwe lijsten
spike/                           wegwerp, gemarkeerd, met BEVINDINGEN.md
tests/                           *.test.mjs en fixtures/
status/aangekondigd.json         door de workflow bijgehouden
.github/workflows/               lijsten.yml, whatsapp-spike.yml
```

---

## Fase 0 — Spike WhatsApp (wegwerp, in testgroep)

### Task 1: Lokale spike — koppelen, plaatsen, pinnen

**Files:**
- Create: privé GitHub-repo `padel-automatisering` (na bevestiging van Joris), `package.json`, `.gitignore` (met `spike/auth/`), `spike/koppel.mjs`, `spike/verstuur.mjs`, `spike/BEVINDINGEN.md`

Dit is een spike: geen tests, label "WEGWERP" bovenaan elk spike-bestand.

- [ ] **Step 1:** Maak de privé-repo en `package.json`; kies en installeer de bibliotheek (Baileys of gelijkwaardig). Noteer de versie en de reden in `spike/BEVINDINGEN.md`.
- [ ] **Step 2: Joris** maakt een testgroep met alleen zichzelf en het bot-nummer en maakt het bot-nummer beheerder.
- [ ] **Step 3:** `spike/koppel.mjs` koppelt het bot-nummer (QR-code of koppelcode, Joris scant op de telefoon met de eSIM) en slaat de sessie in `spike/auth/` op. Joris voert dit lokaal uit; geef hem de exacte commando's.
- [ ] **Step 4:** `spike/verstuur.mjs <groep> <tekst>` verbindt, zoekt de groep-id op, plaatst het bericht en pint het 7 dagen. Geef ook de gevonden groep-id's weer.
- [ ] **Step 5:** Voer uit en leg vast in `BEVINDINGEN.md`: komt het bericht aan, is het gepind, verschijnt een voorbeeldkaart (zo niet, kan die worden meegegeven), blijft de koppeling staan nadat de telefoon een dag in de vergrendelde map ligt.
- [ ] **Step 6: Commit** `spike/` en `BEVINDINGEN.md` (nooit `spike/auth/`).

### Task 2: Sessie-versleuteling en spike vanuit GitHub Actions

**Files:**
- Create: `lib/sessie-crypto.mjs`, `tests/sessie-crypto.test.mjs`, `.github/workflows/whatsapp-spike.yml`

**Interfaces:**
- Produces: `versleutel(data: Buffer, sleutel: string): Buffer` en `ontsleutel(data: Buffer, sleutel: string): Buffer` (AES-256-GCM met sleutel afgeleid via `crypto.scryptSync`, willekeurige salt en iv voorop in de uitvoer).

- [ ] **Step 1: Write the failing test** — `ontsleutel(versleutel(b, "k"), "k")` is gelijk aan `b`; `ontsleutel(versleutel(b, "k"), "x")` gooit; een gewijzigde byte in de uitvoer gooit; twee keer versleutelen van dezelfde invoer geeft verschillende uitvoer.
- [ ] **Step 2: Run** `node --test tests/sessie-crypto.test.mjs` — verwacht FAIL (module bestaat niet).
- [ ] **Step 3: Implement** de twee functies in `lib/sessie-crypto.mjs` met alleen `node:crypto`.
- [ ] **Step 4: Run** de test — verwacht PASS.
- [ ] **Step 5:** Joris zet de sleutel als GitHub-geheim `WA_SESSIE_SLEUTEL`; versleutel de lokale sessie uit Task 1 naar `spike/sessie.enc` en commit dat bestand.
- [ ] **Step 6:** `whatsapp-spike.yml` (alleen `workflow_dispatch`, `concurrency`-groep): ontsleutel de sessie, verbind, plaats een testbericht in de testgroep, sla de bijgewerkte sessie versleuteld op en commit die terug.
- [ ] **Step 7:** Start de workflow **twee keer** na elkaar. Slaagt de tweede ook zonder opnieuw koppelen? Leg de uitkomst en wat WhatsApp deed (verbinden vanaf een datacenter-IP) vast in `BEVINDINGEN.md`.
- [ ] **Step 8: Commit.**

**Go/no-go A (Joris beslist):** lukt plaatsen, pinnen én een overlevende sessie? Zo niet: Task 8 t/m 10 vervallen, de vaste link in de groepsbeschrijving is de terugval en Task 11 meldt dat. Fase 1 gaat door.

---

## Fase 1 — Lijsten automatisch aanmaken

### Task 3: Tijdhelpers

**Files:**
- Create: `lib/tijd.mjs`, `tests/tijd.test.mjs`

**Interfaces:**
- Produces:
  - `amsterdamNu(nu: Date): { datum: string /* YYYY-MM-DD */, uur: number, minuut: number, weekdag: number /* 0=zo */ }`
  - `volgendeSessiedag(dag: number, nu: Date): string` — eerstvolgende dag **na** vandaag (zoals `volgendeSessiedag` in de app)
  - `inVenster(nu: Date, regel: { weekdag: number, uur: number, minuut: number, vensterMinuten: number }): boolean` — van het doeltijdstip (inclusief) tot `vensterMinuten` later (exclusief), op die Amsterdamse weekdag
  - `datumNaarTitel(datum: string): string` — `"Vrijdag 11 december"` (dagnaam met hoofdletter, maandnaam klein, zoals in de app)

- [ ] **Step 1: Write the failing tests** met deze waarden:
  - winter: `inVenster(new Date("2026-12-08T13:00:00Z"), {weekdag:2,uur:14,minuut:0,vensterMinuten:180})` is `true`; `…T12:59Z` is `false`; `…T15:59Z` is `true`; `…T16:00Z` is `false`.
  - zomer: `new Date("2027-06-15T12:00:00Z")` is dinsdag 14:00 en geeft `true`; na de wissel van 29 maart 2027 (`2027-03-30T12:00:00Z`) ook `true`; na 25 oktober 2026 (`2026-10-27T13:00:00Z`) `true`.
  - Losse Pols winter, `{weekdag:2,uur:21,minuut:30,vensterMinuten:150}`: `2026-12-08T20:30:00Z` is `true`; `2026-12-08T22:59:00Z` (23:59 NL) is `true`; `2026-12-08T23:00:00Z` (00:00 NL, woensdag) is `false`.
  - `volgendeSessiedag(5, new Date("2026-12-08T13:00:00Z"))` is `"2026-12-11"`; `volgendeSessiedag(2, …)` is `"2026-12-15"`; jaarwisseling: `new Date("2026-12-29T13:00:00Z")` geeft `"2027-01-01"` en `"2027-01-05"`.
  - `datumNaarTitel("2026-12-11")` is `"Vrijdag 11 december"`; `datumNaarTitel("2026-12-15")` is `"Dinsdag 15 december"`; `datumNaarTitel("2027-01-01")` is `"Vrijdag 1 januari"`.
- [ ] **Step 2: Run** `node --test tests/tijd.test.mjs` — FAIL.
- [ ] **Step 3: Implement** met `Intl.DateTimeFormat("en-CA"/"nl-NL", { timeZone: "Europe/Amsterdam" })`; neem `DAGNAMEN.nl` en `MONTHS.nl` letterlijk uit `inschrijflijst.html` over.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: tijdhelpers voor Amsterdamse tijd`.

### Task 4: Sessie bouwen

**Files:**
- Create: `lib/sessie.mjs`, `tests/sessie.test.mjs`, `tests/fixtures/event-types.json` (kopie van `instellingen/eventTypes`), `tests/fixtures/sessie-vrijdag.json`, `tests/fixtures/sessie-dinsdag.json` (structuur van echte sessies, namen vervangen)

**Interfaces:**
- Consumes: `datumNaarTitel` (Task 3).
- Produces:
  - `normaliseerEventType(et: object): object` — zoals in de app (alleen `dinsdag_losse_pols` wordt `padelblokken`, met standaardblokken als ze ontbreken)
  - `bouwSessie(et: object, datum: string, vasteDeelnemers: Record<string, string[]>): object` — `vasteDeelnemers` met sleutels `a`,`b` (split) of `pa`,`pb`,`tennis` (padelblokken); gooit `Error("sport niet ondersteund: <sport>")` voor andere sporten.
  - `vasteDeelnemersPaden(et: object): Record<string, string>` — sleutel → Firebase-pad (`instellingen/vasteDeelnemersPerType/<id>_a` enz.)

- [ ] **Step 1: Write the failing tests:**
  - split: `bouwSessie(vrijdagEt, "2026-12-11", { a: ["X"], b: [] })` heeft `title "Vrijdag 11 december"`, `time "9:00 – 12:00 uur"`, `eventType "vrijdagmorgen_2_blokken"`, `main_a` met 20 sleutels waarvan `0 === "X"` en de rest `""`, `main_b` met 12 lege sleutels, `reserve_a` en `reserve_b` als `{}`, en `aangemaaktOp` gelijk aan `{ ".sv": "timestamp" }`.
  - padelblokken: `bouwSessie(normaliseerEventType(dinsdagEt), "2026-12-15", { pa: [], pb: [], tennis: [] })` heeft `time "19:30 – 21:30 uur"`, `main_pa`/`main_pb` met 4 lege plekken en `reserve_pa`/`reserve_pb` met 2, `main_tennis` met 8 en `reserve_tennis` als `{}`.
  - `normaliseerEventType` van het dinsdag-event uit de fixture geeft `sport "padelblokken"`; van het vrijdag-event blijft het ongewijzigd.
  - meer vaste deelnemers dan plekken wordt afgekapt op `mainSize`; `undefined`/`null`/geen array voor een sleutel geeft een lege lijst.
  - `bouwSessie({ ...vrijdagEt, sport: "padel" }, …)` gooit `sport niet ondersteund: padel`.
  - de bovenste sleutels van het resultaat zijn gelijk aan die van de fixtures `sessie-vrijdag.json` en `sessie-dinsdag.json`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** door `normaliseerEventType`, `PADELBLOKKEN_STANDAARD`, `padelblokkenSpecs` en de `data`-opbouw uit `initialiseerSessie` over te nemen. `leeg(size)` geeft `{0:"",…}`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: sessie bouwen voor split en padelblokken`.

### Task 5: Firebase-client en schrijftest

**Files:**
- Create: `lib/firebase.mjs`, `tests/firebase.test.mjs`

**Interfaces:**
- Produces: `maakFirebase({ baseUrl: string, fetch?: typeof fetch }): { lees(pad: string): Promise<any>, schrijfAlsNieuw(pad: string, data: any): Promise<boolean>, zet(pad: string, waarde: any): Promise<void> }`
  - `lees`: GET `<baseUrl>/<pad>.json`; geeft `null` als er niets is.
  - `schrijfAlsNieuw`: PUT met header `if-match: null_etag`; `true` bij 200, `false` bij 412, gooit bij andere statussen.
  - `zet`: PUT; gooit bij niet-2xx.
  - `baseUrl` is de `databaseURL` uit `inschrijflijst.html` (staat ook in `config.json`).

- [ ] **Step 1: Write the failing tests** met een nepfetch: `schrijfAlsNieuw` stuurt PUT naar `<baseUrl>/sessies/2026-12-11.json` met `if-match: null_etag` en body = JSON van `data`; geeft `true` bij 200, `false` bij 412, gooit bij 500; `lees` geeft `null` bij JSON `null`; `zet` gooit bij 401.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** met `fetch` (injecteerbaar). **Step 4: Run** — PASS.
- [ ] **Step 5: Schrijftest tegen Firebase** (handmatig, na bevestiging van Joris): schrijf `{ test: true }` naar `sessies/2099-12-31` met `schrijfAlsNieuw` en lees het terug. Slaagt het zonder inloggen, dan gaat de rest van het plan door; faalt het (401/403), stop dan en meld dat het script een eigen toegangssleutel nodig heeft. Joris ruimt `sessies/2099-12-31` zelf op in de Firebase-console.
- [ ] **Step 6: Commit** `feat: firebase REST-client`.

### Task 6: Lijst aanmaken per event

**Files:**
- Create: `config.json`, `lib/maak-lijst.mjs`, `tests/maak-lijst.test.mjs`

`config.json` bevat `databaseURL` en per event een regel `{ eventType, weekdag: 2, uur, minuut, vensterMinuten, groep: "<testgroep-id of null>", link }`: vrijdag `uur 14, minuut 0, vensterMinuten 180` + link `https://tinyurl.com/padel-inschrijven`, Losse Pols `uur 21, minuut 30, vensterMinuten 150` + link `https://tinyurl.com/DeLossePols`.

**Interfaces:**
- Consumes: `inVenster`, `volgendeSessiedag` (Task 3); `normaliseerEventType`, `bouwSessie`, `vasteDeelnemersPaden` (Task 4); een `db` met de vorm van Task 5.
- Produces: `maakLijst(regel: object, opties: { db, nu: Date, dryRun?: boolean, forceer?: boolean }): Promise<{ status: "buiten-venster" | "aangemaakt" | "bestond" | "droogloop", datum?: string }>`
  - `forceer` slaat de venstercontrole over (alleen voor handmatig starten).

- [ ] **Step 1: Write the failing tests** met een geheugen-`db` (zelfde interface als Task 5):
  - `nu = 2026-12-08T13:00:00Z`, vrijdagregel, geen sessie: schrijft `sessies/2026-12-11` (conform `bouwSessie`), zet `instellingen/actiefPerType/vrijdagmorgen_2_blokken` op `"2026-12-11"`, resultaat `{status:"aangemaakt", datum:"2026-12-11"}`.
  - Losse Pols: `nu = 2026-12-08T20:30:00Z` geeft datum `"2026-12-15"`.
  - `nu = 2026-12-08T12:00:00Z` (13:00 NL): `{status:"buiten-venster"}`, geen lees- of schrijfacties.
  - sessie bestaat met hetzelfde type en met inschrijvingen: geen schrijfactie op `sessies/…`; `{status:"bestond"}`; actieve datum wordt wel vooruit gezet als die achterliep (`"2026-12-04"` → `"2026-12-11"`).
  - actieve datum staat al verder (`"2026-12-18"`): blijft ongewijzigd.
  - sessie bestaat met ander event type: gooit een fout die dat type noemt, geen schrijfacties.
  - `schrijfAlsNieuw` geeft `false` (race) en de sessie bestaat daarna met hetzelfde type: `{status:"bestond"}`.
  - terugleescontrole: na schrijven wordt de sessie teruggelezen en vergeleken; reserve van grootte 0 (`reserve_tennis: {}`) mag ontbreken in de terugleesresultaat zonder fout; een afwijkend aantal plekken in `main_*` gooit een fout.
  - `dryRun: true`: geen enkele schrijfactie, `{status:"droogloop", datum}`.
  - vaste deelnemers `null` uit Firebase geeft een lege lijst.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** `maakLijst`; lees het event uit `instellingen/eventTypes/<id>` en de vaste deelnemers uit `vasteDeelnemersPaden`. **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: lijst automatisch aanmaken`.

### Task 7: Workflow lijsten en activeren

**Files:**
- Create: `scripts/lijsten.mjs`, `.github/workflows/lijsten.yml`

**Interfaces:**
- `scripts/lijsten.mjs [--dry-run] [--forceer]` loopt langs alle regels in `config.json`, roept `maakLijst` aan, drukt per regel `eventType`, status en datum af, en eindigt met exitcode 1 bij een fout.

- [ ] **Step 1:** Implementeer het CLI-script (geen eigen tests; de logica zit in Task 6).
- [ ] **Step 2:** Schrijf `lijsten.yml` met `workflow_dispatch` (invoer `dry_run`, standaard `true`) en `concurrency: { group: lijsten, cancel-in-progress: false }`. Voeg **nog geen** `schedule:` toe.
- [ ] **Step 3:** Start handmatig met `dry_run: true` en `--forceer`. Verwacht in het logboek voor beide events de juiste doeldatum (vrijdag 2026-12-11, dinsdag 2026-12-15) en `droogloop`. Toon Joris het logboek.
- [ ] **Step 4:** Na akkoord van Joris: voeg de `schedule:`-regels toe (alleen dinsdag, UTC-tijden die de vensters `14:00–17:00` en `21:30–24:00` Amsterdam in zomer én winter dekken: vrijdag `0,30 12-16 * * 2`, Losse Pols `0,30 19-22 * * 2`) en commit dat los. Controleer in de GitHub-instellingen dat mails bij mislukte workflows aan staan.
- [ ] **Step 5:** Controleer na de eerstvolgende dinsdag in Firebase en in de app dat de lijst klaarstond en actief is; leg de uitkomst vast.
- [ ] **Step 6: Commit** `feat: workflow voor automatische lijsten`.

---

## Fase 2 — WhatsApp in de testgroep (vervalt bij een no-go in Task 2)

### Task 8: Bericht en status

**Files:**
- Create: `lib/bericht.mjs`, `lib/status.mjs`, `tests/bericht.test.mjs`, `tests/status.test.mjs`, `status/aangekondigd.json` (`{}`)

**Interfaces:**
- `bouwBericht(titel: string, tijd: string, link: string): string`
- `leesStatus(pad: string): Record<string, { aangemaakt: boolean, aangekondigd: boolean }>`; `schrijfStatus(pad: string, status: object): void`; `sleutel(eventType: string, datum: string): string` (`"<eventType>/<datum>"`); `teAankondigen(status: object): string[]` (sleutels met `aangemaakt && !aangekondigd`).
- `scripts/lijsten.mjs` (Task 7) schrijft, wanneer `maakLijst` `status: "aangemaakt"` teruggeeft, de status `{aangemaakt:true, aangekondigd:false}` onder `sleutel(eventType, datum)` en commit het bestand; bij `bestond` of `buiten-venster` verandert de status niet.

- [ ] **Step 1: Write the failing tests:**
  - `bouwBericht("Vrijdag 11 december", "9:00 – 12:00 uur", "https://tinyurl.com/padel-inschrijven")` is exact `"🎾 Vrijdag 11 december · 9:00 – 12:00 uur\nDe inschrijving is geopend – schrijf je snel in, vol = vol!\nSign-up is open – register quickly, spots fill up fast!\nhttps://tinyurl.com/padel-inschrijven"`.
  - dinsdag: `bouwBericht("Dinsdag 15 december", "19:30 – 21:30 uur", "https://tinyurl.com/DeLossePols")` begint met `"🎾 Dinsdag 15 december · 19:30 – 21:30 uur\n"`.
  - `teAankondigen` geeft alleen sleutels die aangemaakt en nog niet aangekondigd zijn; een lijst met `aangemaakt:false` (door Joris zelf aangemaakt) komt er nooit in.
  - `leesStatus` van een ontbrekend bestand geeft `{}`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: bericht en aankondigingsstatus`.

### Task 9: Plaatsen en pinnen

**Files:**
- Create: `lib/whatsapp.mjs`, `tests/whatsapp.test.mjs`, `scripts/aankondigen.mjs`

**Interfaces:**
- Consumes: `ontsleutel`/`versleutel` (Task 2), `bouwBericht`, `teAankondigen` (Task 8), de bibliotheek-API zoals vastgelegd in `spike/BEVINDINGEN.md`.
- Produces: `plaatsEnPin(sock: { plaats(groep: string, tekst: string): Promise<string>, pin(groep: string, berichtId: string, seconden: number): Promise<void> }, groep: string, tekst: string): Promise<{ berichtId: string }>` — plaatst en pint daarna **7 dagen** (`604800` seconden). `verbind(sessieMap: string): Promise<sock>` verpakt de bibliotheek in die vorm.

- [ ] **Step 1: Write the failing test** met een nepsocket: `plaatsEnPin` roept eerst `plaats(groep, tekst)` en daarna `pin(groep, berichtId, 604800)` aan, in die volgorde, en geeft het `berichtId` terug; faalt `pin`, dan gooit de functie (het bericht is dan wel geplaatst: de fout noemt het `berichtId`).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** `plaatsEnPin` en `verbind` volgens de spike.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5:** `scripts/aankondigen.mjs`: ontsleutel de sessie, lees de status, plaats voor elke sleutel in `teAankondigen` het bericht in de groep uit `config.json` (titel en tijd uit de sessie in Firebase, link uit de config), markeer `aangekondigd: true`, sla de status en de bijgewerkte versleutelde sessie op en sluit de verbinding. Eindigt met exitcode 1 bij een fout.
- [ ] **Step 6: Commit** `feat: berichten plaatsen en pinnen`.

### Task 10: Aankondigen koppelen aan de workflow (testgroep)

**Files:**
- Modify: `.github/workflows/lijsten.yml`, `config.json`

- [ ] **Step 1:** Voeg aan `lijsten.yml` een tweede job `aankondigen` toe die van de eerste afhangt, dezelfde `concurrency`-groep gebruikt en `status/aangekondigd.json` en `sessie.enc` na afloop terug-commit. Faalt deze job, dan blijft de lijst staan en mailt GitHub.
- [ ] **Step 2:** Zet in `config.json` voor beide events de **testgroep** als `groep`.
- [ ] **Step 3:** Draai handmatig met `dry_run: false` voor één event op een testdatum die Joris aanwijst; controleer dat het bericht in de testgroep staat, gepind is en niet dubbel verschijnt bij een tweede run.
- [ ] **Step 4:** Laat de planning wekelijks lopen. Houd per dinsdag in `BEVINDINGEN.md` bij: gelukt, opnieuw koppelen nodig, fouten.
- [ ] **Step 5: Commit** `feat: berichten via workflow in testgroep`.

**Go/no-go B (Joris beslist, minstens 4 weken):** geen blokkade, geen onverwachte herkoppeling? Dan is een apart besluit en plan nodig voor de echte groepen (buiten dit plan).

### Task 11: Documentatie in de app-repo

**Files:**
- Modify: `C:\projecten\ETV-Volley\padel-inschrijven\CLAUDE.md`

- [ ] **Step 1:** Voeg een korte sectie "Automatisering" toe: verwijzing naar de privé-repo `padel-automatisering`, de regel dat een wijziging in het sessieformaat (`initialiseerSessie`, `normaliseerEventType`, vaste-deelnemers-paden) ook `lib/sessie.mjs` raakt, en de uitkomst van go/no-go A.
- [ ] **Step 2:** Corrigeer in CLAUDE.md `tinyurl.com/LossePols` naar `tinyurl.com/DeLossePols` en noteer dat `tinyurl.com/padel-inschrijven` zonder `?event=` doorstuurt naar `vrijdagmorgen_2_blokken`.
- [ ] **Step 3: Commit en push** `docs: automatisering en links in CLAUDE.md`.

---

## Zelfcontrole tegen het ontwerp

- Lijsten vrijdag 14:00 en Losse Pols 21:30, venster, herhaalbaarheid: Task 3, 6, 7.
- Normaliseren Losse Pols, sporten, verboden acties: Task 4, 6.
- Open schrijfrechten verifiëren: Task 5.
- Berichten, pin 7 dagen, aangekondigd-status, geen dubbel bericht: Task 8, 9, 10.
- Sessie versleuteld, privé-repo, concurrency: Task 2, 10.
- Spike en go/no-go, testgroep, vier testweken: Task 1, 2, 10.
- Opvolgtaak databaseregels (open leesrechten, mogelijk leesbare beheerderswachtwoorden): bewust buiten dit plan.
