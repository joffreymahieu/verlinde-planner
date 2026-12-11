// Vorm van data/data.json, gemaakt door scripts/import-builddesk.mjs.

export type InstallationType = "INBR" | "BRAND" | "CAM" | "TOEG";

export interface Resource {
  id: string;
  name: string;
  role: string;
}

export interface Customer {
  id: string;
  name: string;
  kind: string;
  street: string;
  postcode: string;
  city: string;
  active: boolean;
  /** Praktische toegangsinfo, bv. "Bellen voor komst, hond!" */
  accessNote: string | null;
  /** Voor deze klant zijn toegangscodes nodig. De codes zelf zitten bewust niet in het prototype. */
  restrictedInfoInBuildDesk: boolean;
  dataQualityNote: string | null;
}

export interface Component {
  article: string;
  description: string;
  qty: number;
  location: string | null;
}

export interface Installation {
  id: string;
  list: string;
  type: InstallationType;
  sourceGroup: string;
  description: string;
  customerId: string | null;
  installedOn: string | null;
  responsible: string | null;
  site: string | null;
  sourceFrequency: string;
  intervalMonths: number | null;
  sourceLastDone: string | null;
  sourceNextDue: string | null;
  note: string | null;
  components: Component[];
}

export interface Slot {
  date: string | null;
  resource: string;
  from: string;
  to: string;
}

export type LinkKind = "obj" | "description" | "single-installation" | "none";

export interface WorkOrder {
  id: string;
  date: string | null;
  createdOn: string | null;
  status: string;
  done: boolean;
  customerId: string | null;
  site: string | null;
  description: string;
  kind: string;
  headerKind: string;
  installationId: string | null;
  link: LinkKind;
  officeMemo: string | null;
  planned: Slot[];
  executed: Slot[];
}

export interface Dataset {
  generatedAt: string;
  source: string;
  resources: Resource[];
  customers: Customer[];
  installations: Installation[];
  workOrders: WorkOrder[];
}

/** Een bezoek dat in deze app gepland werd (bewaard in localStorage). */
export interface PlannedVisit {
  id: string;
  installationIds: string[];
  date: string; // jjjj-mm-dd
  resource: string;
  from: string; // uu:mm
  to: string; // uu:mm
  note: string;
  createdAt: string;
  /** Per installatie: de bestaande open werkbon waarop dit bezoek ingepland wordt. Ontbreekt = nieuwe werkbon. */
  workOrders?: Record<string, string>;
  /** Bewust ingepland ondanks een overlap met een ander bezoek van dezelfde technieker. */
  overlapAccepted?: boolean;
  updatedAt?: string;
  /** Alleen in gegevens van een oudere versie van het prototype; zo'n bezoek telt niet meer mee. */
  cancelledAt?: string;
}

/** De inhoud van een bezoek. Andere velden (notitie, overlap bevestigd) tellen niet als wijziging. */
export interface VisitContent {
  installationIds: string[];
  date: string;
  resource: string;
  from: string;
  to: string;
  workOrders: Record<string, string>;
}
