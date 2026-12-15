# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

> ⚠️ **Working-directory check — do this first, before anything else.** If this
> session's working directory is under `L:\ETV-Volley\padel-inschrijven` (or its UNC
> form `\\192.168.1.21\Transmission\ETV-Volley\padel-inschrijven` /
> `\\MyCloudEX2Ultra\Transmission\ETV-Volley\padel-inschrijven`), that is the **backup
> destination only** (kept in sync by `scripts/backup.ps1`), not the working copy.
> Immediately tell the user they appear to have started a session in the backup
> location by accident, and ask them to restart in
> `C:\Projecten\ETV-Volley\padel-inschrijven` instead. Do not make edits in the L:
> copy — changes there get silently overwritten by the next scheduled backup run.

## Project overview

Single-file standalone HTML app (`inschrijflijst.html`) for weekly padel/tennis sign-up sessions. No build step, no framework, no server. Hosted on GitHub Pages. Data lives in Firebase Realtime Database.

**Werkmap:** `C:\Projecten\ETV-Volley\padel-inschrijven` (verplaatst hierheen op 2026-08-27 vanaf `L:\ETV-Volley\padel-inschrijven` / `\\MyCloudEX2Ultra\Transmission\ETV-Volley\padel-inschrijven`, wat nu alleen nog de back-up-bestemming is — zie `scripts/backup.ps1`; werk niet meer op L:).  
**Live URL (vrijdag):** https://tinyurl.com/padel-inschrijven  
**Live URL (dinsdag):** https://tinyurl.com/DeLossePols  
**Let op:** `tinyurl.com/padel-inschrijven` (zonder `?event=`) stuurt door naar `vrijdagmorgen_2_blokken` (zie het script bovenin `inschrijflijst.html`); de oude links `tinyurl.com/LossePols` e.d. worden niet meer gebruikt.

## Architecture

Everything is in one self-contained file: HTML, CSS custom properties, vanilla JS. A separate `dinsdag.html` wrapper exists solely for the WhatsApp og:title preview — it redirects immediately to `inschrijflijst.html?event=dinsdag_losse_pols`.

### Event types

Each session is tied to an event type (e.g. `vrijdagochtend`, `dinsdag_losse_pols`). The active event type is determined by the `?event=` URL parameter; without it the default (`DEFAULT_EVENT_TYPE = "vrijdagmorgen_2_blokken"`) is used. The old type `vrijdagochtend` still exists in Firebase (12 old lists, reachable via `?event=vrijdagochtend`) but is no longer the default.

Event type config lives in Firebase at `instellingen/eventTypes/<id>` and is mirrored in the in-memory `EVENT_TYPES` object. Fields per type:

```
id, label {nl, en}, eyebrow {nl, en}, dag, startTijd, eindTijd,
verloopUur, mainSize, reserveSize, sport, shareUrl?
```

`sport` can be `"padel"`, `"tennis"`, `"beide"` (two-column padel/tennis layout, shared `mainSize`/`reserveSize`), or `"split"` (two-column layout where both columns are the same sport at different times/capacities). A `"split"` type has no top-level `mainSize`/`reserveSize` — instead:

```
blokA: { label {nl, en}, mainSize }
blokB: { label {nl, en}, mainSize }
```

Reserve is uncapped for both blocks in `"split"` mode (unlike `"beide"`, where reserve is capped by `reserveSize`).

`"padelblokken"` (dinsdag Losse Pols): padel in twee opeenvolgende blokken links, tennis rechts. Config:

```
blokA / blokB: { label {nl, en}, mainSize, reserveSize, startTijd, eindTijd }   ← padel blok 1 en 2 (4 plekken, 2 reserve)
tennis: { startTijd, eindTijd }                                                    ← tijd voor de overlapregel
mainSize / reserveSize                                                            ← tennis (8 / 0)
```

**Losse Pols is vast padelblokken:** `normaliseerEventType()` (in het helperblok) zet het event `dinsdag_losse_pols` bij het laden uit Firebase en bij opslaan altijd op `sport: "padelblokken"` (met standaardblokken als die ontbreken), ongeacht het veld "sport". De dinsdaglijst ziet er dus altijd uit als links padel in twee tijdblokken en rechts tennis; er is geen instelling voor nodig. Andere events blijven zoals ze zijn.

**Overlapregel:** iemand mag op meerdere lijsten staan zolang de tijden niet overlappen (aansluiten mag). Blok 1 + blok 2 kan dus; padel + tennis niet. Pure helpers staan in het blok `PADELBLOKKEN-HELPERS` (`tijdenOverlappen`, `padelblokkenSpecs`, `overlapConflict`, `lijstGrootteVoor`) en worden getest met `node --test tests/padelblokken.test.mjs`.

**Oud formaat blijft werken:** een sessie met `main_padel` (aangemaakt toen het event nog `beide` was) wordt ook onder een `padelblokken`-event met de `beide`-weergave en -logica afgehandeld (`isBeideSport()` kijkt naar de sessie; `isPadelblokkenSport()` is het tegenovergestelde).

### Firebase data structure

```
instellingen/
  admins/
    "Naam": { ww: "wachtwoord", eventTypes: "*" | ["id", …] }
  actiefPerType/
    vrijdagochtend: "YYYY-MM-DD"
    dinsdag_losse_pols: "YYYY-MM-DD"
  vasteDeelnemersPerType/
    vrijdagochtend: ["Naam", …]
    dinsdag_losse_pols_padel: ["Naam", …]   ← beide-sport
    dinsdag_losse_pols_tennis: ["Naam", …]  ← beide-sport
    dinsdag_losse_pols_pa: ["Naam", …]      ← padelblokken, padel blok 1
    dinsdag_losse_pols_pb: ["Naam", …]      ← padelblokken, padel blok 2 (tennis gebruikt _tennis)
    vrijdagmorgen_2_blokken_a: ["Naam", …]  ← split-sport, blok A
    vrijdagmorgen_2_blokken_b: ["Naam", …]  ← split-sport, blok B
    <pad>_random: ["Naam", …]              ← welke vaste deelnemers van die lijst random geplaatst worden
    <pad>_randomLaatste: ["Naam", …]       ← laatst gekozen random-volgorde (volgende lijst wijkt hiervan af)
  eventTypes/
    <id>/ { …config fields… }

sessies/
  YYYY-MM-DD/
    title, time, eventType, aangemaaktOp
    main/ { 0..N: naam }          ← enkelvoudig sport
    reserve/ { 0..M: naam }
    main_padel/ …                 ← beide-sport
    reserve_padel/ …
    main_tennis/ …
    reserve_tennis/ …
    uitgesteld/ { <mainKey>: { namen, teller, volgendeNa, deadline } }  ← random-vaste deelnemers die nog niet op de lijst staan
    main_pa/ reserve_pa/ main_pb/ reserve_pb/ ← padelblokken (vaste grootte, reserve 2); tennis blijft main_tennis/reserve_tennis
    main_a/ { 0..N: naam }         ← split-sport, blok A (reserve_a onbeperkt)
    reserve_a/ …
    main_b/ …                     ← split-sport, blok B (reserve_b onbeperkt)
    reserve_b/ …
```

Sessies zijn alleen op datum gesleuteld (`sessies/<YYYY-MM-DD>`), niet op event type — twee event types die op dezelfde dag vallen (zelfde `dag` waarde) delen dus dezelfde Firebase-node. `nieuweLijstAanmaken()` waarschuwt en blokkeert als een datum al in gebruik is door een ander event type; `switchToDatum(datum, expectedEventType)` doet dezelfde check bij het automatisch wisselen naar de actieve datum (zie Key flows).

### State variables (JS)

```js
let identity        // naam opgeslagen in localStorage
let isAdmin         // true na succesvol inloggen
let adminNaam       // naam van ingelogde beheerder
let adminEventTypes // "*" = superadmin, string[] = toegestane event type IDs
let activeDatum     // actieve datum per type in Firebase
let currentDate     // datum die de beheerder lokaal bekijkt
let currentSession  // snapshot van de huidige sessie
let eventConfig     // actief event type object
let EVENT_TYPES     // alle event types geladen uit Firebase
let sessieListenerRef  // actieve Firebase .on() listener — altijd .off() voor je wisselt
```

### Key flows

- **Inschrijven**: `joinFirstFree(sport?)` → Firebase transaction → slot claimen
- **Uitschrijven**: `confirmRemove` → Firebase transaction → reserve schuift automatisch door
- **Admin login**: `checkAdminPw()` → vergelijkt met `ADMINS[naam].ww` → zet `isAdmin`, `adminNaam`, `adminEventTypes`
- **Nieuwe lijst**: `nieuweLijstAanmaken()` → schrijft sessie naar Firebase, vaste deelnemers worden automatisch ingevuld
- **Lijst activeren**: `maakLijstActief()` → schrijft naar `instellingen/actiefPerType/<type>`
- **Lijst verwijderen**: `verwijderHuidigeLijst()` → `.off()` listener eerst, dan `.remove()` — anders herschrijft de listener de sessie meteen
- **Beide-sport render**: `renderBeide()` + `createBeideSlot()` — slots worden afwisselend (padel, tennis) als directe grid-children geplaatst zodat CSS Grid automatisch gelijke rijhoogte garandeert
- **Padelblokken render**: `renderPadelblokken()` — twee flex-kolommen (links padel blok 1+2 gestapeld, rechts tennis) met `createBeideSlot(..., lijstKey)`; inschrijven/uitschrijven gebruiken `lijstGrootte(sport)` voor de maten per lijst (`"pa"`, `"pb"`, `"tennis"`)
- **Split-sport render**: `renderSplit()` + `createSplitSlot()` — analoog aan beide-sport, maar beide kolommen zijn dezelfde sport op andere tijden/capaciteiten (`blokA`/`blokB`); reserve is onbeperkt (`reserveArray()` i.p.v. `slotArray()`)
- **Deelnemers tellen**: `telDeelnemersSessie(session, prefix)` — helper die main/reserve telt over alle drie sessievormen (enkelvoudig, beide, split) heen, o.a. gebruikt in de admin-dropdowns voor "andere lijst openen"
- **Datumbotsing tussen event types**: omdat sessies alleen op datum gesleuteld zijn, checkt `nieuweLijstAanmaken()` of de gekozen datum al in gebruik is door een ánder event type en blokkeert dan het overschrijven; `switchToDatum(datum, expectedEventType)` doet dezelfde check wanneer een sessie automatisch geopend wordt via de actieve-datum listener (niet bij bewust "andere lijst" browsen — dat geeft geen `expectedEventType` mee)

### Verbinding en herstel (belangrijk)

De pagina herlaadt zichzelf **nooit** automatisch. Een eerdere versie deed dat na een
verbindingstimeout (`location.reload()`); bij een stilgevallen verbinding werd dat een
eindeloze lus — elke 8 seconden opnieuw ~600 KB aan scripts. Op iOS is zo'n lus
nauwelijks te verlaten omdat Safari en de WhatsApp-browser de pagina bij het heropenen
herstellen, waardoor gebruikers hun geschiedenis moesten wissen om hun toestel terug te
krijgen. **Voeg hier dus nooit een automatische reload toe.**

- `herverbind(knop?)` — wist de `firebase:host:`-cache en doet `goOffline()` + `goOnline()`,
  zonder de pagina te herladen. Dit is de enige herstelroute.
- `db.ref(".info/connected")` stuurt `isVerbonden` / `heeftOoitVerbonden` en toont of
  verbergt `#connBanner`. De lijst blijft zichtbaar en bruikbaar als de verbinding wegvalt.
- Na 10 seconden zonder eerste verbinding vervangt `#loadingOverlay` zijn inhoud door een
  foutmelding met een handmatige knop.
- **Transport**: Firebase gebruikt standaard een WebSocket. Sommige netwerken en
  iCloud Private Relay laten die niet door — hij opent nooit en meldt geen fout.
  Firebase valt dan zelf terug op long-polling over HTTPS, maar doet daar 10 tot 30
  seconden over. Precies dat maakte de oude reload na 8 seconden zo schadelijk: die
  brak de terugval telkens af, waardoor de verbinding nooit tot stand kwam. Lukte de
  eerste verbinding trager dan `TRAAG_MS`, dan onthoudt `onthoudTransport()` dat in
  `padel_longpolling_sinds` en start het volgende bezoek meteen met
  `db.INTERNAL.forceLongPolling()`. Na een week vervalt dat, zodat iemand die Private
  Relay uitzet weer op WebSockets uitkomt.
- Tijdlijn van het laadscherm: 8 s → tekst "duurt langer dan normaal" (de terugval
  loopt nog), 35 s → foutmelding met handmatige knop. Verhoog die 35 s niet zonder
  reden en verlaag hem zeker niet onder ~30 s.
- `store.lokaal` / `store.sessie` — wrapper om localStorage/sessionStorage die nooit gooit.
  In Lockdown Mode en sommige in-app browsers gooien die APIs; een ongevangen fout sloopte
  het hele script. Gebruik altijd deze wrapper, nooit `localStorage` direct.

### In-app browsers

`inAppBrowserNaam()` herkent WhatsApp, Facebook, Instagram, LINE, Snapchat en LinkedIn en
toont een **zachte, wegklikbare** banner (`#inappBanner`) — het blokkeert niets. Detectie
via de user agent is principieel onbetrouwbaar: de iOS-UA van WhatsApp bevat gewoon
`Version/16.3`, en SFSafariViewController is per ontwerp niet van echte Safari te
onderscheiden. Bouw hier dus nooit een blokkade op; de app moet het overal gewoon doen.

### Vaste en random-vaste deelnemers

Per vaste deelnemer (in het beheer, per lijst) kies je **📌 Vast** (standaard) of **🎲 Random**. Op de
inschrijflijst zelf is er geen verschil te zien tussen vaste, random-vaste en zelf ingeschreven deelnemers.

- **Opslag:** de namen blijven in `instellingen/vasteDeelnemersPerType/<pad>` (array, tabelvolgorde). De random-namen staan
  apart in `<pad>_random` (array met namen) en de laatst gekozen random-volgorde in `<pad>_randomLaatste`. Zonder
  `_random` gedraagt een lijst zich als vroeger (alles vast). Verwijderen uit de tabel haalt de naam ook uit `_random`.
- **Vaste plekken:** staan bij het aanmaken meteen op de lijst, in tabelvolgorde.
- **Random-vaste deelnemers:** `splitsVasteDeelnemers()` husselt ze per nieuwe lijst en zorgt dat de volgorde altijd
  afwijkt van de vorige lijst (`_randomLaatste`; bij 2 namen wisselt het dus elke week). Ze komen **niet** direct op de lijst
  maar in `sessies/<datum>/uitgesteld/<mainKey> = { namen, teller, volgendeNa, deadline }`.
- **Invoegen:** na elke 2 of 3 (`volgendeNa`, telkens willekeurig opnieuw gekozen) handmatige inschrijvingen komt er één
  uitgestelde naam op de eerstvolgende vrije hoofdplek, zodat ze niet achter elkaar staan. Doe dit alleen via
  `plaatsMetUitgesteld()` (in de transactie van `doJoinTransaction` en in beide admin-toevoegpaden).
- **Gereserveerde plekken:** zolang er namen uitgesteld zijn blijven hun plekken vrij: `vrijVoorHandmatig()` trekt ze af
  (gebruikt door `joinFirstFree`), en `verwijderUitLijst()` schuift geen reserve door naar zo'n plek. Is er voor
  handmatige inschrijvers geen ruimte meer, dan worden de overgebleven namen meteen geplaatst.
- **Deadline:** uiterlijk 2 uur na het aanmaken van de lijst (`aangemaaktOp`, niet het activeren of delen) worden de
  overgeblevenen alsnog geplaatst door `controleerUitgesteld()` (bij elke `render()` en elke minuut). Er is geen server:
  het gebeurt zodra een bezoeker de pagina open heeft. De transactie is idempotent.
- **Reserve:** is de hoofdlijst vol, dan komt een uitgestelde naam als gewone reserve achteraan de reservelijst
  (`plaatsUitgesteld`); is er ook geen reserveplek, dan blijft hij uitgesteld. Zo is het bewust gekozen.
- **Lijsten met twee blokken (split):** inschrijven (`doJoinSplitTransaction`), uitschrijven (`doRemoveSplitTransaction`) en beheerder-toevoegen lopen via `plaatsInSplitBlok()` en `verwijderUitSplitBlok()` (in het helperblok, met `splitBlokMaat()` voor de blokgroottes en onbeperkte reserve), dus via dezelfde `plaatsMetUitgesteld`/`verwijderUitLijst` als de andere lijsten. Vóór 2026-12-08 had split een eigen routine die `uitgesteld` negeerde: bij de eerste echte vrijdaglijst zijn daardoor geen random-vaste ingevoegd en waren hun plekken niet vrijgehouden. Voeg bij een nieuwe lijstsoort of inschrijfroute altijd een test toe die `uitgesteld` respecteert.
- **Waar het wel/niet voor geldt:** vrijdag blok A heeft random-namen; dinsdag Losse Pols is bewust alleen vast.
- **Tests:** `node --test tests/padelblokken.test.mjs` dekt de pure helpers (`splitsVasteDeelnemers`, `maakUitgesteld`,
  `vrijVoorHandmatig`, `plaatsUitgesteld`, `plaatsMetUitgesteld`).

### Automatisering

De lijsten worden automatisch aangemaakt en aangekondigd door de **privé-repo `joris-vandenBroek/padel-automatisering`** (lokaal `C:\Projecten\ETV-Volley\padel-automatisering`), via GitHub Actions. Ontwerp en plan staan hier: `docs/superpowers/specs/2026-12-07-automatische-lijsten-en-whatsapp-design.md` en `docs/superpowers/plans/2026-12-07-automatische-lijsten-en-whatsapp.md`.

**Wat er elke week gebeurt** (workflow `lijsten.yml`, gestart door **cron-job.org** op dinsdag: vrijdag 14:00/14:15/14:30, Losse Pols 21:30/21:45, Amsterdamse tijd; de GitHub-schedule staat er alleen als reserve naast omdat die op 2026-12-08 niet is gestart; het script controleert zelf het Amsterdamse venster en is herhaalbaar, dus dubbele starts zijn onschadelijk; details en het opzetten van de jobs staan in `CLAUDE.md` van de automatiseringsrepo):
- **Vrijdag (`vrijdagmorgen_2_blokken`)**: dinsdag vanaf 14:00 wordt de lijst voor de vrijdag van dezelfde week aangemaakt en actief gemaakt, daarna een bericht in de groep "Vrijdagochtend padel hussel". Live vanaf 2026-12-08.
- **Losse Pols (`dinsdag_losse_pols`)**: dinsdag vanaf 21:30 wordt de lijst voor de dinsdag een week later aangemaakt, daarna een bericht in "ETV De losse pols". Live vanaf 2026-12-08.
- Het bericht (NL + EN, met de link) wordt geplaatst door een apart WhatsApp-account ("Padel bot", eSIM, via de bibliotheek Baileys) en 7 dagen gepind. De bot moet beheerder zijn van de groep, anders staat het bericht er wel maar is het niet gepind.
- Links: vrijdag `https://tinyurl.com/padel-inschrijven`, Losse Pols `https://tinyurl.com/DeLossePols`.
- **Maak de lijst dus niet zelf aan** voordat de bot dat doet: bestaat de datum al, dan meldt de bot "bestond" en plaatst hij geen bericht. Een bestaande sessie wordt nooit overschreven of verwijderd en de actieve datum wordt nooit teruggezet.

**Random-vaste deelnemers** (staan in de app, de bot zet ze alleen klaar): vaste namen staan direct op de lijst. Namen met een "random" plek (`<pad>_random`) staan niet op de lijst maar in `session.uitgesteld[mainKey]` en komen er na 2 of 3 handmatige inschrijvingen op, uiterlijk 2 uur na het aanmaken (`plaatsMetUitgesteld`, vangnet `controleerUitgesteld`). Hun plek blijft ondertussen gereserveerd en schuift niet door naar de eerste reserve. Is de hoofdlijst vol, dan komt een uitgestelde naam als gewone reserve achteraan de reservelijst; is er geen reserveplek, dan blijft hij uitgesteld. De random-volgorde wijkt altijd af van de vorige lijst (`<pad>_randomLaatste`).

**Hoe het is ingericht** (in de automatiseringsrepo): `config.json` (regels, link, groepsnaam), `lib/` (tijd, sessie, firebase, maak-lijst, bericht, status, whatsapp, sessie-crypto), `scripts/` (`lijsten`, `aankondigen`, `groepen`, `stuur`, `testbericht`), `status/aangekondigd.json` (welke lijst al is aangekondigd) en `status/sessie.enc` (de WhatsApp-sessie, versleuteld met AES-256-GCM; sleutel in het GitHub-secret `WA_SESSIE_SLEUTEL`). Groeps-ID's staan in GitHub-variabelen `TESTGROEP_ID`, `LOSSEPOLS_ID` en `VRIJDAG_ID`, niet in git. Handmatige workflows: `lijsten` (standaard droogloop; `--forceer` werkt alleen samen met een enkel event type), `groepen` (toont de groepen van het bot-account), `stuur` (tekst naar een groep), `testbericht` (naar de testgroep). Tests: `node --test`.

**Regels voor wijzigingen**
- **Sessieformaat:** wijzig je in deze app `initialiseerSessie`, `normaliseerEventType`, `splitsVasteDeelnemers`, `maakUitgesteld` (het veld `uitgesteld`, `_random`, `_randomLaatste`), het sessieformaat of de vaste-deelnemers-paden (`instellingen/vasteDeelnemersPerType/…`), pas dan ook `lib/sessie.mjs` in de automatiseringsrepo aan, anders maakt de bot lijsten in het oude formaat. Dat is al eens misgegaan: de bot liep achter op de uitgestelde random-vaste logica.
- **Draai nooit twee dingen tegelijk met de WhatsApp-sessie** (lokaal koppelen of scripts met de sessie draaien terwijl Actions loopt): de sessie loopt dan uit de pas en moet opnieuw gekoppeld worden. Gebruik de workflows `groepen` en `stuur`, niet lokale verbindingen.
- **Open aandachtspunt:** de Firebase-databaseregels zijn open (lezen en schrijven) en admin-wachtwoorden zijn mogelijk leesbaar. Apart oppakken.
- **Risico:** WhatsApp kan een bot-account blokkeren; dan moet opnieuw worden gekoppeld (QR) en blijft het aanmaken van lijsten wel werken.

### Role-based access control

Admins hebben een `eventTypes` veld: `"*"` = superadmin (Joris van den Broek), array van IDs = beperkte toegang. Helper `heeftToegang(id)` controleert dit. Secties "Beheerders" en "Evenement types" zijn alleen zichtbaar voor superadmin (`.superadmin-only` class). Dropdowns voor nieuwe lijst, andere lijst openen en vaste deelnemers worden gefilterd op `heeftToegang()`.

### Migratie oud admins-formaat

Bij het laden wordt het oude flat-string formaat `{ "Naam": "ww" }` automatisch gemigreerd naar `{ "Naam": { ww: "...", eventTypes: … } }`. Joris van den Broek krijgt `"*"`, anderen krijgen alle huidige event types.

### WhatsApp share

`shareLink()` gebruikt `eventConfig.shareUrl` als die is ingesteld, anders de basis-URL met `?event=` parameter. De `dinsdag.html` wrapper zorgt dat WhatsApp de juiste og:title preview toont voor de dinsdag tinyurl.

### Tijdvelden

Start- en eindtijd worden opgeslagen als `"9:00"` / `"10:30"` (geen leading zero). Het formulier gebruikt `type="time"` inputs; `toTimeInput()` / `fromTimeInput()` converteren tussen beide formaten.
