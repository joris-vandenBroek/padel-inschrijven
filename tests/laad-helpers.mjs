import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const START = "// ═══ PADELBLOKKEN-HELPERS ═══";
const EIND = "// ═══ EINDE PADELBLOKKEN-HELPERS ═══";

// Leest het helperblok uit inschrijflijst.html en geeft de functies terug.
export function laadHelpers() {
  const pad = join(dirname(fileURLToPath(import.meta.url)), "..", "inschrijflijst.html");
  const html = readFileSync(pad, "utf8");
  const a = html.indexOf(START), b = html.indexOf(EIND);
  if (a === -1 || b === -1) throw new Error("PADELBLOKKEN-HELPERS markers ontbreken in inschrijflijst.html");
  const code = html.slice(a + START.length, b);
  return new Function(`${code}; return { tijdNaarMinuten, tijdenOverlappen, padelblokkenSpecs, overlapConflict, lijstGrootteVoor, shiftUp, verwijderUitLijst, plaatsInLijst, sessieModus, normaliseerEventType, volgordeVasteDeelnemers, splitsVasteDeelnemers, maakUitgesteld, vrijVoorHandmatig, plaatsUitgesteld, plaatsMetUitgesteld, splitBlokMaat, plaatsInSplitBlok, verwijderUitSplitBlok };`)();
}
