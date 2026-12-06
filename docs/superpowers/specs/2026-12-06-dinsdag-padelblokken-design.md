# Dinsdag: padel in twee blokken naast tennis (korte design)

Datum: 2026-12-06 — status: goedgekeurd door gebruiker (2026-12-06)

## Aanleiding
Dinsdag (`dinsdag_losse_pols`, type `beide`) heeft links één padellijst en rechts één tennislijst.
In werkelijkheid zijn er twee padelbanen na elkaar: 19:30–20:30 en 20:30–21:30. Deelnemers
moeten zich per padelblok kunnen inschrijven. Tennis rechts blijft ongewijzigd.

## Doel / niet-doel
- Doel: links "Padel blok 1" en "Padel blok 2", rechts Tennis.
- Niet: bestaande lijsten van type `beide` (zoals 8 december) of `split` (vrijdag) aanpassen.
- Niet: tennis wijzigen.

## Beslissingen (door gebruiker genomen)
- Elk padelblok: **4 plekken, 2 reserveplekken**.
- Iemand mag zich op meerdere lijsten inschrijven **zolang de tijden niet overlappen**. Padel blok 1 (19:30–20:30) en blok 2 (20:30–21:30) overlappen niet, dus beide mag. Tennis (20:00–21:30) overlapt met beide padelblokken, dus tennis én padel kan niet.
- Aanpak A: een **nieuw sporttype** `padelblokken` (zie Approaches).
- Er komt **geen nieuw event**: het bestaande event Losse Pols (`dinsdag_losse_pols`) wordt aangepast en krijgt dit sporttype.

## Mijn keuzes (corrigeer als ze niet kloppen)
- De overlapregel wordt algemeen gebouwd: elke lijst heeft een start- en eindtijd; inschrijven mag niet als de tijd overlapt met een lijst waar je al op staat (grenzen mogen aansluiten, 20:30 = einde blok 1 = start blok 2).
- Tennis krijgt een eigen tijd in de config, standaard 20:00–21:30 (uit de boeking van Chris). Blokken zonder opgegeven tijd gelden als overlappend.
- Tennis houdt de huidige aantallen (8 plekken, 0 reserve, uit `mainSize`/`reserveSize`).
- Nieuw sporttype heet `padelblokken`; label in de beheer-dropdown: "Padel in 2 blokken & Tennis".
- Tijdlabels van de blokken worden uit de config gelezen en in de kolomkop getoond.

## Approaches
- **A (gekozen)**: nieuw type `padelblokken` met eigen velden, bestaande types blijven onaangeroerd.
- B: `beide` uitbreiden — afgewezen: elke bestaande dinsdaglijst loopt dan door aangepaste logica.
- C: `split` hergebruiken en tennis toevoegen — afgewezen: `split` gaat uit van twee blokken van dezelfde sport.

## Ontwerp
Config (`instellingen/eventTypes/<id>`), sport = `"padelblokken"`:
`blokA {label, startTijd, eindTijd, mainSize:4, reserveSize:2}`, `blokB {…}`, plus top-level
`mainSize`/`reserveSize` voor tennis.

Sessiedata (`sessies/<datum>`): `main_pa`, `reserve_pa`, `main_pb`, `reserve_pb`, `main_tennis`, `reserve_tennis`.

Vaste deelnemers: `vasteDeelnemersPerType/<id>_pa`, `_pb`, `_tennis`.

Aan te passen in `inschrijflijst.html` (zoals `beide`/`split` nu): sporttype-keuze en velden in het
event-type-formulier, `initialiseerSessie`, `render` (+ nieuwe `renderPadelBlokken`), joinFirstFree /
doJoinTransaction, "al op lijst"-controle, leave/adminRemove, reset, kopiëren, export/PDF, deellink en
de vaste-deelnemers-beheerscherm.

## Overgang
Het event `dinsdag_losse_pols` wordt omgezet via de beheer-UI (sport = "Padel in 2 blokken & Tennis")
en de vaste deelnemers worden per blok ingevuld. Rendering volgt het **formaat van de sessie**: een
lijst met oud formaat (`main_padel` aanwezig, zoals 8 december) wordt gewoon met de bestaande
`beide`-weergave en -logica getoond, ook nadat het event is omgezet. Alleen nieuwe lijsten krijgen
de padelblokken (`main_pa`/`main_pb`). Er hoeft dus niets te worden verwijderd of opnieuw aangemaakt.

## Open / aan de bouwer
Nummering, kleuren en responsief gedrag volgen de bestaande `beide`-kolommen.
