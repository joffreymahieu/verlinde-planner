"use client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck, CopyCheck, Info, KeyRound, PencilLine, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StateBadges, TypeMark } from "@/components/badges";
import { MapLink } from "@/components/map-link";
import { ACTION_ICON, PlanAction } from "@/components/maintenance-bits";
import { useUi } from "@/components/ui-provider";
import { Loading, Page } from "@/components/app-shell";
import { customersById, installationName, installationsById, personName, siblingsById, workOrdersByInstallation } from "@/lib/data";
import { formatDate, intervalLabel, workOrderState } from "@/lib/maintenance";
import { longDate } from "@/lib/format";
import { useLastListUrl } from "@/lib/last-list";
import { useOrigin } from "@/lib/origin";
import { InfoPopover } from "@/components/ui/info-popover";
import { useStore } from "@/lib/store";
import { useAssessments } from "@/lib/use-assessments";
import { cn } from "@/lib/utils";


export function InstallationDetail({ id }: { id: string }) {
  const { ready, today, visits } = useStore();
  const { editVisit, cancelVisit } = useUi();
  const rows = useAssessments();
  const listUrl = useLastListUrl();
  const origin = useOrigin();
  const inst = installationsById.get(id);
  if (!inst) notFound();
  if (!ready) return <Loading />;

  const row = rows.find((r) => r.inst.id === id)!;
  const a = row.a;
  const c = inst.customerId ? customersById.get(inst.customerId) : undefined;
  const wos = workOrdersByInstallation.get(id) ?? [];
  const myVisits = visits.filter((v) => v.installationIds.includes(id)).sort((x, y) => x.date.localeCompare(y.date));
  const responsible = inst.responsible ? personName(inst.responsible) : null;
  const siblings = siblingsById.get(id) ?? [];
  const customerAddress = c ? `${c.street}, ${c.postcode} ${c.city}` : null;
  // Installatieadres (pand) alleen tonen als het ingevuld is en afwijkt van het klantadres. In de huidige export is het overal gelijk.
  const ownSite = inst.site && (!customerAddress || norm(inst.site) !== norm(customerAddress)) ? inst.site : null;
  const back = backLink(origin, listUrl);

  return (
    <Page>
      <Link href={back.href} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {back.label}
      </Link>

      {/* Kop */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <TypeMark type={inst.type} />
            <StateBadges a={a} />
            <span className="text-xs text-muted-foreground">Fiche {inst.id}</span>
          </div>
          <h1 className="mt-2 text-[22px] leading-8 font-semibold">{inst.description}</h1>
          {ownSite && (
            <p className="mt-1.5 text-sm">
              <span className="text-muted-foreground">Installatieadres: </span>
              <MapLink address={ownSite} />
            </p>
          )}
          {!c && <p className="mt-1.5 text-sm text-muted-foreground">Geen klant en geen adres gekoppeld</p>}
        </div>
        <PlanAction r={row} size="default" label="Onderhoud inplannen" />
      </div>

      {/* Wat moet er nog gebeuren */}
      {a.actions.length > 0 && (
        <section aria-labelledby="acties" className="mb-8 overflow-hidden rounded-lg border bg-card shadow-soft">
          <h2 id="acties" className="border-b bg-subtle px-4 py-3 text-sm font-medium">
            Om op te volgen
          </h2>
          <ul className="divide-y">
            {a.actions.map((x) => {
              const Icon = ACTION_ICON[x.kind];
              return (
                <li key={x.kind} className="flex gap-3 px-4 py-3 text-sm">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", x.blocking ? "text-foreground" : "text-muted-foreground")} aria-hidden />
                  <div>
                    <div className="font-medium">{x.label}</div>
                    <p className="text-[13px] text-muted-foreground">{x.detail}</p>
                    {x.kind === "werkbon-bekijken" && (
                      <div className="mt-1 flex flex-wrap gap-3 text-[13px]">
                        {a.openWorkOrders.map((w) => (
                          <a key={w.id} href={`#${w.id}`} className="text-primary hover:underline">
                            {w.id} bekijken
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0 space-y-8">
          {/* Termijn */}
          <section aria-labelledby="termijn">
            <h2 id="termijn" className={H2}>
              Onderhoud
            </h2>
            <dl className="grid grid-cols-2 overflow-hidden rounded-lg border bg-card shadow-soft xl:grid-cols-4">
              <Fact
                label="Volgend onderhoud"
                info={
                  <InfoPopover label="Hoe is dit berekend?">
                    <ul className="list-disc space-y-1 pl-4">
                      {a.explanation.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  </InfoPopover>
                }
              >
                <span className={cn("tabular-nums", a.toestand === "te-laat" && "text-overdue", a.toestand === "binnenkort" && "text-soon")}>
                  {a.toestand === "op-vraag" ? "Op vraag" : a.dueBasis === "historiek-start" ? `ten laatste ${formatDate(a.dueDate)}` : formatDate(a.dueDate)}
                </span>
                {a.certainty === "geschat" && a.dueDate && <span className="block text-[13px] font-normal text-muted-foreground">Geschatte onderhoudsdatum</span>}
              </Fact>
              <Fact label="Laatste onderhoud">
                {a.lastDone ? (
                  <>
                    <span className="tabular-nums">{formatDate(a.lastDone.date)}</span>
                    <span className="block text-[13px] font-normal text-muted-foreground">{a.lastDone.id}</span>
                  </>
                ) : (
                  <span className="text-[15px] font-normal text-muted-foreground">Niet geregistreerd sinds 01/2023</span>
                )}
              </Fact>
              <Fact label="Onderhoudsinterval">
                {a.toestand === "op-vraag" ? "Op vraag van de klant" : a.interval.months ? intervalLabel(a.interval.months) : <span className="font-normal text-muted-foreground">Nog niet ingevuld</span>}
              </Fact>
              <Fact label="Geïnstalleerd">
                {inst.installedOn ? <span className="tabular-nums">{formatDate(inst.installedOn)}</span> : <span className="font-normal text-muted-foreground">Onbekend</span>}
              </Fact>
            </dl>
          </section>

          {/* Bezoeken uit deze app */}
          {myVisits.length > 0 && (
            <section aria-labelledby="bezoeken">
              <h2 id="bezoeken" className={H2}>
                Ingepland
              </h2>
              <ul className="divide-y overflow-hidden rounded-lg border bg-card shadow-soft">
                {myVisits.map((v) => {
                  const past = v.date < today;
                  const others = v.installationIds.filter((x) => x !== id);
                  return (
                    <li key={v.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center">
                      <CalendarCheck className={cn("hidden size-5 shrink-0 sm:block", past ? "text-muted-foreground" : "text-planned")} aria-hidden />
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="font-medium">
                          {longDate(v.date, true)}, {v.from}–{v.to}
                        </div>
                        <div className="text-[13px] text-muted-foreground">
                          {personName(v.resource)}
                          {v.workOrders?.[id] ? `, op werkbon ${v.workOrders[id]}` : ", nieuwe werkbon"}
                          {others.length > 0 && <>, samen met {others.map((o) => { const x = installationsById.get(o); return x ? installationName(x) : o; }).join(" en ")}</>}
                        </div>
                        {past && <div className="mt-1 text-[13px] text-soon">Datum voorbij, nog niet geregistreerd als uitgevoerd.</div>}
                        {v.overlapAccepted && !past && <div className="mt-1 text-[13px] text-muted-foreground">Bewust ingepland ondanks een overlap.</div>}
                      </div>
                      <div className="flex gap-1">
                        {!past && (
                          <Button size="sm" variant="ghost" onClick={() => editVisit(v.id)}>
                            <PencilLine /> Wijzigen
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="text-overdue hover:text-overdue" onClick={() => cancelVisit(v.id, id)}>
                          <X /> {past ? "Verwijderen" : "Annuleren"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Historiek */}
          <section aria-labelledby="historiek">
            <h2 id="historiek" className={H2}>
              Werkbonnen
            </h2>
            {wos.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">Geen werkbonnen geregistreerd sinds januari 2023.</div>
            ) : (
              <ol className="divide-y overflow-hidden rounded-lg border bg-card shadow-soft">
                {wos.map((w) => {
                  const st = workOrderState(w, today);
                  return (
                    <li key={w.id} id={w.id} className="grid scroll-mt-24 gap-x-4 gap-y-1 px-4 py-3.5 text-sm target:bg-warning-soft sm:grid-cols-[96px_1fr_auto]">
                      <span className="tabular-nums text-muted-foreground">{formatDate(w.date)}</span>
                      <div className="min-w-0">
                        <div className="font-medium">
                          {w.description} <span className="font-normal text-muted-foreground">· {w.id}</span>
                        </div>
                        <div className="text-[13px] text-muted-foreground">
                          {w.kind}
                          {w.planned.length > 0 && `, ${[...new Set(w.planned.map((s) => personName(s.resource)))].join(", ")}`}
                        </div>
                        {w.officeMemo && <div className="text-[13px] text-muted-foreground">Memo kantoor: {w.officeMemo}</div>}
                      </div>
                      <span className="self-start text-xs whitespace-nowrap sm:justify-self-end sm:text-right">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5",
                            st.label === "Open" ? "font-medium text-foreground" : st.label === "Gepland" ? "font-medium text-info" : "text-muted-foreground",
                          )}
                        >
                          {st.label}
                        </span>
                        {st.admin && <span className="mt-0.5 block text-muted-foreground">{st.admin}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Klant en bronvelden */}
        <aside className="min-w-0 space-y-8">
          <section aria-labelledby="klant">
            <h2 id="klant" className={H2}>
              Klant
            </h2>
            <div className="rounded-lg border bg-card p-5 shadow-soft">
            {c ? (
              <div className="space-y-3 text-sm">
                <div>
                  <Link href={`/klanten/${c.id}`} className="font-semibold text-foreground underline-offset-[3px] hover:underline">{c.name}</Link>
                  <div className="mt-1">
                    <MapLink address={customerAddress!} />
                  </div>
                </div>
                {c.accessNote && (
                  <p className="flex items-start gap-2 text-warning">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {c.accessNote}
                  </p>
                )}
                {c.restrictedInfoInBuildDesk && (
                  <p className="flex items-start gap-2 text-muted-foreground">
                    <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden /> Voor deze klant zijn toegangscodes nodig.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nog geen klant gekoppeld, dus ook geen adres. Zonder adres kan dit niet ingepland worden.</p>
            )}
            <div className="mt-4 flex items-center gap-2 border-t pt-4 text-sm">
              <UserRound className="size-4 text-muted-foreground" aria-hidden />
              {responsible ? <>Verantwoordelijke: {responsible}</> : <span className="text-muted-foreground">Geen verantwoordelijke ingevuld</span>}
            </div>
            {inst.note && <p className="mt-2 text-[13px] text-muted-foreground">Notitie: {inst.note}</p>}
            </div>
          </section>

          {siblings.length > 0 && (
            <section aria-labelledby="gelijk">
              <h2 id="gelijk" className={H2}>
                Zelfde omschrijving
              </h2>
              <div className="space-y-3 rounded-lg border bg-card p-5 text-sm shadow-soft">
                {siblings.map((s) => (
                  <div key={s.inst.id}>
                    <Link href={`/installaties/${s.inst.id}`} className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-[3px] hover:underline">
                      <CopyCheck className="size-4" aria-hidden /> {installationName(s.inst)}
                    </Link>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      Verschilt in {s.differences.join(", ") || "niets"}, dus apart gehouden met eigen werkbonnen en interval.{" "}
                      {s.hintText ?? "Of het een tweede systeem, een uitbreiding of een vervanging is, blijkt niet uit de historiek."}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}


          {inst.components.length > 0 && (
            <section aria-labelledby="onderdelen">
              <h2 id="onderdelen" className={H2}>
                Onderdelen
              </h2>
              <ul className="space-y-1 rounded-lg border bg-card p-5 text-[13px] shadow-soft">
                {inst.components.map((cp, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-6 shrink-0 text-right tabular-nums text-muted-foreground">{cp.qty}×</span>
                    <span>
                      {cp.description}
                      {cp.location && <span className="text-muted-foreground">, {cp.location}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </Page>
  );
}

/** Eén kopstijl voor beide kolommen, zodat de blokken links en rechts op dezelfde hoogte beginnen. */
const H2 = "mb-2.5 text-base leading-6 font-semibold";

function norm(s: string) {
  return s.toLowerCase().replace(/[\s,]+/g, " ").trim();
}

/** Terug naar waar je de fiche opende; zonder herkomst naar de onderhoudslijst. */
function backLink(origin: string | null, listUrl: string): { href: string; label: string } {
  if (!origin) return { href: listUrl, label: "Terug naar onderhoud" };
  const klant = origin.match(/^\/klanten\/([^/?]+)/);
  if (klant) return { href: origin, label: `Terug naar ${customersById.get(decodeURIComponent(klant[1]))?.name ?? "klant"}` };
  const labels: [string, string][] = [["/onderhoud", "onderhoud"], ["/planning", "planning"], ["/opvolging", "opvolging"], ["/klanten", "klanten"]];
  const hit = labels.find(([p]) => origin.startsWith(p));
  return { href: origin, label: `Terug naar ${hit ? hit[1] : "overzicht"}` };
}

function Fact({ label, children, info }: { label: string; children: React.ReactNode; info?: React.ReactNode }) {
  return (
    <div className={cn("border-b px-4 py-3.5 [&:nth-child(odd)]:border-r [&:nth-last-child(-n+2)]:border-b-0 xl:border-r xl:border-b-0 xl:last:border-r-0")}>
      <dt className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {label}
        {info}
      </dt>
      <dd className="mt-1 text-[17px] font-semibold">{children}</dd>
    </div>
  );
}
