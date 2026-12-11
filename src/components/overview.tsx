"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUi } from "@/components/ui-provider";
import { InstallationRow } from "@/components/installation-row";
import { Loading, Page } from "@/components/app-shell";
import { customersById, data, installationName, installationsById, personName, relatedByCustomer } from "@/lib/data";
import { isStalePlanned, needsPlanning } from "@/lib/maintenance";
import { addDays } from "@/lib/scheduling";
import { dayLabel, greeting, longDate, plural } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useAssessments, type Row } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";

interface Upcoming {
  key: string;
  date: string;
  from: string;
  to: string;
  resource: string;
  customer: string;
  what: string;
  source: "app" | "builddesk";
  restricted: boolean;
  href: string | null;
}

export function Overview() {
  const { ready, today, visits } = useStore();
  const rows = useAssessments();
  const { openPicker } = useUi();
  const { sectionRef: todoSectionRef, listRef: todoListRef, fit: todoFit } = useFillHeight(`${ready}-${rows.length}-${visits.length}`);

  const stats = React.useMemo(() => {
    const late = rows.filter((r) => r.a.toestand === "te-laat");
    const todo = rows.filter((r) => needsPlanning(r.a));
    return {
      late,
      soon: rows.filter((r) => r.a.toestand === "binnenkort"),
      todo,
      todoLate: todo.filter((r) => r.a.toestand === "te-laat"),
      todoSoon: todo.filter((r) => r.a.toestand === "binnenkort"),
      planned: rows.filter((r) => r.a.planned),
      data: rows.filter((r) => r.a.needsData),
    };
  }, [rows]);

  const upcoming = React.useMemo<Upcoming[]>(() => {
    if (!today) return [];
    const until = addDays(today, 14);
    const out: Upcoming[] = [];
    for (const v of visits) {
      if (v.date < today || v.date > until) continue;
      const first = installationsById.get(v.installationIds[0]);
      const c = first?.customerId ? customersById.get(first.customerId) : undefined;
      out.push({
        key: v.id, date: v.date, from: v.from, to: v.to, resource: v.resource, source: "app",
        customer: c?.name ?? "Onbekende klant",
        what: v.installationIds.length > 1 ? plural(v.installationIds.length, "installatie", "installaties") : (first ? installationName(first) : ""),
        restricted: c?.restrictedInfoInBuildDesk ?? false,
        href: first ? `/installaties/${first.id}` : null,
      });
    }
    for (const wo of data.workOrders) {
      for (const s of wo.planned) {
        if (!s.date || s.date < today || s.date > until) continue;
        const c = wo.customerId ? customersById.get(wo.customerId) : undefined;
        out.push({
          key: wo.id + s.date + s.from, date: s.date, from: s.from, to: s.to, resource: s.resource, source: "builddesk",
          customer: c?.name ?? "Onbekende klant", what: wo.description, restricted: c?.restrictedInfoInBuildDesk ?? false,
          href: wo.installationId ? `/installaties/${wo.installationId}` : null,
        });
      }
    }
    return out.sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));
  }, [visits, today]);

  if (!ready) return <Loading />;

  const openWorkOrders = data.workOrders.filter((w) => isStalePlanned(w, today)).length;
  const withAction = (k: string) => rows.filter((r) => r.a.actions.some((x) => x.kind === k)).length;
  // Paren klantfiches met dezelfde naam en hetzelfde adres (elk paar één keer).
  const dupCustomers = [...relatedByCustomer.values()].reduce((n, l) => n + l.filter((x) => x.kind === "same-address").length, 0) / 2;

  const now = new Date();
  const hour = now.getHours();

  return (
    <Page>
      {/* Begroeting links, de primaire actie rechts. Geen inleiding: de cijfers en lijsten vertellen de rest. */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] leading-8 font-semibold">{greeting(hour)}, Dirk.</h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{longDate(today, true)}</p>
        </div>
        <Button size="lg" className="self-start sm:self-auto" onClick={openPicker}>
          <CalendarPlus /> Onderhoud inplannen
        </Button>
      </div>

      {/* Kerncijfers als één strook: elk vak telt één eigenschap over alle installaties en opent precies die selectie.
          Toestand, planning en gegevens staan los van elkaar: een installatie kan in meer dan één vak meetellen. */}
      <div className="mb-6 grid auto-rows-fr grid-cols-2 overflow-hidden rounded-lg border bg-card shadow-soft lg:grid-cols-4">
        <Kpi href="/onderhoud?weergave=alle&toestand=te-laat" label="Te laat" value={stats.late.length} tone="text-danger" dot="bg-danger" note="vervaldatum voorbij" />
        <Kpi href="/onderhoud?weergave=alle&toestand=binnenkort" label="Binnenkort" value={stats.soon.length} tone="text-warning" dot="bg-warning" note="vervalt binnen 60 dagen" />
        <Kpi href="/onderhoud?weergave=ingepland" label="Ingepland" value={stats.planned.length} dot="bg-info" note="installaties met een gepland bezoek" />
        <Kpi href="/onderhoud?weergave=gegevens" label="Gegevens aanvullen" value={stats.data.length} dot="bg-border-strong" note="iets ontbreekt of klopt niet" />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.5fr)]">
        {/* Te laat of binnenkort, nog niet ingepland, met klant. Langst te laat eerst, alle types gelijk. */}
        <section ref={todoSectionRef} aria-labelledby="eerst" className="overflow-hidden rounded-lg border bg-card shadow-soft lg:flex lg:flex-col">
          <PanelHead id="eerst" title="Te plannen onderhoud" count={stats.todo.length}>
            <Link href="/onderhoud" data-count={stats.todo.length} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
              Alle bekijken <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </PanelHead>
          <TodoList rows={stats.todo.slice(0, 40)} listRef={todoListRef} fit={todoFit} />
        </section>

        {/* Wat komt eraan, en wat moet nog opgevolgd worden? */}
        {/* Rechterkolom op natuurlijke hoogte: komende bezoeken nemen alleen de ruimte die ze nodig hebben (met een maximum en scrollen bij veel bezoeken). */}
        <aside className="space-y-6 self-start">
          <UpcomingVisits upcoming={upcoming} today={today} limit={40} />

          <section aria-labelledby="opvolging" className="overflow-hidden rounded-lg border bg-card shadow-soft">
            <PanelHead id="opvolging" title="Om op te volgen" />
            <ul className="divide-y text-sm">
              <FollowItem href="/opvolging#werkbonnen" label="Open werkbonnen zonder komend tijdslot" count={openWorkOrders} />
              <FollowItem href="/opvolging#dubbels" label="Klanten mogelijk dubbel aangemaakt" count={dupCustomers} />
              <FollowItem href="/onderhoud?weergave=gegevens&actie=klant-aanvullen" label="Installaties zonder klant" count={withAction("klant-aanvullen")} />
              <FollowItem href="/onderhoud?weergave=gegevens&actie=interval-aanvullen" label="Interval aanvullen" count={withAction("interval-aanvullen")} />
            </ul>
          </section>
        </aside>
      </div>
    </Page>
  );
}

/** Kop binnen een paneel: titel, eventueel aantal, en één actie rechts. Overal dezelfde hoogte. */
function PanelHead({ id, title, count, children }: { id: string; title: string; count?: number; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b px-4 py-2">
      <h2 id={id} className="flex items-baseline gap-2 text-[15px] font-semibold whitespace-nowrap">
        {title}
        {count !== undefined && <span className="text-[13px] font-normal tabular-nums text-muted-foreground">{count}</span>}
      </h2>
      {children}
    </div>
  );
}

function Kpi({ href, label, value, note, tone, dot }: { href: string; label: string; value: number; note: string; tone?: string; dot: string }) {
  return (
    <Link
      href={href}
      data-count={value}
      data-kpi
      className="group flex flex-col border-border px-4 py-3.5 transition-colors hover:bg-hover max-lg:nth-[-n+2]:border-b odd:border-r lg:border-r lg:last:border-r-0 sm:px-5"
    >
      <span className="flex items-center gap-2 text-[13px] font-medium text-foreground-2">
        <span className={cn("size-2 rounded-full", dot)} aria-hidden />
        {label}
      </span>
      <span className={cn("mt-1 text-[28px] leading-9 font-semibold tabular-nums", tone)}>{value}</span>
      <span className="text-xs text-muted-foreground">{note}</span>
    </Link>
  );
}

function FollowItem({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <li>
      <Link href={href} data-count={count} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-2.5 transition-colors hover:bg-hover">
        <span className="text-foreground-2">{label}</span>
        <span className="min-w-8 text-right font-semibold tabular-nums">{count}</span>
      </Link>
    </li>
  );
}

function TodoList({ rows, listRef, fit }: { rows: Row[]; listRef: React.RefObject<HTMLUListElement | null>; fit: number | null }) {
  if (rows.length === 0) return <p className="px-4 py-6 text-sm text-muted-foreground">Niets te plannen. Alles wat te laat of binnenkort is, staat ingepland.</p>;
  return (
    <ul ref={listRef} className="relative divide-y lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      {rows.map((r, i) => (
        <InstallationRow
          key={r.inst.id}
          r={r}
          className={cn(i >= 3 && "max-sm:hidden", i >= 6 && "max-lg:hidden", fit !== null && i >= fit && "lg:invisible")}
        />
      ))}
    </ul>
  );
}

/** Desktop: de lijst vult de schermhoogte en toont alleen rijen die volledig passen (geen halve rij). Onder 1024 px: vaste aantallen. */
function useFillHeight(deps: unknown) {
  const sectionRef = React.useRef<HTMLElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  const [fit, setFit] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const measure = () => {
      if (!mq.matches) {
        section.style.height = "";
        setFit(null);
        return;
      }
      const top = section.getBoundingClientRect().top + window.scrollY;
      const bottomGap = 28; // gelijk aan de onderste paginamarge
      section.style.height = `${Math.max(360, window.innerHeight - top - bottomGap)}px`;
      const ul = listRef.current;
      if (!ul) return;
      const items = [...ul.children] as HTMLElement[];
      let n = 0;
      while (n < items.length && items[n].offsetTop + items[n].offsetHeight <= ul.clientHeight + 1) n++;
      setFit(Math.max(1, n));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.documentElement);
    window.addEventListener("resize", measure);
    mq.addEventListener("change", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      mq.removeEventListener("change", measure);
    };
  }, [deps]);
  return { sectionRef, listRef, fit };
}

function UpcomingVisits({ upcoming, today, limit }: { upcoming: Upcoming[]; today: string; limit: number }) {
  return (
    <section aria-labelledby="komend" className="overflow-hidden rounded-lg border bg-card shadow-soft">
      <PanelHead id="komend" title="Komende bezoeken">
        <Button asChild variant="outline" size="sm">
          <Link href="/planning">
            <CalendarDays /> Planning bekijken
          </Link>
        </Button>
      </PanelHead>
      {upcoming.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">Geen bezoeken in de komende twee weken.</p>
      ) : (
        <ol className="max-h-[420px] overflow-y-auto overscroll-contain px-4 py-2">
          {upcoming.slice(0, limit).map((u, i) => {
            const newDay = i === 0 || upcoming[i - 1].date !== u.date;
            return (
              <li key={u.key}>
                {newDay && (
                  <div className={cn("flex items-center gap-2 pt-1 pb-1 text-xs font-medium text-muted-foreground", i > 0 && "mt-2 border-t pt-3")}>
                    {u.date === today ? "Vandaag" : dayLabel(u.date)}
                  </div>
                )}
                <Link href={u.href ?? "/planning"} className="-mx-2 grid grid-cols-[44px_1fr] gap-x-2 rounded-md px-2 py-1.5 hover:bg-hover">
                  <span className="text-sm tabular-nums text-muted-foreground">{u.from}</span>
                  <span className="truncate text-sm font-medium">{u.customer}</span>
                  <span className="col-start-2 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="truncate">
                      {personName(u.resource, true)}, {u.what}
                    </span>
                    {u.restricted && <KeyRound className="size-3 shrink-0" aria-label="Toegangscodes nodig" />}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
