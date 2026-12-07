# Automatische lijsten en WhatsApp-melding (ontwerp)

Datum: 2026-12-07 — status: **goedgekeurd door Joris (2026-12-07)**

Wijziging na goedkeuring: het vrijdagbericht gebruikt de korte link `https://tinyurl.com/padel-inschrijven`
(die stuurt sinds commit c499483 door naar de vrijdaglijst met twee blokken), niet de lange GitHub-link
uit het voorbeeld hieronder. Dinsdag blijft `https://tinyurl.com/DeLossePols`.

## Aanleiding en doel
Elke dinsdagmiddag zet Joris handmatig de vrijdaglijst klaar en plaatst hij de WhatsApp-link.
Hij wil dat dit volledig vanzelf gaat, zonder dat hij eraan hoeft te denken, en zonder
terugkerende kosten. Ook de dinsdagavondlijst (Losse Pols) moet automatisch worden aangemaakt.

## Doelen
- De vrijdaglijst (`vrijdagmorgen_2_blokken`) wordt elke dinsdag in de middag aangemaakt voor
  de vrijdag van dezelfde week en wordt actief.
- De Losse Pols-lijst (`dinsdag_losse_pols`) wordt elke dinsdag om 21:30 aangemaakt voor de
  dinsdag een week later en wordt actief.
- Bij elke nieuwe lijst plaatst een bot in de juiste WhatsApp-groep een bericht met de link en
  pint dat bericht.
- Kosten: €0 per maand.

## Niet-doelen
- Geen wijziging van de app zelf (`inschrijflijst.html`), geen nieuwe beheerfuncties.
- Geen automatisering van `vrijdagochtend` (actief sinds september, niet meer in gebruik) of van
  andere event types. Een event type met een sport die het script niet kent, geeft een foutmelding.
- Geen beheer van WhatsApp-groepen (leden toevoegen, groepen aanmaken).

## Anti-doelen (dan is het mislukt, ook als het technisch werkt)
- Een bestaande lijst met inschrijvingen wordt overschreven of verwijderd.
- Het WhatsApp-account van Jorisʼ hoofdnummer wordt geblokkeerd.
- Een mislukte WhatsApp-melding zorgt dat de lijst niet aangemaakt wordt (de lijst moet los staan van de melding).
- De app of de pagina herlaadt zichzelf of krijgt een afhankelijkheid van de automatisering.
- De loginsessie van de bot belandt in een openbare repo.

## Bevindingen (geverifieerd in code en data op 2026-12-07)
- Sessies zijn alleen op datum gesleuteld: `sessies/<YYYY-MM-DD>`. `nieuweLijstAanmaken()`
  controleert of de datum al bestaat, `initialiseerSessie()` bouwt de sessie en vult de vaste
  deelnemers, `maakLijstActief()` schrijft `instellingen/actiefPerType/<type>`.
- Event types in Firebase: `vrijdagmorgen_2_blokken` (sport `split`, dag 5, verloopUur 9, actief
  op 2026-12-04), `vrijdagochtend` (sport `padel`, actief op 2026-09-04, dus verlaten) en
  `dinsdag_losse_pols` (dag 2, verloopUur 19, actief op 2026-12-08).
- `dinsdag_losse_pols` staat in Firebase nog met `sport: "beide"`. De app maakt er bij het laden
  `padelblokken` van via `normaliseerEventType()` (standaardblokken 19:30–20:30 en 20:30–21:30,
  4 plekken en 2 reserve per padelblok, tennis 8 plekken en 0 reserve). De automatisering moet
  dat exact nabootsen, anders ontstaat een lijst in het verkeerde formaat.
- De database is zonder inloggen leesbaar (root met `shallow=true` gaf `instellingen` en `sessies`).
  Dat de app zonder inloggen schrijft, is uit de code afgeleid, niet getest.
- `shareUrl` voor dinsdag in Firebase is `https://tinyurl.com/DeLossePols`; CLAUDE.md noemt
  `tinyurl.com/LossePols`. Voor vrijdag heeft `vrijdagmorgen_2_blokken` geen `shareUrl`.
- Een lijst verloopt voor niet-beheerders op `verloopUur` van de sessiedag. De dinsdaglijst is om
  21:30 dus al verlopen, en de vrijdaglijst al sinds vrijdag 09:00.

## Beslissingen van Joris
- Vrijdaglijst op dinsdagmiddag automatisch; Losse Pols op dinsdag 21:30 voor de week erop.
- Een WhatsApp-bericht met pin, via een bot, zonder terugkerende kosten.
- De bot gebruikt een apart nummer (eSIM, gewone WhatsApp in een vergrendelde map op de
  telefoon), niet Jorisʼ hoofdnummer. De groepen hebben ruim meer dan 8 leden.
- Aanpak: de bot draait als GitHub Actions-taak (experiment), te beginnen in een testgroep.

## Mijn keuzes (corrigeer als ze niet kloppen)
- Vrijdaglijst wordt aangemaakt op dinsdag om **14:00** Nederlandse tijd.
- Eén nieuwe, **privé** GitHub-repo `padel-automatisering` bevat scripts, workflows en de
  versleutelde sessie. De app-repo blijft ongewijzigd, op een verwijzing in CLAUDE.md na. Reden:
  de app-repo is publiek, de sessie moet privé blijven en geplande taken in publieke repos worden
  na 60 dagen zonder activiteit uitgezet.
- De sessielogica (formaten, maten, titel, tijd) wordt in het script nagebouwd; de HTML is één
  bestand zonder build en kan niet gedeeld worden. Tests met voorbeeldsessies uit de app borgen
  dat ze gelijk blijven. CLAUDE.md krijgt de regel dat een wijziging van het sessieformaat ook
  de automatisering raakt.
- Pindag: 7 dagen (de lijst wisselt wekelijks).
- Bericht wordt alleen geplaatst als de lijst in deze run nieuw is aangemaakt of nog niet
  aangekondigd is; een run die opnieuw draait plaatst niet dubbel.

## Approaches
**Lijsten aanmaken**
- **A (gekozen):** geplande GitHub Actions-taak schrijft naar Firebase. Gratis, geen app-wijziging.
- B: de app maakt zelf de volgende lijst aan zodra iemand de pagina opent. Afgewezen: werkt niet op
  een vast tijdstip, en twee bezoekers tegelijk geven een race.

**WhatsApp-bericht**
- Officiële Groups API: afgewezen, maximaal 8 deelnemers en niet voor nummers met de Business-app.
- Gehuurde server (VPS, ca. €4–7 per maand): afgewezen, te duur.
- Grok Bot (bot met eigen cloudcomputer): afgewezen, duurder dan een VPS.
- NAS thuis: afgewezen, 32-bit ARM, 1 GB geheugen, geen Node of Docker.
- **Gekozen:** niet-officiële bibliotheek (Baileys of vergelijkbaar, in de spike te kiezen) als
  gekoppeld apparaat van het eSIM-nummer, per run gestart vanuit GitHub Actions.
- Terugval als dit niet werkt: de vaste link in de groepsbeschrijving en alleen de lijst automatiseren.

## Ontwerp

### Schema en datums
Per event een vaste regel in `config.json`: event type, weekdag en tijd van aanmaken, aantal dagen
vooruit (`volgendeSessiedag`: eerstvolgende sessiedag na vandaag). Dinsdag +3 dagen geeft vrijdag,
dinsdag +7 dagen geeft de dinsdag erna. Tijden en datums gaan op Europe/Amsterdam; GitHub-cron
rekent in UTC, dus het script draait op beide UTC-tijden die bij zomer- en wintertijd horen en
doet alleen iets binnen het venster van het lokale tijdstip. GitHub start geplande taken soms
met minuten vertraging; 21:30 is dus „vanaf 21:30”.

### Aanmaken
1. Lees het event type uit Firebase, pas `normaliseerEventType` toe, bouw titel, tijd en
   sessie zoals `initialiseerSessie()` (vaste deelnemers uit `vasteDeelnemersPerType/<id>[_a|_b|_pa|_pb|_tennis]`).
2. Schrijf alleen als de datum nog niet bestaat. Bestaat ze met hetzelfde event type: doe niets,
   zet alleen de actieve datum vooruit als die nog achterloopt. Bestaat ze met een ander event type:
   fout, geen schrijfactie (zoals de app).
3. Lees de sessie terug en controleer vorm en aantallen; zet daarna `actiefPerType/<id>`.
4. Nooit verwijderen, nooit overschrijven, nooit de actieve datum terugzetten.
5. Optie `dry_run` (standaard aan bij handmatig starten): toont wat er geschreven zou worden.

### WhatsApp
- Sessie (loginbestanden) versleuteld in de privé-repo; sleutel als GitHub-geheim; een run haalt
  de sessie op, verbindt, plaatst en pint, slaat de bijgewerkte sessie versleuteld op en stopt.
  Eén run tegelijk (concurrency-groep).
- Per event: groep (id), berichttekst, link (`shareUrl`). Bericht komt pas na een geslaagde lijst.
- Eenmalige koppeling doet Joris zelf met een QR-code op een computer met Node.
- Bij een fout (verlopen sessie, geen verbinding, pinnen mislukt): taak faalt, GitHub mailt.
  Joris plaatst dan handmatig, de lijst staat er al.

### Fasering
0. **Spike (wegwerp, in testgroep):** werkt de bibliotheek vandaag, lukt plaatsen en pinnen als
   beheerder, blijft de koppeling stabiel vanuit de vergrendelde map, overleeft de sessie een run
   vanuit GitHub Actions? Besluit na enkele weken wekelijks draaien in de testgroep.
1. **Lijsten automatiseren** (onafhankelijk van WhatsApp, kan ook eerst).
2. **WhatsApp in testgroep** wekelijks, naast fase 1.
3. **Echte groepen**, pas na goede testweken en goedkeuring van de berichttekst.

### Testen
- Unit-tests (`node --test`) voor datum- en tijdberekening (zomer/winter, jaarwisseling) en voor
  sessievorm per sport, met voorbeeldsessies uit de app.
- Droogloop tegen Firebase, alleen lezen, voor beide events; daarna één echte run op een
  testdatum die daarna handmatig wordt verwijderd (nooit de actieve lijst).

## Risico's
- Niet-officiële WhatsApp-automatisering kan tegen de voorwaarden zijn en leiden tot blokkade van
  het botnummer. Elke run komt van een nieuw datacenter-IP, wat opvalt. Het hoofdnummer loopt geen risico.
- De sessie kan na een mislukte run uit de pas lopen; dan moet Joris opnieuw koppelen.
- De telefoon met de eSIM moet regelmatig online komen (ca. elke 14 dagen, nog te controleren).
- De bibliotheek kan breken als WhatsApp iets wijzigt.
- Open databaseregels: iedereen met de database-URL kan in principe lezen (en waarschijnlijk
  schrijven). Dat staat los van dit werk, maar maakt de automatisering eenvoudig én betekent dat de
  beheerderswachtwoorden in `instellingen/admins` mogelijk leesbaar zijn. Aanbeveling: aparte
  opvolgtaak om de regels aan te scherpen (de waarden zijn niet uitgelezen).

## Aanvullende keuzes na de controle (mijn keuzes, corrigeer als ze niet kloppen)
- **Schrijfrechten:** het plan gaat uit van open schrijfrechten, maar de eerste stap van fase 1
  controleert dat met een schrijftest op een testdatum ver in de toekomst (handmatig opruimen,
  het script verwijdert nooit). Worden de databaseregels later aangescherpt, dan heeft het script
  een eigen toegangssleutel nodig; die opvolgtaak hoort bij het aanscherpen van de regels.
- **Aangekondigd-status:** staat als bestand in de privé-repo (per event en datum), niet in
  Firebase, zodat de app-data niet verandert. Een lijst die al bestond (bijvoorbeeld handmatig
  aangemaakt) wordt **niet** aangekondigd; alleen een lijst die deze automatisering zelf aanmaakt.
- **Race en deelfouten:** best effort. Conditioneel schrijven (ETag) waar het eenvoudig kan.
  Is de sessie geschreven maar de activering mislukt, dan faalt de run en probeert de volgende
  run het opnieuw (alles is herhaalbaar). Er is geen terugdraaien, want het script verwijdert nooit.
- **Herhaalvenster:** het script draait niet één keer maar elke 30 minuten in een venster van
  3 uur na het doeltijdstip (vrijdag vanaf 14:00, dinsdag vanaf 21:30). Het is herhaalbaar, dus
  een gemiste of vertraagde GitHub-run en een eerdere fout lossen zichzelf op. Een run zonder werk
  duurt seconden; het gebruik blijft ruim binnen de gratis minuten van een privé-repo.
- **Testgegevens:** voorbeeldsessies komen uit echte sessies (vrijdag 2026-12-04 en dinsdag
  2026-12-08, alleen gelezen) en worden alleen op structuur vergeleken. Namen van deelnemers worden
  vervangen voordat een voorbeeld in de repo komt.
- **Reikwijdte van het plan:** fase 0 tot en met 2, met een go/no-go na de testweken. Fase 3
  (echte groepen) is een apart besluit.
- **Volgorde:** de spike (fase 0) eerst, omdat Joris zei dat de rest weinig zin heeft als de bot
  niet werkt. Fase 1 staat los van de uitkomst en wordt in elk geval gebouwd.

## Antwoorden van Joris (2026-12-07, naar aanleiding van schermafbeeldingen van de huidige berichten)
- **Twee aparte groepen:** vrijdag en dinsdag. Config bevat dus per event een eigen groep.
- **Tijden van aanmaken bevestigd:** vrijdaglijst dinsdag 14:00, Losse Pols dinsdag 21:30.
- **Links:** vrijdag
  `https://joris-vandenbroek.github.io/padel-inschrijven/inschrijflijst.html?event=vrijdagmorgen_2_blokken`
  (daarmee is bevestigd dat `vrijdagmorgen_2_blokken` de lijst is); dinsdag `https://tinyurl.com/DeLossePols`
  (dus de Firebase-waarde klopt; CLAUDE.md noemt nog `LossePols` en moet bij de bouw worden gecorrigeerd).
- **Huidige berichten:** vrijdag is alleen de link, waarna WhatsApp een voorbeeldkaart toont met
  titel „Vrijdagochtend padel – Schrijf je in!” (komt uit de pagina). Dinsdag is een eigen tekst en wordt gepind:
  `🎾 Dinsdag 8 december · 20:00 – 21:00 uur` / `De inschrijving is geopend – schrijf je snel in, vol = vol!` /
  `Sign-up is open – register quickly, spots fill up fast!` / link.

## Berichtvoorstel (mijn voorstel, op basis van de schermafbeeldingen)
Elk bericht krijgt datum en tijd uit de sessie en de bestaande tekst; dinsdag identiek aan nu,
vrijdag in hetzelfde formaat (datum en tijd, nl/en-regel, link). Beide worden gepind.
Vrijdag krijgt dus ook de Engelse vertaling (op verzoek van Joris):

```
🎾 Vrijdag 11 december · 9:00 – 12:00 uur
De inschrijving is geopend – schrijf je snel in, vol = vol!
Sign-up is open – register quickly, spots fill up fast!
https://joris-vandenbroek.github.io/padel-inschrijven/inschrijflijst.html?event=vrijdagmorgen_2_blokken
```

De tijd (hier 9:00 – 12:00) komt uit de sessie en hangt af van open punt 2.
Een voorbeeldkaart verschijnt niet vanzelf bij een bericht van de bot; de spike onderzoekt of die
meegegeven kan worden. Zo niet, dan blijft de tekst zonder kaart.

## Besloten tijden (Joris, 2026-12-07)
- Dinsdagbericht: **19:30 – 21:30 uur** (de configuratie klopt, het oude bericht van 20:00 – 21:00 was verouderd).
- Vrijdag: blokken **9:00–10:30 en 10:30–12:00** (de configuratie klopt). Het vrijdagbericht noemt
  dus 9:00 – 12:00 uur. De `og:description` in `inschrijflijst.html` (regel 10) noemt nog
  „9:00-11:30 of 11:30-12:00” en is dus fout; die tekst bepaalt de voorbeeldkaart in WhatsApp.
  Aanpassen is een kleine app-wijziging buiten dit ontwerp, alleen op verzoek van Joris.

## Open punten (vervallen, hieronder ter historie)
1. **Tijden in het dinsdagbericht:** het huidige bericht noemt 20:00 – 21:00 uur, de configuratie
   en het ontwerp van 2026-12-06 hebben 19:30 – 21:30 (blokken 19:30–20:30 en 20:30–21:30, tennis
   20:00–21:30). Welke tijd komt in het bericht? Voorstel: de sessietijd uit de configuratie.
2. **Tijden van vrijdag:** de voorbeeldkaart zegt „9:00-11:30 of 11:30-12:00”, de configuratie heeft
   blokken 9:00–10:30 en 10:30–12:00. Welke is goed? Als de configuratie fout is, moet die eerst
   worden aangepast; de kaarttekst komt uit de pagina en staat los van het script.
3. **Goedkeuring van het ontwerp.** (De volgorde — eerst de WhatsApp-test, dan de lijsten — is door Joris bevestigd.)

## Aan de bouwer overgelaten
Keuze en versie van de WhatsApp-bibliotheek, formaat van de versleuteling, precieze cron-regels,
conditioneel schrijven bij Firebase (ETag), mapindeling van de privé-repo, tekst van de logmeldingen.
