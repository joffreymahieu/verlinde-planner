import { CalendarCheck, Cctv, Flame, IdCard, Siren } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TOESTAND_LABEL, TYPE_LABEL, shortDate, type Assessment, type Toestand } from "@/lib/maintenance";
import type { InstallationType } from "@/lib/types";
import { cn } from "@/lib/utils";

const DOT: Record<Toestand, string> = {
  "te-laat": "bg-danger",
  binnenkort: "bg-warning",
  onbekend: "border border-muted-foreground bg-transparent",
  "op-vraag": "bg-border-strong",
  "in-orde": "bg-success",
};

/** Toestand van het onderhoud. Planning en gegevens staan er los van. */
export function StatusBadge({ toestand, className }: { toestand: Toestand; className?: string }) {
  return (
    <Badge variant={toestand} className={className}>
      <span className={cn("size-2 shrink-0 rounded-full", DOT[toestand])} aria-hidden />
      {TOESTAND_LABEL[toestand]}
    </Badge>
  );
}

/** "Ingepland 14 dec": los van de toestand, want ingepland is nog niet uitgevoerd. */
export function PlannedBadge({ a, className }: { a: Assessment; className?: string }) {
  if (!a.upcoming) return null;
  return (
    <Badge variant="planned" className={className}>
      <CalendarCheck className="size-3.5" aria-hidden />
      Ingepland {shortDate(a.upcoming.date, a.upcoming.date.slice(0, 4))}
    </Badge>
  );
}

/** Toestand plus, als het zo is, de planning. Zo staat "te laat" en "ingepland" altijd samen in beeld. */
export function StateBadges({ a, className }: { a: Assessment; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      <StatusBadge toestand={a.toestand} />
      <PlannedBadge a={a} />
    </span>
  );
}
// Iconen volgen de dienstenlijn van de huisstijl: sirene, vlam, camera, badge.
const TYPE_ICON = { BRAND: Flame, INBR: Siren, CAM: Cctv, TOEG: IdCard } as const;

/** Type als icoon met woord. Alle types krijgen dezelfde rustige behandeling. */
export function TypeMark({ type, className, iconOnly }: { type: InstallationType; className?: string; iconOnly?: boolean }) {
  const Icon = TYPE_ICON[type];
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-xs font-medium", "text-muted-foreground", className)}
      title={TYPE_LABEL[type]}
    >
      <Icon className="size-3.5" aria-hidden />
      {iconOnly ? <span className="sr-only">{TYPE_LABEL[type]}</span> : TYPE_LABEL[type]}
    </span>
  );
}
/** Oude naam, blijft bruikbaar. */
export const TypeBadge = TypeMark;

/** Een geschatte vervaldatum krijgt een stippellijn en een uitleg bij hover. */
export function CertaintyMark({ a }: { a: Assessment }) {
  if (a.certainty !== "geschat") return null;
  return (
    <span
      className="inline-block text-[12px] leading-4 font-normal whitespace-nowrap text-muted-foreground underline decoration-dotted decoration-border-strong underline-offset-2"
      title="Geschat: er is geen afgewerkte onderhoudsbon die deze datum bevestigt. Zie de fiche voor de berekening."
    >
      geschat
    </span>
  );
}
