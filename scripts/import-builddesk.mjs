// Zet de BuildDesk CSV-export om naar één opgeschoond data.json.
// Gebruik: node scripts/import-builddesk.mjs <map-met-csv> <uitvoer.json>
// Geen externe dependencies. Gevoelige velden worden bewust NIET overgenomen.
import fs from "node:fs";
import path from "node:path";

const [, , inDir, outFile] = process.argv;
if (!inDir || !outFile) {
  console.error("Gebruik: node import-builddesk.mjs <map-met-csv> <uitvoer.json>");
  process.exit(1);
}

// --- CSV inlezen (";" als scheidingsteken, velden mogen tussen "..." staan) ---
function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ";") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field !== "" || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const [header, ...data] = rows.filter((r) => r.some((v) => v !== ""));
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

// Bestandsnamen bevatten een datum en soms " (1)"; zoek op prefix.
function load(prefix) {
  const files = fs.readdirSync(inDir).filter((f) => f.startsWith(prefix + "_") && f.endsWith(".csv"));
  const exact = files.filter((f) => /^\d{8}( \(\d+\))?\.csv$/.test(f.slice(prefix.length + 1)));
  if (exact.length !== 1) throw new Error(`Verwacht 1 bestand voor ${prefix}, gevonden: ${exact.join(", ") || "geen"}`);
  return parseCsv(fs.readFileSync(path.join(inDir, exact[0]), "utf8"));
}

// dd/mm/jjjj -> jjjj-mm-dd (of null)
function isoDate(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
const orNull = (s) => (s === "" || s == null ? null : s);

// --- Normalisatie ---
const INTERVAL = { "1J": 12, jaarlijks: 12, "12M": 12, "12": 12, "1 x per jaar": 12, "2J": 24, "6M": 6 };
function intervalMonths(raw) {
  const v = (raw || "").trim();
  return Object.prototype.hasOwnProperty.call(INTERVAL, v) ? INTERVAL[v] : null;
}
const DONE = new Set(["Completed", "Implemented", "Verified", "Invoiced"]);

const ms = load("BD_EXP_MS_HDR");
const comp = load("BD_EXP_MS_COMP");
const rel = load("BD_EXP_REL");
const res = load("BD_EXP_RES");
const woHdr = load("BD_EXP_WO_HDR");
const woObj = load("BD_EXP_WO_OBJ");
const hrsPl = load("BD_EXP_WO_HRS_PL");
const hrsEx = load("BD_EXP_WO_HRS_EX");

// Klantnotities sorteren: codes/wachtwoorden NOOIT overnemen, enkel een vlag.
// Praktische toegangsinfo en datakwaliteitssignalen blijven; de rest (bv. betaalgedrag) valt weg.
const SECRET = /alarmcode|wachtwoord|code klavier|pin|\d{4}#/i;
const PRACTICAL = /hond|sleutel|voormiddag|namiddag|contactpersoon|bellen voor/i;
const DATA_QUALITY = /dubbel\?|verhuisd/i;
const noteStats = { secretFlagged: 0, practical: 0, dataQuality: 0, dropped: 0 };
function sortNote(n) {
  if (!n) return { accessNote: null, restrictedInfoInBuildDesk: false, dataQualityNote: null };
  if (SECRET.test(n)) { noteStats.secretFlagged++; return { accessNote: null, restrictedInfoInBuildDesk: true, dataQualityNote: null }; }
  if (PRACTICAL.test(n)) { noteStats.practical++; return { accessNote: n, restrictedInfoInBuildDesk: false, dataQualityNote: null }; }
  if (DATA_QUALITY.test(n)) { noteStats.dataQuality++; return { accessNote: null, restrictedInfoInBuildDesk: false, dataQualityNote: n }; }
  noteStats.dropped++; return { accessNote: null, restrictedInfoInBuildDesk: false, dataQualityNote: null };
}

// Klanten: enkel wat nodig is voor planning. GEEN btw, tel, gsm, e-mail; notities gesorteerd.
const customers = rel
  .filter((r) => r.type !== "Leverancier")
  .map((r) => ({
    id: r.code,
    name: r.naam,
    kind: r.type,
    street: [r.straat, r.nr].filter(Boolean).join(" "),
    postcode: r.postcode,
    city: r.gemeente,
    active: r.actief === "J",
    ...sortNote(r.notities),
  }));
const customerIds = new Set(customers.map((c) => c.id));

const resources = res.map((r) => ({ id: r.code, name: r.naam, role: r.rol }));

const componentsByMs = {};
for (const c of comp) {
  (componentsByMs[c.fiche] ??= []).push({
    article: c.artikel, description: c.omschrijving, qty: Number(c.aantal) || 0,
    location: orNull(c.locatie),
  });
}

const installations = ms.map((r) => ({
  id: r.nr,
  list: r.lijst,                 // bronwaarde, kan spaties bevatten
  type: r.type,                  // canoniek: INBR | BRAND | CAM | TOEG
  sourceGroup: r.groep,          // bronwaarde, vaak afwijkend
  description: r.omschrijving,
  customerId: orNull(r.klant),
  installedOn: isoDate(r.installatiedatum),
  responsible: orNull(r.verantw),
  site: orNull(r.pand),
  sourceFrequency: r.frequentie,
  intervalMonths: intervalMonths(r.frequentie),
  sourceLastDone: isoDate(r.laatste),   // onbetrouwbaar, enkel ter info
  sourceNextDue: isoDate(r.volgende),   // onbetrouwbaar, enkel ter info
  note: orNull(r.notities),             // planningsinfo; bevat geen codes (gecontroleerd)
  components: componentsByMs[r.nr] ?? [],
}));
const msById = new Map(installations.map((i) => [i.id, i]));
const msByCustomer = {};
for (const i of installations) if (i.customerId) (msByCustomer[i.customerId] ??= []).push(i.id);

// Werkbon -> installatie
const objByWo = new Map(woObj.map((o) => [o.werkbon, o]));
const plannedByWo = Object.groupBy ? Object.groupBy(hrsPl, (h) => h.werkbon) : hrsPl.reduce((a, h) => ((a[h.werkbon] ??= []).push(h), a), {});
const execByWo = Object.groupBy ? Object.groupBy(hrsEx, (h) => h.werkbon) : hrsEx.reduce((a, h) => ((a[h.werkbon] ??= []).push(h), a), {});
const slot = (h) => ({ date: isoDate(h.datum), resource: h.tech, from: h.van, to: h.tot });

const linkStats = { viaObj: 0, viaDescription: 0, viaSingleInstallation: 0, none: 0 };
const workOrders = woHdr.map((w) => {
  const obj = objByWo.get(w.nr);
  let installationId = null, link = "none";
  if (obj) { installationId = obj.fiche; link = "obj"; }
  else {
    const own = msByCustomer[w.klant] ?? [];
    const nums = (w.omschrijving.match(/\b1[0-2]\d{2}\b/g) ?? []).filter((n) => own.includes(n));
    if (nums.length === 1) { installationId = nums[0]; link = "description"; }
    else if (own.length === 1 && /onderh|ondh/i.test(w.omschrijving + " " + w.soort)) { installationId = own[0]; link = "single-installation"; }
  }
  linkStats[{ obj: "viaObj", description: "viaDescription", "single-installation": "viaSingleInstallation", none: "none" }[link]]++;
  return {
    id: w.nr,
    date: isoDate(w.datum),
    createdOn: isoDate(w.aangemaakt),
    status: w.status,
    done: DONE.has(w.status),
    customerId: orNull(w.klant),
    site: orNull(w.werfadres),
    description: w.omschrijving,
    kind: obj?.soort || w.soort,   // soort uit WO_OBJ is betrouwbaarder dan de kop
    headerKind: w.soort,
    installationId,
    link,                          // obj | description | single-installation | none
    officeMemo: orNull(w.notaKantoor), // bv. "Klant terugbellen"; notaTech/notaKlant bewust weggelaten
    planned: (plannedByWo[w.nr] ?? []).map(slot),
    executed: (execByWo[w.nr] ?? []).map(slot),
  };
});

// --- Controles: falen = geen uitvoer ---
const out = JSON.stringify({
  generatedAt: new Date().toISOString(),
  source: "BuildDesk Pro export BD_EXP_*_20261209 (fictieve data)",
  resources, customers, installations, workOrders,
}, null, 2);
const forbidden = [/alarmcode/i, /wachtwoord/i, /admin \//i, /code klavier/i, /\d{4}#/, /@/, /BE ?0\d{3}/, /betaalt laat/i];
for (const re of forbidden) if (re.test(out)) throw new Error(`Gevoelige inhoud gevonden in uitvoer: ${re}`);
for (const i of installations) if (i.customerId && !customerIds.has(i.customerId)) throw new Error(`Onbekende klant ${i.customerId} op ${i.id}`);
for (const w of workOrders) if (w.installationId && !msById.has(w.installationId)) throw new Error(`Onbekende fiche op ${w.id}`);

fs.writeFileSync(outFile, out);
console.log(`OK: ${installations.length} installaties, ${customers.length} klanten, ${workOrders.length} werkbonnen, ${resources.length} resources`);
console.log("Koppelingen werkbon -> installatie:", linkStats);
console.log("Klantnotities:", noteStats);
