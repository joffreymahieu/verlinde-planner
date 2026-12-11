import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { addMonths, assess, effectiveInterval, inView, indexByInstallation, isStalePlanned, workOrderState } from "./maintenance";
import { checkSlot, findConflicts, mondayOf, slotKey, type BusySlot } from "./scheduling";
import { countVisits, withoutInstallation, withoutVisit, withUpdate } from "./visits";
import type { Dataset, Installation, PlannedVisit, WorkOrder } from "./types";
import { searchCustomers, searchInstallations } from "./global-search";

const TODAY = "2026-12-09";

function inst(p: Partial<Installation> = {}): Installation {
  return {
    id: "9001", list: "ONDERHOUD", type: "INBR", sourceGroup: "INBR", description: "Test",
    customerId: "K00001", installedOn: "2020-01-15", responsible: "TDC", site: "Straat 1, 8500 Kortrijk",
    sourceFrequency: "1J", intervalMonths: 12, sourceLastDone: null, sourceNextDue: null, note: null,
    components: [], ...p,
  };
}
function wo(p: Partial<WorkOrder> = {}): WorkOrder {
  return {
    id: "WB-T", date: "2026-01-10", createdOn: null, status: "Completed", done: true, customerId: "K00001",
    site: null, description: "Onderhoud", kind: "Onderhoud", headerKind: "Onderhoud", installationId: "9001",
    link: "obj", officeMemo: null, planned: [], executed: [], ...p,
  };
}

describe("addMonths", () => {
  it("telt maanden op", () => expect(addMonths("2025-03-10", 12)).toBe("2026-03-10"));
  it("houdt rekening met korte maanden", () => expect(addMonths("2026-01-31", 1)).toBe("2026-02-28"));
  it("houdt rekening met schrikkeljaren", () => expect(addMonths("2027-02-28", 12)).toBe("2028-02-28"));
  it("29 februari plus een jaar wordt 28 februari", () => expect(addMonths("2028-02-29", 12)).toBe("2029-02-28"));
});

describe("interval", () => {
  it("brand zonder bruikbare frequentie wordt jaarlijks, met uitleg", () => {
    const i = effectiveInterval(inst({ type: "BRAND", sourceFrequency: "op vraag", intervalMonths: null }));
    expect(i.months).toBe(12);
    expect(i.assumption).toMatch(/12 maanden/);
  });
  it("brand met 2 jaar wordt teruggebracht naar 12 maanden", () => {
    expect(effectiveInterval(inst({ type: "BRAND", intervalMonths: 24 })).months).toBe(12);
  });
  it("brand met 6 maanden blijft 6 maanden", () => {
    expect(effectiveInterval(inst({ type: "BRAND", intervalMonths: 6 })).months).toBe(6);
  });
  it("andere types verzinnen geen interval", () => {
    expect(effectiveInterval(inst({ type: "CAM", intervalMonths: null, sourceFrequency: "?" })).months).toBeNull();
  });
});

describe("assess", () => {
  it("achterstallig als laatste onderhoud plus interval voorbij is", () => {
    const a = assess(inst(), [wo({ date: "2025-06-01" })], [], TODAY);
    expect(a.toestand).toBe("te-laat");
    expect(a.dueDate).toBe("2026-06-01");
  });
  it("binnenkort binnen 60 dagen", () => {
    expect(assess(inst(), [wo({ date: "2026-01-20" })], [], TODAY).toestand).toBe("binnenkort");
  });
  it("in orde als de vervaldatum ver weg is", () => {
    expect(assess(inst(), [wo({ date: "2026-06-01" })], [], TODAY).toestand).toBe("in-orde");
  });
  it("een Planned-bon telt NIET als uitgevoerd onderhoud", () => {
    const a = assess(inst(), [wo({ date: "2025-01-01" }), wo({ id: "WB-P", date: "2026-11-01", status: "Planned", done: false })], [], TODAY);
    expect(a.lastDone?.id).toBe("WB-T");
    expect(a.toestand).toBe("te-laat");
    expect(a.openWorkOrders.map((w) => w.id)).toEqual(["WB-P"]);
    expect(a.actions.map((x) => x.kind)).toContain("werkbon-bekijken");
  });
  it("een herstelling telt niet als onderhoud", () => {
    const a = assess(inst(), [wo({ date: "2026-11-01", kind: "Herstelling" })], [], TODAY);
    expect(a.lastDone).toBeNull();
    expect(a.dueBasis).toBe("historiek-start");
  });
  it("valt terug op de installatiedatum en zegt dat", () => {
    const a = assess(inst({ installedOn: "2024-05-01" }), [], [], TODAY);
    expect(a.dueDate).toBe("2025-05-01");
    expect(a.dueBasis).toBe("installatie");
    expect(a.certainty).toBe("geschat");
  });
  it("zonder klant: te laat blijft te laat, maar kan niet ingepland worden en vraagt gegevens", () => {
    const a = assess(inst({ customerId: null }), [wo({ date: "2024-01-01" })], [], TODAY);
    expect(a.toestand).toBe("te-laat");
    expect(a.canPlan).toBe(false);
    expect(a.needsData).toBe(true);
    expect(inView(a, "te-plannen")).toBe(false);
    expect(inView(a, "gegevens")).toBe(true);
  });
  it("onbekend zonder interval en zonder datums", () => {
    const a = assess(inst({ intervalMonths: null, sourceFrequency: "" }), [], [], TODAY);
    expect(a.toestand).toBe("onbekend");
    expect(a.needsData).toBe(true);
  });
  it("gepland als er een bezoek in de app staat", () => {
    const v: PlannedVisit = { id: "v1", installationIds: ["9001"], date: "2026-12-15", resource: "TDC", from: "08:00", to: "10:00", note: "", createdAt: "" };
    const a = assess(inst(), [wo({ date: "2024-01-01" })], [v], TODAY);
    expect(a.planned).toBe(true);
    expect(a.toestand).toBe("te-laat");
    expect(inView(a, "te-plannen")).toBe(false);
    expect(inView(a, "ingepland")).toBe(true);
    expect(a.upcoming?.source).toBe("app");
  });
  it("een bezoek in het verleden maakt de installatie niet gepland", () => {
    const v: PlannedVisit = { id: "v1", installationIds: ["9001"], date: "2026-12-01", resource: "TDC", from: "08:00", to: "10:00", note: "", createdAt: "" };
    expect(assess(inst(), [wo({ date: "2024-01-01" })], [v], TODAY).toestand).toBe("te-laat");
  });
});

const visit = (p: Partial<PlannedVisit> = {}): PlannedVisit => ({
  id: "v1", installationIds: ["9001"], date: "2026-12-15", resource: "TDC", from: "08:00", to: "10:00", note: "", createdAt: "", ...p,
});

describe("zekerheid en basis van de vervaldatum", () => {
  it("bevestigd als er een afgewerkte onderhoudsbon is", () => {
    const a = assess(inst(), [wo({ date: "2025-06-01" })], [], TODAY);
    expect(a.dueBasis).toBe("werkbon");
    expect(a.certainty).toBe("bevestigd");
  });
  it("installatie van voor de historiek: ten laatste vanaf de start van de historiek, geschat", () => {
    const a = assess(inst({ installedOn: "2011-03-01" }), [], [], TODAY);
    expect(a.dueBasis).toBe("historiek-start");
    expect(a.dueDate).toBe("2024-01-09");
    expect(a.certainty).toBe("geschat");
    expect(a.actions.map((x) => x.kind)).toContain("historiek-controleren");
    expect(a.explanation.join(" ")).not.toMatch(/2012/); // geen vervaldatum uit 2011 + 12 maanden
  });
  it("gebruikt de datum op de fiche als er geen werkbon is, en vraagt om te controleren", () => {
    const a = assess(inst({ sourceLastDone: "2026-03-01" }), [], [], TODAY);
    expect(a.dueBasis).toBe("fiche");
    expect(a.dueDate).toBe("2027-03-01");
    expect(a.certainty).toBe("geschat");
    expect(a.actions.map((x) => x.kind)).toContain("historiek-controleren");
  });
  it("een latere datum op de fiche wint niet van de werkbon, maar wordt gemeld", () => {
    const a = assess(inst({ sourceLastDone: "2026-03-01" }), [wo({ date: "2025-06-01" })], [], TODAY);
    expect(a.dueDate).toBe("2026-06-01");
    expect(a.signals.map((s) => s.kind)).toContain("fiche-wijkt-af");
  });
});

describe("op aanvraag", () => {
  it("is een geldige afspraak: geen aandacht, geen actie om een interval aan te vullen", () => {
    const a = assess(inst({ type: "CAM", sourceGroup: "CAM", sourceFrequency: "op vraag", intervalMonths: null }), [], [], TODAY);
    expect(a.toestand).toBe("op-vraag");
    expect(a.needsData).toBe(false);
    expect(a.actions.map((x) => x.kind)).not.toContain("interval-aanvullen");
  });
  it("brand op vraag blijft jaarlijks", () => {
    const a = assess(inst({ type: "BRAND", sourceGroup: "BRAND", sourceFrequency: "op vraag", intervalMonths: null }), [wo({ date: "2024-01-01" })], [], TODAY);
    expect(a.toestand).toBe("te-laat");
  });
  it("een lege frequentie is onbekend, met actie", () => {
    const a = assess(inst({ type: "CAM", sourceGroup: "CAM", sourceFrequency: "?", intervalMonths: null }), [], [], TODAY);
    expect(a.toestand).toBe("onbekend");
    expect(a.actions.map((x) => x.kind)).toContain("interval-aanvullen");
  });
});

describe("ontbrekende klantgegevens", () => {
  it("kan niet ingepland worden en blijft te controleren, ook met een bezoek in de app", () => {
    const a = assess(inst({ customerId: null, site: null }), [wo({ date: "2024-01-01" })], [visit()], TODAY);
    expect(a.canPlan).toBe(false);
    expect(a.needsData).toBe(true);
    expect(a.actions.find((x) => x.kind === "klant-aanvullen")?.blocking).toBe(true);
  });
});

describe("gepland is niet uitgevoerd", () => {
  it("een gepland bezoek verbergt de achterstand niet", () => {
    const a = assess(inst(), [wo({ date: "2024-01-01" })], [visit()], TODAY);
    expect(a.planned).toBe(true);
    expect(a.toestand).toBe("te-laat");
  });
  it("een voorbij bezoek telt niet als onderhoud en wordt gemeld", () => {
    const a = assess(inst(), [wo({ date: "2024-01-01" })], [visit({ date: "2026-12-01" })], TODAY);
    expect(a.lastDone?.id).toBe("WB-T");
    expect(a.pastVisits).toHaveLength(1);
    expect(a.signals.map((s) => s.kind)).toContain("bezoek-voorbij");
  });
});

describe("bezoeken bewerken", () => {
  const bundle = visit({ installationIds: ["1033", "1125"], workOrders: { "1125": "WB-X" } });
  it("één installatie uit een gebundeld bezoek halen laat de andere staan", () => {
    const out = withoutInstallation([bundle], "v1", "1125", "nu");
    expect(out).toHaveLength(1);
    expect(out[0].installationIds).toEqual(["1033"]);
    expect(out[0].workOrders).toEqual({});
  });
  it("de laatste installatie eruit halen verwijdert het bezoek", () => {
    expect(withoutInstallation([visit()], "v1", "9001", "nu")).toEqual([]);
  });
  it("wijzigen houdt id en aanmaakdatum", () => {
    const { visits: out, changed } = withUpdate([visit({ createdAt: "c" })], "v1", { date: "2026-12-16", resource: "WVH" }, "nu");
    expect(changed).toBe(true);
    expect(out[0]).toMatchObject({ id: "v1", createdAt: "c", date: "2026-12-16", resource: "WVH", updatedAt: "nu" });
  });
  it("telt bezoeken en installaties apart, zonder geannuleerde", () => {
    expect(countVisits([bundle, visit({ id: "v2" }), visit({ id: "v3", cancelledAt: "x" })], TODAY)).toEqual({ visits: 2, installations: 3 });
  });
});

describe("bewaren en annuleren", () => {
  const bundle = [visit({ installationIds: ["1033", "1125"], workOrders: { "1125": "WB-X" } })];
  it("ongewijzigd bewaren verandert niets (ook niet de volgorde van installaties of het overlapvinkje)", () => {
    const r = withUpdate(bundle, "v1", { date: "2026-12-15", from: "08:00", to: "10:00", resource: "TDC", installationIds: ["1125", "1033"], workOrders: { "1125": "WB-X" }, overlapAccepted: true }, "t2");
    expect(r.changed).toBe(false);
    expect(r.visits).toBe(bundle);
  });
  it("een andere werkbon is wel een wijziging", () => {
    expect(withUpdate(bundle, "v1", { workOrders: {} }, "t2").changed).toBe(true);
  });
  it("annuleren verwijdert het bezoek; de andere blijven", () => {
    expect(withoutVisit([...bundle, visit({ id: "v2" })], "v1").map((v) => v.id)).toEqual(["v2"]);
  });
});

describe("isStalePlanned", () => {
  it("Planned zonder tijdslot is verlopen", () => {
    expect(isStalePlanned(wo({ status: "Planned", planned: [] }), TODAY)).toBe(true);
  });
  it("Planned met tijdslot in de toekomst is niet verlopen", () => {
    expect(isStalePlanned(wo({ status: "Planned", planned: [{ date: "2026-12-20", resource: "TDC", from: "08:00", to: "10:00" }] }), TODAY)).toBe(false);
  });
});

describe("checkSlot", () => {
  const busy: BusySlot[] = [{ date: "2026-12-15", resource: "TDC", from: "08:00", to: "10:00", label: "x", source: "builddesk", ref: "WB1" }];
  it("meldt overlap", () => {
    expect(checkSlot(busy, { date: "2026-12-15", resource: "TDC", from: "09:00", to: "11:00" })[0].kind).toBe("overlap");
  });
  it("aansluitend is geen overlap", () => {
    expect(checkSlot(busy, { date: "2026-12-15", resource: "TDC", from: "10:00", to: "11:00" })).toEqual([]);
  });
  it("andere technieker is geen overlap", () => {
    expect(checkSlot(busy, { date: "2026-12-15", resource: "WVH", from: "09:00", to: "11:00" })).toEqual([]);
  });
  it("weigert een einde voor het begin", () => {
    expect(checkSlot(busy, { date: "2026-12-16", resource: "TDC", from: "13:00", to: "10:00" })[0].kind).toBe("einde-voor-begin");
  });
  it("mondayOf", () => expect(mondayOf("2026-12-17")).toBe("2026-12-14"));
  it("findConflicts toont bestaande overlappingen aan beide kanten", () => {
    const b2: BusySlot = { ...busy[0], from: "09:00", to: "11:00", ref: "APP-1", source: "app" };
    const c = findConflicts([...busy, b2]);
    expect(c.get(slotKey(busy[0]))?.[0].ref).toBe("APP-1");
    expect(c.get(slotKey(b2))?.[0].ref).toBe("WB1");
  });
});

// ---------- tests op de echte export ----------

const data: Dataset = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/data.json"), "utf8"));

describe("data.json", () => {
  const raw = JSON.stringify(data);
  it("bevat geen alarmcodes, wachtwoorden, e-mailadressen of btw-nummers", () => {
    for (const re of [/alarmcode/i, /wachtwoord/i, /admin \//i, /\d{4}#/, /code klavier/i, /@/, /BE ?0\d{3}/, /betaalt laat/i]) {
      expect(raw).not.toMatch(re);
    }
  });
  it("alle 56 brandinstallaties zijn er, ook met afwijkende groep of lijst", () => {
    expect(data.installations.filter((i) => i.type === "BRAND")).toHaveLength(56);
  });
  it("elke installatie krijgt een toestand", () => {
    const idx = indexByInstallation(data.workOrders);
    const statuses = data.installations.map((i) => assess(i, idx.get(i.id) ?? [], [], TODAY).toestand);
    expect(statuses).toHaveLength(193);
    expect(statuses.every(Boolean)).toBe(true);
  });
  it("fiche 1128 toont de open werkbonnen WB2025-0275 en WB2025-0277", () => {
    const idx = indexByInstallation(data.workOrders);
    const i = data.installations.find((x) => x.id === "1128")!;
    expect(assess(i, idx.get("1128") ?? [], [], TODAY).openWorkOrders.map((w) => w.id).sort()).toEqual(["WB2025-0275", "WB2025-0277"]);
  });
  it("installatie 1006 zonder klant kan niet ingepland worden", () => {
    const idx = indexByInstallation(data.workOrders);
    const i = data.installations.find((x) => x.id === "1006")!;
    expect(assess(i, idx.get("1006") ?? [], [], TODAY).canPlan).toBe(false);
  });
  it("de 15 installaties met \"op vraag\" vragen geen aandacht", () => {
    const idx = indexByInstallation(data.workOrders);
    const onRequest = data.installations.filter((i) => /op vraag/i.test(i.sourceFrequency));
    expect(onRequest).toHaveLength(15);
    for (const i of onRequest) {
      const a = assess(i, idx.get(i.id) ?? [], [], TODAY);
      expect(inView(a, "te-plannen")).toBe(false);
      if (i.type !== "BRAND") expect(a.toestand).toBe("op-vraag");
    }
  });
  it("fiche 1205 heeft 3 gekoppelde bonnen (verborgen in BuildDesk Linked docs)", () => {
    expect(indexByInstallation(data.workOrders).get("1205")?.map((w) => w.id).sort()).toEqual(["WB2023-0003", "WB2026-0223", "WB2026-0316"]);
  });
});

it("TODAY-afhankelijke telling blijft stabiel (regressie)", () => {
  const idx = indexByInstallation(data.workOrders);
  const count: Record<string, number> = {};
  for (const i of data.installations) {
    const a = assess(i, idx.get(i.id) ?? [], [], TODAY);
    count[a.toestand] = (count[a.toestand] ?? 0) + 1;
    for (const v of ["te-plannen", "ingepland", "gegevens"] as const) if (inView(a, v)) count[`lijst ${v}`] = (count[`lijst ${v}`] ?? 0) + 1;
  }
  expect(count).toMatchInlineSnapshot(`
    {
      "binnenkort": 6,
      "in-orde": 70,
      "lijst gegevens": 80,
      "lijst te-plannen": 58,
      "onbekend": 47,
      "op-vraag": 15,
      "te-laat": 55,
    }
  `);
});

describe("werkbonstatus in één taal", () => {
  it("Completed en Implemented zijn allebei uitgevoerd, Verified en Invoiced met een administratieve stap", () => {
    expect(workOrderState(wo({ status: "Completed" }), TODAY)).toEqual({ label: "Uitgevoerd", admin: null });
    expect(workOrderState(wo({ status: "Implemented" }), TODAY)).toEqual({ label: "Uitgevoerd", admin: null });
    expect(workOrderState(wo({ status: "Verified" }), TODAY)).toEqual({ label: "Uitgevoerd", admin: "nagekeken" });
    expect(workOrderState(wo({ status: "Invoiced" }), TODAY)).toEqual({ label: "Uitgevoerd", admin: "gefactureerd" });
  });
  it("Planned is gepland met een komend tijdslot, anders open", () => {
    expect(workOrderState(wo({ status: "Planned", planned: [{ date: "2026-12-20", resource: "TDC", from: "08:00", to: "10:00" }] }), TODAY).label).toBe("Gepland");
    expect(workOrderState(wo({ status: "Planned", planned: [] }), TODAY).label).toBe("Open");
  });
});

describe("globale zoekfunctie", () => {
  const custOf = (i: Installation) => data.customers.find((c) => c.id === i.customerId);
  it("vindt een installatie op fichenummer, als eerste", () => {
    expect(searchInstallations(data.installations, custOf, "1033")[0].item.id).toBe("1033");
  });
  it("vindt klanten op naam en gemeente, zonder accenten of hoofdletters", () => {
    const hits = searchCustomers(data.customers, "kapsalon mieke heule").map((h) => h.item.id);
    expect(hits).toEqual(["K00455"]);
  });
  it("vindt installaties via de klant en het adres", () => {
    const ids = searchInstallations(data.installations, custOf, "hoogstraat 163b").map((h) => h.item.id).sort();
    expect(ids).toEqual(["1033", "1082", "1125", "1184"]);
  });
  it("lege zoekopdracht geeft niets", () => {
    expect(searchCustomers(data.customers, "  ")).toHaveLength(0);
  });
});
