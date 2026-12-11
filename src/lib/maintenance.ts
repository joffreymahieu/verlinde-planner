// Onderhoudsregels. Pure functies: geen React, geen browser, geen "vandaag" uit de klok.
// "today" wordt altijd meegegeven, zodat de regels testbaar en reproduceerbaar zijn.
// De regels staan beschreven in de README (sectie Onderhoudsregels).

import type { Installation, InstallationType, PlannedVisit, WorkOrder } from "./types";

/**
 * Hoe het onderhoud ervoor staat. Dit is de enige "status" die de app toont.
 * Of er al een bezoek gepland is en of er gegevens ontbreken, staat er los van:
 * een installatie kan te laat zijn en toch al ingepland. Ingepland is nog niet uitgevoerd.
 */
export type Toestand = "te-laat" | "binnenkort" | "in-orde" | "op-vraag" | "onbekend";

export const TOESTAND_LABEL: Record<Toestand, string> = {
  "te-laat": "Te laat",
  binnenkort: "Binnenkort",
  "in-orde": "In orde",
  "op-vraag": "Op vraag",
  onbekend: "Onbekend",
};
export const TOESTANDEN: Toestand[] = ["te-laat", "binnenkort", "onbekend", "in-orde", "op-vraag"];

/** De vier lijsten in Onderhoud. */
export type View = "te-plannen" | "ingepland" | "gegevens" | "alle";
export const VIEW_LABEL: Record<View, string> = {
  "te-plannen": "Te plannen",
  ingepland: "Ingepland",
  gegevens: "Gegevens aanvullen",
  alle: "Alle",
};
export const VIEWS: View[] = ["te-plannen", "ingepland", "gegevens", "alle"];

export const TYPE_LABEL: Record<InstallationType, string> = {
  BRAND: "Brand",
  INBR: "Inbraak",
  CAM: "Camera",
  TOEG: "Toegang",
};

/** Hoeveel dagen vooraf iets als "binnenkort" geldt. */
export const SOON_DAYS = 60;
/** Bij brand geldt maximaal een jaar tussen twee onderhouden (eis van Dirk). Een korter interval op de fiche blijft gelden. */
export const FIRE_MAX_INTERVAL = 12;

/** De werkbonhistoriek in de export begint hier. Wat ervoor gebeurde, weten we niet. */
export const HISTORY_START = "2023-01-09";

const DONE_STATUSES = new Set(["Completed", "Implemented", "Verified", "Invoiced"]);
const ON_REQUEST = /op\s*vraag|op\s*aanvraag/i;

/** Acties die over ontbrekende of twijfelachtige gegevens gaan. Een open werkbon hoort bij de planning, niet hier. */
export const DATA_ACTIONS = ["klant-aanvullen", "historiek-controleren", "interval-aanvullen", "contract-navragen"] as const;

// ---------- datums (ISO jjjj-mm-dd, zonder tijdzones) ----------

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay)); // 31/01 + 1 maand = 28/02 (of 29/02)
  return first.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "–";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
/** "15 dec" of "15 dec 2025" als het jaar verschilt van het referentiejaar. */
export function shortDate(iso: string | null | undefined, refYear?: string): string {
  if (!iso) return "–";
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${refYear && y === refYear ? "" : ` ${y}`}`;
}

// ---------- interval ----------

export interface Interval {
  months: number | null;
  /** Uitleg als het interval afwijkt van wat ingegeven is. */
  assumption: string | null;
}

export function isOnRequest(inst: Installation): boolean {
  return inst.intervalMonths === null && ON_REQUEST.test(inst.sourceFrequency);
}

export function effectiveInterval(inst: Installation): Interval {
  const src = inst.sourceFrequency.trim() || "leeg";
  if (inst.type === "BRAND") {
    if (inst.intervalMonths === null) {
      return { months: FIRE_MAX_INTERVAL, assumption: `Ingegeven interval: "${src}". Voor brand rekenen we met maximaal 12 maanden.` };
    }
    if (inst.intervalMonths > FIRE_MAX_INTERVAL) {
      return { months: FIRE_MAX_INTERVAL, assumption: `Ingegeven interval: "${src}". Brand moet minstens jaarlijks, dus we rekenen met 12 maanden.` };
    }
  }
  return { months: inst.intervalMonths, assumption: null };
}

export function intervalLabel(months: number | null): string {
  if (months === null) return "geen interval";
  if (months === 12) return "jaarlijks";
  if (months === 24) return "om de 2 jaar";
  if (months === 6) return "halfjaarlijks";
  return `om de ${months} maanden`;
}

// ---------- werkbonnen ----------

export function isMaintenance(wo: WorkOrder): boolean {
  return wo.kind === "Onderhoud";
}

export function isDone(wo: WorkOrder): boolean {
  return DONE_STATUSES.has(wo.status);
}

export function indexByInstallation(workOrders: WorkOrder[]): Map<string, WorkOrder[]> {
  const map = new Map<string, WorkOrder[]>();
  for (const wo of workOrders) {
    if (!wo.installationId) continue;
    const list = map.get(wo.installationId) ?? [];
    list.push(wo);
    map.set(wo.installationId, list);
  }
  for (const list of map.values()) list.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return map;
}

export function lastCompletedMaintenance(wos: WorkOrder[]): WorkOrder | null {
  let best: WorkOrder | null = null;
  for (const wo of wos) {
    if (!isMaintenance(wo) || !isDone(wo) || !wo.date) continue;
    if (!best || wo.date > best.date!) best = wo;
  }
  return best;
}

/** Planned-bon met een tijdslot op of na vandaag. */
export function hasUpcomingSlot(wo: WorkOrder, today: string): boolean {
  return wo.status === "Planned" && wo.planned.some((s) => s.date !== null && s.date >= today);
}

/**
 * Planned-bon zonder komend tijdslot: geen tijdslot, of alle tijdsloten liggen in het verleden.
 * Dat bewijst niet dat niemand ging; wel dat de bon niet als uitgevoerd geregistreerd is.
 */
export function isStalePlanned(wo: WorkOrder, today: string): boolean {
  return wo.status === "Planned" && !hasUpcomingSlot(wo, today);
}

export function describeOpenWorkOrder(wo: WorkOrder): string {
  const last = wo.planned.filter((s) => s.date).map((s) => s.date!).sort().pop();
  return last
    ? `${wo.id}: tijdslot ${formatDate(last)} voorbij, nog open en niet geregistreerd als uitgevoerd`
    : `${wo.id}: aangemaakt ${formatDate(wo.date)}, nog zonder tijdslot`;
}

// ---------- beoordeling per installatie ----------

export type SignalKind =
  | "geen-klant"
  | "afwijkende-groep"
  | "open-werkbon"
  | "contract-opgezegd"
  | "brandweer-attest"
  | "voorjaar"
  | "interval-aangenomen"
  | "fiche-wijkt-af"
  | "installatiedatum-na-werkbon"
  | "bezoek-voorbij";

export interface Signal {
  kind: SignalKind;
  text: string;
}

/** Wat Dirk kan doen, in zijn woorden. De details staan in `detail`. */
export type ActionKind =
  | "klant-aanvullen"
  | "werkbon-bekijken"
  | "historiek-controleren"
  | "interval-aanvullen"
  | "contract-navragen";

export interface Action {
  kind: ActionKind;
  label: string;
  detail: string;
  /** Kan niet ingepland worden zolang dit niet opgelost is. */
  blocking: boolean;
}

export const ACTION_LABEL: Record<ActionKind, string> = {
  "klant-aanvullen": "Klantgegevens aanvullen",
  "werkbon-bekijken": "Bestaande werkbon bekijken",
  "historiek-controleren": "Historiek controleren",
  "interval-aanvullen": "Interval aanvullen",
  "contract-navragen": "Contract navragen",
};

export interface UpcomingVisit {
  date: string;
  resource: string;
  from: string;
  to: string;
  source: "app" | "builddesk";
  ref: string;
}

export type DueBasis = "werkbon" | "fiche" | "installatie" | "historiek-start";
export type Certainty = "bevestigd" | "geschat";

export const BASIS_LABEL: Record<DueBasis, string> = {
  werkbon: "laatste onderhoudsbon",
  fiche: "ingegeven datum, zonder werkbon",
  installatie: "installatiedatum",
  "historiek-start": "start van de historiek (01/2023)",
};

export interface Assessment {
  installationId: string;
  /** Toestand van het onderhoud zelf. Blijft dezelfde als er al een bezoek gepland is. */
  toestand: Toestand;
  /** Er staat een bezoek of een werkbon met tijdslot klaar. Dat is nog niet uitgevoerd. */
  planned: boolean;
  /** Er ontbreken gegevens of iets op de fiche moet nagekeken worden. */
  needsData: boolean;
  interval: Interval;
  lastDone: WorkOrder | null;
  dueDate: string | null;
  dueBasis: DueBasis | null;
  /** bevestigd = berekend uit een afgewerkte onderhoudsbon. geschat = elke andere basis. */
  certainty: Certainty | null;
  daysUntilDue: number | null;
  upcoming: UpcomingVisit | null;
  /** Open werkbonnen zonder komend tijdslot: eerst bekijken, om dubbel werk te vermijden. */
  openWorkOrders: WorkOrder[];
  /** In deze app geplande bezoeken waarvan de datum voorbij is. Gepland is niet uitgevoerd. */
  pastVisits: PlannedVisit[];
  canPlan: boolean;
  actions: Action[];
  signals: Signal[];
  /** Zinnen die uitleggen hoe de status tot stand kwam. */
  explanation: string[];
}

export function assess(
  inst: Installation,
  wos: WorkOrder[],
  visits: PlannedVisit[],
  today: string,
): Assessment {
  const interval = effectiveInterval(inst);
  const lastDone = lastCompletedMaintenance(wos);
  const signals: Signal[] = [];
  const explanation: string[] = [];
  const actions: Action[] = [];
  const addAction = (kind: ActionKind, detail: string, blocking = false) => {
    const existing = actions.find((a) => a.kind === kind);
    if (existing) existing.detail += ` ${detail}`;
    else actions.push({ kind, label: ACTION_LABEL[kind], detail, blocking });
  };

  // ---- Vervaldatum en hoe zeker die is ----
  let dueDate: string | null = null;
  let dueBasis: DueBasis | null = null;
  const onRequest = isOnRequest(inst);
  if (interval.months !== null) {
    const m = interval.months;
    if (lastDone?.date) {
      dueDate = addMonths(lastDone.date, m);
      dueBasis = "werkbon";
      explanation.push(
        `Laatste onderhoud: ${formatDate(lastDone.date)} (${lastDone.id}). Plus ${m} maanden geeft ${formatDate(dueDate)}.`,
      );
      if (inst.sourceLastDone && inst.sourceLastDone > lastDone.date) {
        signals.push({
          kind: "fiche-wijkt-af",
          text: `De fiche vermeldt een later onderhoud (${formatDate(inst.sourceLastDone)}) dan de laatste werkbon (${formatDate(lastDone.date)}).`,
        });
        addAction(
          "historiek-controleren",
          `De fiche vermeldt onderhoud op ${formatDate(inst.sourceLastDone)}, maar daar is geen werkbon voor. We rekenen met de werkbon, de vroegste en dus veiligste datum.`,
        );
      }
    } else if (inst.sourceLastDone) {
      dueDate = addMonths(inst.sourceLastDone, m);
      dueBasis = "fiche";
      explanation.push(
        `Geen afgewerkte onderhoudsbon gevonden. De fiche vermeldt een laatste onderhoud op ${formatDate(inst.sourceLastDone)}. Plus ${m} maanden geeft ${formatDate(dueDate)}.`,
      );
      addAction("historiek-controleren", `Het onderhoud van ${formatDate(inst.sourceLastDone)} staat op de fiche, maar er is geen werkbon die het bevestigt.`);
    } else if (inst.installedOn && inst.installedOn >= HISTORY_START) {
      dueDate = addMonths(inst.installedOn, m);
      dueBasis = "installatie";
      explanation.push(
        `Sinds de installatie op ${formatDate(inst.installedOn)} is geen onderhoud geregistreerd. Installatiedatum plus ${m} maanden geeft ${formatDate(dueDate)}.`,
      );
    } else if (inst.installedOn) {
      dueDate = addMonths(HISTORY_START, m);
      dueBasis = "historiek-start";
      explanation.push(
        `Geïnstalleerd op ${formatDate(inst.installedOn)}. De werkbonnen gaan terug tot ${formatDate(HISTORY_START)} en sindsdien is geen onderhoud geregistreerd. Wat ervoor gebeurde, is niet gekend.`,
        `In het gunstigste geval gebeurde het laatste onderhoud net voor ${formatDate(HISTORY_START)}. Dan was het ten laatste verschuldigd op ${formatDate(dueDate)}.`,
      );
      addAction("historiek-controleren", `Geen onderhoud geregistreerd sinds de start van de historiek (${formatDate(HISTORY_START)}). Ging er iemand vóór die datum, of nooit?`);
    } else {
      explanation.push("Geen afgewerkt onderhoud en geen installatiedatum: de vervaldatum is niet te bepalen.");
      addAction("historiek-controleren", "Geen onderhoud geregistreerd en geen installatiedatum op de fiche.");
    }
  } else if (onRequest) {
    explanation.push(`Onderhoud op vraag van de klant ("${inst.sourceFrequency.trim()}"). Dat is een geldige afspraak, er is geen vervaldatum.`);
  } else {
    explanation.push(`Ingegeven interval: "${inst.sourceFrequency.trim() || "leeg"}". Daar is geen vervaldatum uit af te leiden.`);
    addAction("interval-aanvullen", `Vul het onderhoudsinterval aan. Nu staat er "${inst.sourceFrequency.trim() || "niets"}".`);
  }
  if (interval.assumption) {
    signals.push({ kind: "interval-aangenomen", text: interval.assumption });
    explanation.push(interval.assumption);
  }
  const certainty: Certainty | null = dueBasis === null ? null : dueBasis === "werkbon" ? "bevestigd" : "geschat";

  // ---- Komend bezoek: in de app gepland, of een Planned-bon met tijdslot in de toekomst ----
  const candidates: UpcomingVisit[] = [];
  const pastVisits: PlannedVisit[] = [];
  for (const v of visits) {
    if (!v.installationIds.includes(inst.id)) continue;
    if (v.date >= today) candidates.push({ date: v.date, resource: v.resource, from: v.from, to: v.to, source: "app", ref: v.id });
    else pastVisits.push(v);
  }
  for (const wo of wos) {
    if (!hasUpcomingSlot(wo, today)) continue;
    for (const s of wo.planned) {
      if (s.date && s.date >= today) candidates.push({ date: s.date, resource: s.resource, from: s.from, to: s.to, source: "builddesk", ref: wo.id });
    }
  }
  candidates.sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from));
  const upcoming = candidates[0] ?? null;
  if (pastVisits.length) {
    signals.push({
      kind: "bezoek-voorbij",
      text: `Bezoek van ${pastVisits.map((v) => formatDate(v.date)).join(", ")} is voorbij, maar nog niet geregistreerd als uitgevoerd.`,
    });
  }

  // ---- Open werkbonnen zonder komend tijdslot ----
  const upcomingRefs = new Set(candidates.filter((c) => c.source === "builddesk").map((c) => c.ref));
  const openWorkOrders = wos.filter((w) => isStalePlanned(w, today) && !upcomingRefs.has(w.id));
  if (openWorkOrders.length) {
    signals.push({ kind: "open-werkbon", text: openWorkOrders.map(describeOpenWorkOrder).join(". ") + "." });
    addAction(
      "werkbon-bekijken",
      `${openWorkOrders.length === 1 ? "Er staat nog een werkbon open" : `Er staan nog ${openWorkOrders.length} werkbonnen open`} (${openWorkOrders.map((w) => w.id).join(", ")}). Plan in op die bon, dan komt er geen tweede bij.`,
    );
  }

  // ---- Overige signalen ----
  const canPlan = Boolean(inst.customerId);
  if (!inst.customerId) {
    signals.push({ kind: "geen-klant", text: "Geen klant en geen adres gekoppeld." });
    addAction("klant-aanvullen", "Er is nog geen klant gekoppeld, dus ook geen adres. Zonder adres kan dit niet ingepland worden.", true);
  }
  if (inst.installedOn && wos.some((w) => w.date && w.date < inst.installedOn!)) {
    signals.push({ kind: "installatiedatum-na-werkbon", text: `De installatiedatum (${formatDate(inst.installedOn)}) ligt na een van de werkbonnen. Mogelijk een vervanging of een tikfout.` });
  }
  const note = inst.note ?? "";
  if (/opgezegd/i.test(note)) {
    signals.push({ kind: "contract-opgezegd", text: note });
    addAction("contract-navragen", `Notitie op de fiche: "${note}". Vraag na of het onderhoud nog moet gebeuren.`);
  }
  if (/brandweer/i.test(note)) signals.push({ kind: "brandweer-attest", text: note });
  if (/voorjaar/i.test(note)) signals.push({ kind: "voorjaar", text: note });

  // ---- Toestand van het onderhoud ----
  const daysUntilDue = dueDate ? daysBetween(today, dueDate) : null;
  const toestand: Toestand = onRequest && interval.months === null
    ? "op-vraag"
    : daysUntilDue === null
      ? "onbekend"
      : daysUntilDue < 0
        ? "te-laat"
        : daysUntilDue <= SOON_DAYS
          ? "binnenkort"
          : "in-orde";
  if (daysUntilDue !== null) {
    if (daysUntilDue < 0) explanation.push(`${-daysUntilDue} dagen te laat${certainty === "geschat" ? " (geschat)" : ""}.`);
    else if (daysUntilDue <= SOON_DAYS) explanation.push(`Verschuldigd binnen ${daysUntilDue} dagen.`);
  }
  if (upcoming) {
    explanation.push(
      `Ingepland op ${formatDate(upcoming.date)}${upcoming.source === "app" ? "" : `, werkbon ${upcoming.ref}`}. Ingepland is nog niet uitgevoerd.`,
    );
  }
  const needsData = actions.some((x) => (DATA_ACTIONS as readonly string[]).includes(x.kind));

  return {
    installationId: inst.id, toestand, planned: upcoming !== null, needsData, interval, lastDone, dueDate, dueBasis, certainty, daysUntilDue,
    upcoming, openWorkOrders, pastVisits, canPlan, actions, signals, explanation,
  };
}

const RANK: Record<Toestand, number> = { "te-laat": 0, binnenkort: 1, onbekend: 2, "in-orde": 3, "op-vraag": 4 };
export const toestandRank = (t: Toestand) => RANK[t];

/** Moet nog ingepland worden: te laat of binnenkort, nog niets gepland, en er is een adres. */
export function needsPlanning(a: Assessment): boolean {
  return a.canPlan && !a.planned && (a.toestand === "te-laat" || a.toestand === "binnenkort");
}

export function inView(a: Assessment, view: View): boolean {
  if (view === "te-plannen") return needsPlanning(a);
  if (view === "ingepland") return a.planned;
  if (view === "gegevens") return a.needsData;
  return true;
}

/**
 * Sorteer op onderhoudsurgentie: eerst de toestand, dan wat nog niet ingepland is, dan de vroegste
 * vervaldatum (wie het langst te laat is, staat eerst). Het type speelt geen rol: alle types tellen even zwaar.
 */
export function compareUrgency(
  a: { inst: Installation; a: Assessment },
  b: { inst: Installation; a: Assessment },
): number {
  return (
    RANK[a.a.toestand] - RANK[b.a.toestand] ||
    Number(a.a.planned) - Number(b.a.planned) ||
    (a.a.dueDate ?? "9999").localeCompare(b.a.dueDate ?? "9999") ||
    a.inst.id.localeCompare(b.inst.id)
  );
}

/**
 * Tekst over de termijn, kort, voor lijsten. Alleen presentatie: de berekening verandert niet.
 * Vastgesteld (uit een werkbon): "378 d te laat". Geschat: "ca. 245 d te laat".
 * Geen onderhoud sinds de start van de historiek: de vervaldatum is een bovengrens, dus "min. 700 d te laat".
 * Het woord "geschat" staat er telkens naast (zie CertaintyMark); de volledige uitleg staat op de fiche.
 */
export function dueSummary(a: Assessment): string {
  const d = a.daysUntilDue;
  if (d === null) return a.toestand === "op-vraag" ? "op vraag van de klant" : "geen vervaldatum";
  const est = a.certainty === "geschat";
  if (d < 0) return `${a.dueBasis === "historiek-start" ? "min. " : est ? "ca. " : ""}${-d} d te laat`;
  if (d === 0) return est ? "ca. vandaag verschuldigd" : "vandaag verschuldigd";
  return `${est ? "ca. " : ""}over ${d} d`;
}

// ---------- werkbonstatus, in één taal voor alle schermen ----------

export interface WorkOrderState {
  /** Uitgevoerd, Gepland of Open. */
  label: "Uitgevoerd" | "Gepland" | "Open";
  /** Administratieve stap na de uitvoering, als de bron die vermeldt. */
  admin: "nagekeken" | "gefactureerd" | null;
}

/**
 * De bron kent Completed, Implemented, Verified, Invoiced en Planned.
 * Completed en Implemented zijn in de gegevens niet van elkaar te onderscheiden (zie README),
 * dus tonen we beide als "Uitgevoerd". Verified en Invoiced zijn ook uitgevoerd, met een
 * administratieve stap erna. Planned is "Gepland" met een komend tijdslot, anders "Open".
 */
export function workOrderState(wo: WorkOrder, today: string): WorkOrderState {
  if (wo.status === "Verified") return { label: "Uitgevoerd", admin: "nagekeken" };
  if (wo.status === "Invoiced") return { label: "Uitgevoerd", admin: "gefactureerd" };
  if (DONE_STATUSES.has(wo.status)) return { label: "Uitgevoerd", admin: null };
  if (hasUpcomingSlot(wo, today)) return { label: "Gepland", admin: null };
  return { label: "Open", admin: null };
}
