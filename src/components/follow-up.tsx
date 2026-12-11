"use client";
import Link from "next/link";
import { CalendarPlus, ChevronDown, CopyCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, TypeMark } from "@/components/badges";
import { ACTION_ICON } from "@/components/maintenance-bits";
import { useUi } from "@/components/ui-provider";
import { Loading, Page, PageHeader } from "@/components/app-shell";
import { customersById, data, installationsById, relatedByCustomer, siblingsById } from "@/lib/data";
import { addressOf } from "@/lib/duplicates";
import { formatDate, isStalePlanned, type ActionKind } from "@/lib/maintenance";
import { plural } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useAssessments, type Row } from "@/lib/use-assessments";

const DATA_KINDS: ActionKind[] = ["klant-aanvullen", "interval-aanvullen", "historiek-controleren", "contract-navragen"];

/** Eén titel per blok, met het aantal ernaast; geen uitlegzin eronder. */
function SectionTitle({ id, title, count, unit }: { id: string; title: string; count?: number; unit?: [string, string] }) {
  return (
    <h2 id={id} className="mb-3 flex items-baseline gap-2 text-base font-semibold">
      {title}
      {count !== undefined && <span className="text-sm font-normal text-muted-foreground tabular-nums">{unit ? plural(count, unit[0], unit[1]) : count}</span>}
    </h2>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function FollowUp() {
  const { ready, today } = useStore();
  const { openPlan } = useUi();
  const rows = useAssessments();
  if (!ready) return <Loading />;

  const rowById = new Map(rows.map((r) => [r.inst.id, r]));
  const open = data.workOrders.filter((w) => isStalePlanned(w, today)).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  const withAction = (k: ActionKind) => rows.filter((r) => r.a.actions.some((x) => x.kind === k));
  const dataRows = rows.filter((r) => r.a.actions.some((x) => DATA_KINDS.includes(x.kind))).length;

  return (
    <Page>
      <PageHeader title="Opvolging" />

      <section id="werkbonnen" aria-labelledby="wb" className="mb-10 scroll-mt-20">
        <SectionTitle id="wb" title="Open werkbonnen" count={open.length} />
        {open.length === 0 ? (
          <Empty>Geen open werkbonnen: elke werkbon is uitgevoerd of heeft een komend tijdslot.</Empty>
        ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card shadow-soft">
          {open.map((w) => {
            const c = w.customerId ? customersById.get(w.customerId) : undefined;
            const r = w.installationId ? rowById.get(w.installationId) : undefined;
            const candidates = !w.installationId ? rows.filter((x) => w.customerId && x.inst.customerId === w.customerId) : [];
            const last = w.planned.filter((s) => s.date).map((s) => s.date!).sort().pop();
            return (
              <li key={w.id} className="flex flex-col text-sm sm:flex-row sm:items-center">
                <RowArea href={r ? `/installaties/${r.inst.id}#${w.id}` : null}>
                <div>
                  <div className="font-medium">{w.id}</div>
                  <div className="text-xs text-muted-foreground">{last ? `Gepland op ${formatDate(last)}, niet uitgevoerd` : "Nog nooit ingepland"}</div>
                  {w.date && <div className="text-xs text-muted-foreground">werkbon van {formatDate(w.date)}</div>}
                </div>
                <div className="min-w-0">
                  <div className="truncate">
                    <span className="font-semibold">{c?.name ?? w.customerId}</span>: {w.description} <span className="text-muted-foreground">({w.kind})</span>
                  </div>
                  {w.officeMemo && <div className="text-[13px] text-muted-foreground">Memo kantoor: {w.officeMemo}</div>}
                  {r ? (
                    <div className="mt-1 inline-flex items-center gap-2 text-[13px]">
                      <TypeMark type={r.inst.type} iconOnly /> {r.inst.description} <StatusBadge toestand={r.a.toestand} />
                    </div>
                  ) : candidates.length ? (
                    <div className="mt-1 text-[13px] text-muted-foreground">
                      Niet aan een installatie gekoppeld. Mogelijk:{" "}
                      {candidates.map((x) => (
                        <Link key={x.inst.id} href={`/installaties/${x.inst.id}`} className="mr-2 underline-offset-2 hover:underline">
                          {x.inst.description} ({x.inst.id})
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1 text-[13px] text-muted-foreground">Geen installatie gekoppeld</div>
                  )}
                </div>
                </RowArea>
                <div className="px-4 pb-4 sm:w-[200px] sm:shrink-0 sm:py-4 sm:text-right">
                  {r && r.a.canPlan && !r.a.planned && (
                    <Button size="sm" variant="outline" onClick={() => openPlan(r.inst.id, w.id)} aria-label={`${w.id} opnieuw inplannen`}>
                      <CalendarPlus /> Opnieuw inplannen
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        )}
      </section>

      <Duplicates />

      <section aria-labelledby="aanvullen">
        <SectionTitle id="aanvullen" title="Gegevens aanvullen" count={dataRows} unit={["installatie", "installaties"]} />
        {dataRows === 0 && <Empty>Alle installaties hebben een klant, een interval en een sluitende historiek.</Empty>}
        <div className="space-y-3">
          <Group kind="klant-aanvullen" title="Klantgegevens aanvullen" text="Geen klant en dus geen adres: niemand kan erheen. Kan pas ingepland worden na aanvullen." rows={withAction("klant-aanvullen")} />
          <Group kind="interval-aanvullen" title="Interval aanvullen" text="Geen bruikbaar onderhoudsinterval. Met een interval is de volgende onderhoudsdatum te berekenen." rows={withAction("interval-aanvullen")} />
          <Group kind="historiek-controleren" title="Historiek controleren" text="Geen onderhoud geregistreerd sinds januari 2023, of de ingegeven datum spreekt de werkbonnen tegen." rows={withAction("historiek-controleren")} />
          <Group kind="contract-navragen" title="Contract navragen" text="Een notitie wijst op een opgezegd contract." rows={withAction("contract-navragen")} />
        </div>
      </section>
    </Page>
  );
}

/** Mogelijke dubbels: alleen tonen, nooit samenvoegen. Dirk beslist. */
function Duplicates() {
  const seen = new Set<string>();
  const sameAddress: { a: string; b: string }[] = [];
  const otherAddress: string[][] = [];
  for (const [id, list] of relatedByCustomer) {
    for (const r of list) {
      const key = [id, r.customer.id].sort().join("|");
      if (r.kind === "same-address" && !seen.has(key)) {
        seen.add(key);
        sameAddress.push({ a: id, b: r.customer.id });
      }
    }
    const group = [id, ...list.filter((x) => x.kind === "other-address").map((x) => x.customer.id)].sort();
    if (group.length > 1 && !otherAddress.some((g) => g.join() === group.join()) && group[0] === id) otherAddress.push(group);
  }
  const pairs: { a: string; b: string; text: string }[] = [];
  for (const [id, sibs] of siblingsById) for (const s of sibs) if (s.inst.id > id) pairs.push({ a: id, b: s.inst.id, text: `Verschillen in ${s.differences.join(", ")}. ${s.hintText ?? "Of het een tweede systeem, een uitbreiding of een vervanging is, blijkt niet uit de historiek."}` });

  const custLink = (id: string) => {
    const c = customersById.get(id)!;
    return (
      <Link href={`/klanten/${id}`} className="text-primary underline-offset-2 hover:underline">
        {c.name} ({id}, {addressOf(c)})
      </Link>
    );
  };
  const instLink = (id: string) => (
    <Link href={`/installaties/${id}`} className="text-primary underline-offset-2 hover:underline">
      fiche {id}
    </Link>
  );

  return (
    <section id="dubbels" aria-labelledby="dubbels-h" className="mb-10 scroll-mt-20">
      <SectionTitle id="dubbels-h" title="Mogelijke dubbele registraties" />
      {sameAddress.length + otherAddress.length + pairs.length === 0 && <Empty>Geen mogelijke dubbele klanten of installaties gevonden.</Empty>}
      <div className="space-y-3">
        <DupGroup icon={Users} title="Zelfde naam en adres" count={sameAddress.length} unit={["klantpaar", "klantparen"]} text="Waarschijnlijk twee keer aangemaakt. Niet samengevoegd: kijk na of het om dezelfde klant gaat." open>
          {sameAddress.map(({ a, b }) => (
            <li key={a + b} className="px-4 py-2.5">
              {custLink(a)} en {custLink(b)}
              {(customersById.get(a)?.dataQualityNote || customersById.get(b)?.dataQualityNote) && (
                <span className="text-muted-foreground"> · notitie: &ldquo;{customersById.get(a)?.dataQualityNote ?? customersById.get(b)?.dataQualityNote}&rdquo;</span>
              )}
            </li>
          ))}
        </DupGroup>
        <DupGroup icon={Users} title="Zelfde naam, ander adres" count={otherAddress.length} unit={["naam", "namen"]} text="Een andere vestiging van dezelfde klant, of een andere klant met dezelfde naam.">
          {otherAddress.map((g) => (
            <li key={g.join()} className="px-4 py-2.5">
              {g.map((id, i) => (
                <span key={id}>
                  {i > 0 && (i === g.length - 1 ? " en " : ", ")}
                  {custLink(id)}
                </span>
              ))}
            </li>
          ))}
        </DupGroup>
        <DupGroup icon={CopyCheck} title="Installaties met dezelfde omschrijving bij dezelfde klant" count={pairs.length} unit={["paar", "paren"]} text="Ze verschillen in installatiedatum, interval of onderdelen. Daarom blijven ze apart, elk met eigen werkbonnen en interval.">
          {pairs.map((p) => (
            <li key={p.a + p.b} className="px-4 py-2.5">
              <span className="font-medium">{installationsById.get(p.a)?.description}</span>: {instLink(p.a)} en {instLink(p.b)}.{" "}
              <span className="text-muted-foreground">{p.text}</span>
            </li>
          ))}
        </DupGroup>
      </div>
    </section>
  );
}

function DupGroup({ icon: Icon, title, count, unit, text, open, children }: { icon: typeof Users; title: string; count: number; unit: [string, string]; text: string; open?: boolean; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <details className="group rounded-lg border bg-card shadow-soft" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4">
        <Icon className="size-4 text-muted-foreground" aria-hidden />
        <span className="flex-1">
          <span className="font-medium">{title}</span>
          <span className="ml-2 text-sm text-muted-foreground tabular-nums">{plural(count, unit[0], unit[1])}</span>
          <span className="block text-[13px] text-muted-foreground">{text}</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="max-h-96 divide-y overflow-y-auto border-t text-sm">{children}</ul>
    </details>
  );
}

/** Informatievlak: een link naar de fiche als die er is, anders gewone tekst (met eventueel eigen links). */
function RowArea({ href, children }: { href: string | null; children: React.ReactNode }) {
  const cls = "grid min-w-0 flex-1 gap-x-5 gap-y-2 px-4 py-4 md:grid-cols-[150px_1fr] md:items-center";
  if (!href) return <div className={cls}>{children}</div>;
  return (
    <Link href={href} className={cls + " transition-colors hover:bg-hover focus-visible:outline-offset-[-2px]"}>
      {children}
    </Link>
  );
}

function Group({ kind, title, text, rows, detail }: { kind?: ActionKind; title: string; text: string; rows: Row[]; detail?: (r: Row) => string }) {
  if (rows.length === 0) return null;
  const Icon = kind ? ACTION_ICON[kind] : null;
  return (
    <details className="group rounded-lg border bg-card shadow-soft">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4">
        {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden />}
        <span className="flex-1">
          <span className="font-medium">{title}</span>
          <span className="ml-2 text-sm text-muted-foreground tabular-nums">{plural(rows.length, "installatie", "installaties")}</span>
          <span className="block text-[13px] text-muted-foreground">{text}</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="max-h-80 divide-y overflow-y-auto border-t text-sm">
        {rows.map((r) => (
          <li key={r.inst.id}>
            <Link href={`/installaties/${r.inst.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50">
              <TypeMark type={r.inst.type} iconOnly />
              <span className="min-w-0 flex-1 truncate">
                {r.inst.description} <span className="text-muted-foreground">· {r.inst.id}</span>
              </span>
              <span className="hidden text-xs text-muted-foreground sm:inline">{detail ? detail(r) : customersById.get(r.inst.customerId ?? "")?.name ?? ""}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
