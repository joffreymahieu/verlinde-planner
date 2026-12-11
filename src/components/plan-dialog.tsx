"use client";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, FileText, Info, KeyRound, MapPin, UserRoundX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge, TypeMark } from "@/components/badges";
import { useUi } from "@/components/ui-provider";
import { customersById, data, fieldResources, installationsById, personName, siteOf } from "@/lib/data";
import { addDays, allBusySlots, checkSlot, mondayOf, nextWorkday, slotsFor } from "@/lib/scheduling";
import { describeOpenWorkOrder, formatDate } from "@/lib/maintenance";
import { dayLabel, longDate, plural } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useAssessments, type Row } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";

export type PlanTarget =
  | { mode: "create"; installationId: string; key: number; /** Vanuit een specifieke werkbon (Opvolging): die bon vooraf selecteren. */ workOrderId?: string }
  | { mode: "edit"; visitId: string; key: number };

const NEW = "nieuw";

export function PlanDialog({ target, onClose }: { target: PlanTarget; onClose: () => void }) {
  const { today, visits, addVisit, updateVisit, removeVisit, restoreVisit } = useStore();
  const { toast, cancelVisit } = useUi();
  const rows = useAssessments();
  const rowById = React.useMemo(() => new Map(rows.map((r) => [r.inst.id, r])), [rows]);

  // Het bezoek zoals het was bij openen: wijzigingen tijdens het bewerken veranderen de beginwaarden niet.
  const [existing] = React.useState(() => (target.mode === "edit" ? visits.find((v) => v.id === target.visitId) : undefined));
  const mainId = target.mode === "create" ? target.installationId : existing?.installationIds[0];
  const inst = mainId ? installationsById.get(mainId) : undefined;
  const main = mainId ? rowById.get(mainId) : undefined;
  const customer = inst?.customerId ? customersById.get(inst.customerId) : undefined;

  // Beginwaarden: bij wijzigen die van het bezoek, anders de eerstvolgende werkdag en de verantwoordelijke technieker.
  const [date, setDate] = React.useState(() => existing?.date ?? nextWorkday(today));
  const [resource, setResource] = React.useState(() => {
    if (existing) return existing.resource;
    return inst?.responsible && fieldResources.some((r) => r.id === inst.responsible) ? inst.responsible : "TDC";
  });
  const [from, setFrom] = React.useState(existing?.from ?? "08:00");
  const [to, setTo] = React.useState(existing?.to ?? "10:00");
  const [selected, setSelected] = React.useState<string[]>(() => existing?.installationIds ?? (mainId ? [mainId] : []));
  const [woChoice, setWoChoice] = React.useState<Record<string, string>>(() => {
    if (existing) return { ...(existing.workOrders ?? {}) };
    // Gekozen vanuit een specifieke werkbon: precies die bon. Anders de meest recente open onderhoudsbon,
    // zodat er geen tweede bon bijkomt.
    const open = main?.a.openWorkOrders ?? [];
    const asked = target.mode === "create" && target.workOrderId ? open.find((w) => w.id === target.workOrderId) : undefined;
    const pick = asked ?? open.find((w) => w.kind === "Onderhoud") ?? open[0];
    return pick && mainId ? { [mainId]: pick.id } : {};
  });
  const [overlapOk, setOverlapOk] = React.useState(existing?.overlapAccepted ?? false);

  const busy = React.useMemo(() => allBusySlots(data, visits), [visits]);
  const problems = date && resource ? checkSlot(busy, { date, resource, from, to }, existing?.id) : [];
  const overlap = problems.find((p) => p.kind === "overlap");
  const blocking = problems.filter((p) => p.kind !== "overlap");
  const dayPlan = date && resource ? slotsFor(busy, resource, date).filter((b) => b.ref !== existing?.id) : [];

  const week = React.useMemo(() => {
    if (!date || !resource) return [];
    const mon = mondayOf(date);
    return [0, 1, 2, 3, 4].map((i) => {
      const d = addDays(mon, i);
      return { date: d, count: slotsFor(busy, resource, d).filter((b) => b.ref !== existing?.id).length };
    });
  }, [busy, date, resource, existing?.id]);

  if (!inst || !main || (target.mode === "edit" && !existing)) return <Gone onClose={onClose} what={target.mode === "edit" ? "Dit bezoek bestaat niet meer." : "Deze installatie is niet gevonden."} />;

  // ---- Geblokkeerd: zonder klant en adres kan niemand gaan ----
  if (!main.a.canPlan) {
    const action = main.a.actions.find((x) => x.blocking);
    return (
      <div data-size="md" className="contents">
          <DialogHeader>
            <DialogTitle>Nog niet in te plannen</DialogTitle>
            <DialogDescription>
              {inst.description}, fiche {inst.id}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-3 rounded-lg bg-muted p-4 text-sm text-foreground">
            <UserRoundX className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <div className="font-medium">Klantgegevens aanvullen</div>
              <p className="mt-1">{action?.detail}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" asChild>
              <Link href={`/installaties/${inst.id}`} onClick={onClose}>
                Fiche bekijken
              </Link>
            </Button>
            <Button onClick={onClose}>Begrepen</Button>
          </DialogFooter>
      </div>
    );
  }

  // Andere installaties bij dezelfde klant of op hetzelfde adres die ook aandacht vragen.
  const site = siteOf(inst);
  const others = selected.filter((id) => id !== mainId);
  const combinable: Row[] = rows.filter(
    (r) =>
      r.inst.id !== inst.id &&
      !others.includes(r.inst.id) &&
      r.a.canPlan &&
      ((inst.customerId && r.inst.customerId === inst.customerId) || (site && siteOf(r.inst) === site)) &&
      !r.a.planned &&
      r.a.toestand !== "op-vraag" &&
      (r.a.toestand !== "in-orde" || (r.a.daysUntilDue ?? 999) <= 90),
  );
  const bundleRows = [...others.map((id) => rowById.get(id)).filter((r): r is Row => Boolean(r)), ...combinable];

  const openFor = (id: string) => rowById.get(id)?.a.openWorkOrders ?? [];
  const withOpen = selected.filter((id) => openFor(id).length > 0);
  const pastDate = date < today;
  const canSave = Boolean(date && resource) && blocking.length === 0 && !pastDate && (!overlap || overlapOk) && selected.length > 0;

  function save() {
    const workOrders: Record<string, string> = {};
    for (const id of selected) if (woChoice[id] && woChoice[id] !== NEW) workOrders[id] = woChoice[id];
    const payload = { installationIds: selected, date, resource, from, to, workOrders, overlapAccepted: Boolean(overlap) };
    const who = personName(resource);
    const when = `${longDate(date)}, ${from}–${to}, ${who}`;
    const href = { label: "Bekijk in planning", to: `/planning?week=${mondayOf(date)}&dag=${date}` };
    if (existing) {
      const before = existing;
      const changed = updateVisit(existing.id, payload);
      if (!changed) {
        toast({ title: "Niets gewijzigd", body: "Het bezoek blijft zoals het was.", tone: "info" });
      } else {
        toast({ title: "Bezoek aangepast", body: `Nu op ${when}.`, href, undo: () => restoreVisit(before) });
      }
    } else {
      const v = addVisit({ ...payload, note: "" });
      toast({
        title: selected.length > 1 ? `${plural(selected.length, "installatie", "installaties")} ingepland` : "Ingepland",
        body: `${when}.`,
        href,
        undo: () => removeVisit(v.id),
      });
    }
    onClose();
  }

  return (
    <>
        <DialogHeader>
          <DialogTitle>{existing ? "Bezoek wijzigen" : "Onderhoud inplannen"}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <TypeMark type={inst.type} />
            <span className="text-foreground">{inst.description}</span>
            <span>fiche {inst.id}</span>
          </DialogDescription>
        </DialogHeader>

        {/* Klant en toegang */}
        <div className="-mt-1 space-y-2 text-sm">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span>
              <span className="font-medium">{customer?.name}</span>
              <span className="text-muted-foreground">, {site}</span>
            </span>
          </div>
          {customer?.accessNote && (
            <p className="flex items-start gap-2 text-foreground-2">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {customer.accessNote}
            </p>
          )}
          {customer?.restrictedInfoInBuildDesk && (
            <p className="flex items-start gap-2 text-muted-foreground">
              <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden /> Voor deze klant zijn toegangscodes nodig.
            </p>
          )}
        </div>

        {/* Bestaande werkbonnen: eerst bekijken, om dubbel werk te vermijden */}
        {withOpen.length > 0 && (
          <fieldset className="space-y-3 rounded-lg border bg-muted/50 p-4">
            <legend className="sr-only">Bestaande werkbon</legend>
            <div className="flex items-start gap-2 text-sm">
              <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div>
                <div className="font-medium">Er staat al een werkbon open</div>
                <p className="text-[13px] text-muted-foreground">Plan in op die bon, dan komt er geen tweede bij.</p>
              </div>
            </div>
            {withOpen.map((id) => (
              <div key={id} className="space-y-1.5 pl-6">
                {selected.length > 1 && <div className="text-xs font-medium text-muted-foreground">Fiche {id}</div>}
                {openFor(id).map((w) => (
                  <label key={w.id} className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name={`wo-${id}`}
                      className="mt-1 accent-primary"
                      checked={woChoice[id] === w.id}
                      onChange={() => setWoChoice((c) => ({ ...c, [id]: w.id }))}
                    />
                    <span>
                      Inplannen op <span className="font-medium">{w.id}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {w.description}. {describeOpenWorkOrder(w).replace(`${w.id}: `, "")}.
                      </span>
                    </span>
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name={`wo-${id}`}
                    className="accent-primary"
                    checked={!woChoice[id] || woChoice[id] === NEW}
                    onChange={() => setWoChoice((c) => ({ ...c, [id]: NEW }))}
                  />
                  Nieuwe werkbon
                </label>
              </div>
            ))}
          </fieldset>
        )}

        {/* Wanneer en wie */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.2fr_1.5fr_1fr_1fr]">
          <div className="col-span-2 space-y-1.5 sm:col-span-1">
            <Label htmlFor="pd-date">Datum</Label>
            <Input id="pd-date" type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} aria-invalid={pastDate} />
          </div>
          <div className="col-span-2 space-y-1.5 sm:col-span-1">
            <Label htmlFor="pd-res">Technieker of partner</Label>
            <NativeSelect id="pd-res" className="w-full" value={resource} onChange={(e) => setResource(e.target.value)}>
              {fieldResources.map((r) => (
                <option key={r.id} value={r.id}>
                  {personName(r.id)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pd-from">Van</Label>
            <Input id="pd-from" type="time" step={900} value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pd-to">Tot</Label>
            <Input id="pd-to" type="time" step={900} value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={blocking.length > 0} />
          </div>
        </div>

        {/* Week van de technieker */}
        {week.length > 0 && (
          <div className="space-y-2">
            <div className="text-[13px] text-muted-foreground">Week van {personName(resource, true)}</div>
            <div className="grid grid-cols-5 gap-1.5">
              {week.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setDate(d.date)}
                  disabled={d.date < today}
                  aria-pressed={d.date === date}
                  className={cn(
                    "min-w-0 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors disabled:opacity-40",
                    d.date === date ? "border-primary bg-selected" : "hover:border-border-strong hover:bg-muted",
                  )}
                >
                  <div className="truncate font-medium"><span className="sm:hidden">{dayLabel(d.date).replace(/ \S+$/, "")}</span><span className="max-sm:hidden">{dayLabel(d.date)}</span></div>
                  <div className={cn("truncate", d.count === 0 ? "text-ok" : "text-muted-foreground")}>
                    {d.count === 0 ? "vrij" : plural(d.count, "afspraak", "afspraken")}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg bg-muted/70 p-3 text-sm">
          <div className="mb-1.5 text-[13px] font-medium">
            {personName(resource, true)} op {longDate(date)}
          </div>
          {dayPlan.length === 0 ? (
            <div className="text-muted-foreground">Nog niets gepland.</div>
          ) : (
            <ul className="space-y-1">
              {dayPlan.map((b) => (
                <li key={b.ref + b.from} className="flex gap-3">
                  <span className="w-24 shrink-0 tabular-nums text-muted-foreground">
                    {b.from}–{b.to}
                  </span>
                  <span className="truncate">{b.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {pastDate && <Problem>Kies een datum vanaf vandaag.</Problem>}
        {blocking.map((p) => (
          <Problem key={p.kind}>{p.text}</Problem>
        ))}
        {overlap && overlap.kind === "overlap" && (
          <div className="space-y-2 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm">
            <div className="flex items-start gap-2 text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <div className="font-medium">
                  {personName(resource, true)} is dan al bezet ({overlap.with.map((b) => `${b.from}–${b.to}`).join(", ")})
                </div>
                <div className="text-[13px]">{overlap.with.map((b) => b.label).join("; ")}</div>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 pl-6">
              <input type="checkbox" className="size-4 accent-primary" checked={overlapOk} onChange={(e) => setOverlapOk(e.target.checked)} />
              Toch inplannen, de overlap is gekend
            </label>
          </div>
        )}

        {/* Bundelen */}
        {bundleRows.length > 0 && (
          <div className="space-y-2">
            <div className="text-sm font-medium">{existing ? "Ook in dit bezoek" : "Meteen meenemen bij hetzelfde bezoek?"}</div>
            <ul className="divide-y rounded-lg border">
              {bundleRows.map((r) => (
                <li key={r.inst.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/60">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={selected.includes(r.inst.id)}
                      onChange={(e) => setSelected((x) => (e.target.checked ? [...x, r.inst.id] : x.filter((id) => id !== r.inst.id)))}
                    />
                    <TypeMark type={r.inst.type} iconOnly />
                    <span className="min-w-0 flex-1 truncate">
                      {r.inst.description} <span className="text-muted-foreground">· {r.inst.id}</span>
                    </span>
                    {!r.a.planned && <StatusBadge toestand={r.a.toestand} className="hidden sm:inline-flex" />}
                    {r.a.dueDate && <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">{formatDate(r.a.dueDate)}</span>}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter>
          {existing ? (
            <Button
              variant="ghost"
              className="text-overdue hover:text-overdue sm:mr-auto"
              onClick={() => cancelVisit(existing.id)}
            >
              Bezoek annuleren
            </Button>
          ) : (
            <span className="hidden sm:block sm:mr-auto" />
          )}
          <Button variant="outline" onClick={onClose}>
            Sluiten
          </Button>
          <Button onClick={save} disabled={!canSave}>
            <CalendarPlus /> {existing ? "Wijzigingen bewaren" : selected.length > 1 ? `${selected.length} installaties inplannen` : "Inplannen"}
          </Button>
        </DialogFooter>
    </>
  );
}

function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-2 rounded-lg bg-danger-soft p-3 text-sm text-overdue">
      <AlertTriangle className="size-4 shrink-0" aria-hidden /> {children}
    </p>
  );
}

/** Als wat je opende intussen weg is: zeg het, in plaats van niets te tonen. */
export function Gone({ what, onClose }: { what: string; onClose: () => void }) {
  return (
    <div data-size="md" className="contents">
      <DialogHeader>
        <DialogTitle>Niet gevonden</DialogTitle>
        <DialogDescription>{what}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button onClick={onClose}>Sluiten</Button>
      </DialogFooter>
    </div>
  );
}
