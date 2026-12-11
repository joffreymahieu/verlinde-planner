"use client";
// Klanten: wat er vandaag al gekend is (naam, adres, toegang, installaties en bezoeken). Alleen lezen in dit prototype.
import * as React from "react";
import Link from "next/link";
import { notFound, usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarCheck, CopyCheck, Info, KeyRound, ListFilter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { StatusBadge, TypeMark } from "@/components/badges";
import { InstallationRow } from "@/components/installation-row";
import { MapLink } from "@/components/map-link";
import { Loading, Page, PageHeader } from "@/components/app-shell";
import { customersById, data, installationName, installationsById, personName, relatedByCustomer, siblingsById } from "@/lib/data";
import { addressOf } from "@/lib/duplicates";
import { TYPE_LABEL, needsPlanning, toestandRank, type Toestand } from "@/lib/maintenance";
import { longDate, plural } from "@/lib/format";
import { useStore } from "@/lib/store";
import { rememberCustomerList, useLastCustomerListUrl } from "@/lib/last-list";
import { useAssessments, type Row } from "@/lib/use-assessments";


function byCustomer(rows: Row[]) {
  const m = new Map<string, Row[]>();
  for (const r of rows) if (r.inst.customerId) m.set(r.inst.customerId, [...(m.get(r.inst.customerId) ?? []), r]);
  return m;
}

export function CustomerList() {
  const { ready } = useStore();
  const rows = useAssessments();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Filters in de URL, zoals bij Onderhoud: "terug" vanuit een klant brengt je naar dezelfde gefilterde lijst.
  const q = params.get("q") ?? "";
  const type = params.get("type") ?? "";
  const [draft, setDraft] = React.useState({ text: q, source: q });
  if (draft.source !== q) setDraft({ text: q, source: q });
  const grouped = React.useMemo(() => byCustomer(rows), [rows]);
  const query = params.toString();
  React.useEffect(() => {
    rememberCustomerList(query ? `${pathname}?${query}` : pathname);
  }, [pathname, query]);
  if (!ready) return <Loading />;

  function setParams(patch: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  const needle = q.trim().toLowerCase();
  const list = data.customers
    .filter((c) => grouped.has(c.id))
    .filter((c) => !type || grouped.get(c.id)!.some((r) => r.inst.type === type))
    .filter((c) => !needle || needle.split(/\s+/).every((p) => [c.id, c.name, c.street, c.postcode, c.city].join(" ").toLowerCase().includes(p)))
    .map((c) => {
      const mine = grouped.get(c.id)!;
      const worst: Toestand = mine.map((r) => r.a.toestand).sort((x, y) => toestandRank(x) - toestandRank(y))[0] ?? "in-orde";
      const todo = mine.filter((r) => needsPlanning(r.a)).length;
      const dup = relatedByCustomer.get(c.id)?.some((x) => x.kind === "same-address") ?? false;
      return { c, mine, worst, todo, dup };
    })
    .sort((a, b) => Number(b.todo > 0) - Number(a.todo > 0) || toestandRank(a.worst) - toestandRank(b.worst) || a.c.name.localeCompare(b.c.name));

  return (
    <Page>
      <PageHeader title="Klanten" description="Wie heeft welke installatie, en waar staat het onderhoud. Klanten met onderhoud dat nog ingepland moet worden, staan bovenaan." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-80">
          <ListFilter className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            placeholder="Filter deze lijst: naam, straat, gemeente"
            aria-label="Klantenlijst filteren"
            className="pl-9"
            value={draft.text}
            onChange={(e) => {
              setDraft({ text: e.target.value, source: q });
              setParams({ q: e.target.value });
            }}
          />
        </div>
        <NativeSelect value={type} onChange={(e) => setParams({ type: e.target.value })} aria-label="Type installatie" className="flex-1 sm:flex-none">
          <option value="">Alle types</option>
          {Object.entries(TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </NativeSelect>
        <span className="ml-auto text-[13px] text-muted-foreground" aria-live="polite">
          {plural(list.length, "klant", "klanten")}
        </span>
      </div>
      {list.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-card px-6 py-12 text-center">
          <p className="font-medium">Geen klanten met deze filters</p>
          <p className="mt-1 text-sm text-muted-foreground">{q ? <>Niets gevonden voor &ldquo;{q}&rdquo;. </> : null}Pas de filters aan of wis ze.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => router.replace(pathname, { scroll: false })}>
            Filters wissen
          </Button>
        </div>
      ) : (
      <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card shadow-soft">
        {list.map(({ c, mine, worst, todo, dup }) => (
          <li key={c.id}>
            <Link
              href={`/klanten/${c.id}`}
              className="grid gap-x-4 gap-y-1 px-4 py-3.5 transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-offset-[-2px] sm:grid-cols-[minmax(0,1fr)_auto_150px] sm:items-center"
            >
              <div className="min-w-0">
                <div className="truncate text-[16px] font-semibold">{c.name}</div>
                <div className="truncate text-sm text-foreground-2">
                  {c.street}, {c.postcode} {c.city}
                  {dup && <span className="ml-2 text-[13px] text-muted-foreground">· mogelijk dubbele klantfiche</span>}
                </div>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {[...new Set(mine.map((r) => r.inst.type))].map((t) => (
                  <TypeMark key={t} type={t} iconOnly />
                ))}
                {plural(mine.length, "installatie", "installaties")}
              </div>
              <div className="flex items-center gap-2 sm:justify-end">
                {todo > 0 && <span className="text-[13px] text-muted-foreground tabular-nums">{todo} te plannen</span>}
                <StatusBadge toestand={worst} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      )}
    </Page>
  );
}

export function CustomerDetail({ id }: { id: string }) {
  const { ready, today, visits } = useStore();
  const rows = useAssessments();
  const backUrl = useLastCustomerListUrl();
  const c = customersById.get(id);
  if (!c) notFound();
  if (!ready) return <Loading />;

  const mine = rows.filter((r) => r.inst.customerId === id);
  const related = relatedByCustomer.get(id) ?? [];
  const count = (cid: string) => data.installations.filter((i) => i.customerId === cid).length;
  // Paren met dezelfde omschrijving, één keer per paar.
  const pairs = mine.flatMap((r) => (siblingsById.get(r.inst.id) ?? []).filter((s) => s.inst.id > r.inst.id).map((s) => ({ a: r.inst, s })));
  const ids = new Set(mine.map((r) => r.inst.id));
  const coming = visits.filter((v) => v.date >= today && v.installationIds.some((x) => ids.has(x))).sort((a, b) => (a.date + a.from).localeCompare(b.date + b.from));

  return (
    <Page>
      <Link href={backUrl} className="mb-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Terug naar klanten
      </Link>
      <div className="mb-8">
        <div className="text-[13px] text-muted-foreground">{c.kind}</div>
        <h1 className="mt-1 text-[22px] leading-8 font-semibold">{c.name}</h1>
        <p className="mt-1.5 text-[15px]">
          <MapLink address={addressOf(c)} />
        </p>
        <div className="mt-3 space-y-1.5 text-sm">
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
      </div>

      {related.length > 0 && (
        <section aria-labelledby="verwant" className="mb-8">
          <h2 id="verwant" className="mb-1 text-base font-semibold">
            Mogelijk dezelfde klant
          </h2>
          <p className="mb-3 max-w-2xl text-sm text-muted-foreground">
            Andere klantfiches met dezelfde naam{c.dataQualityNote ? ` (notitie op deze fiche: "${c.dataQualityNote}")` : ""}. Ze zijn niet samengevoegd: kijk na of het om dezelfde klant gaat.
          </p>
          <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card shadow-soft">
            {related.map(({ customer: o, kind }) => (
              <li key={o.id}>
                <Link
                  href={`/klanten/${o.id}`}
                  className="grid gap-x-4 gap-y-1 px-4 py-3 text-sm transition-colors hover:bg-hover focus-visible:outline-offset-[-2px] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                >
                  <span className="min-w-0">
                    <span className="font-semibold">{o.name}</span>
                    <span className="text-muted-foreground"> · {o.id}</span>
                    <span className="block truncate text-foreground-2">{addressOf(o)}</span>
                  </span>
                  <span className="text-[13px] text-muted-foreground">
                    {kind === "same-address" ? "Zelfde adres: mogelijk twee keer aangemaakt" : "Ander adres: andere vestiging of andere klant"}
                    {", "}
                    {plural(count(o.id), "installatie", "installaties")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {coming.length > 0 && (
        <section aria-labelledby="komend" className="mb-8">
          <h2 id="komend" className="mb-3 text-base font-semibold">
            Komende bezoeken
          </h2>
          <ul className="space-y-2">
            {coming.map((v) => (
              <li key={v.id} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm shadow-soft">
                <CalendarCheck className="size-5 text-planned" aria-hidden />
                <span className="font-semibold">
                  {longDate(v.date, true)}, {v.from}–{v.to}
                </span>
                <span className="text-muted-foreground">
                  {personName(v.resource)}, {v.installationIds.map((x) => { const i = installationsById.get(x); return i ? installationName(i) : x; }).join(" en ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="installaties">
        <h2 id="installaties" className="mb-3 text-base font-semibold">
          {plural(mine.length, "installatie", "installaties")}
        </h2>
        {mine.length === 0 && <p className="rounded-lg border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">Nog geen installaties gekend bij deze klant.</p>}
        <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card shadow-soft empty:hidden">
          {mine.map((r) => (
            <InstallationRow key={r.inst.id} r={r} />
          ))}
        </ul>
        {pairs.length > 0 && (
          <div className="mt-4 rounded-lg border bg-card/70 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <CopyCheck className="size-4 text-muted-foreground" aria-hidden /> Installaties met dezelfde omschrijving
            </p>
            <p className="mt-1 text-muted-foreground">
              Ze verschillen in installatiedatum, interval of onderdelen, dus we houden ze apart. Elk houdt zijn eigen werkbonnen en interval.
            </p>
            <ul className="mt-2 space-y-1.5">
              {pairs.map(({ a, s }) => (
                <li key={a.id + s.inst.id}>
                  <Link href={`/installaties/${a.id}`} className="text-primary underline-offset-2 hover:underline">fiche {a.id}</Link> en{" "}
                  <Link href={`/installaties/${s.inst.id}`} className="text-primary underline-offset-2 hover:underline">fiche {s.inst.id}</Link>: verschillen in {s.differences.join(", ") || "niets"}.{" "}
                  <span className="text-muted-foreground">{s.hintText ?? "De historiek zegt niet of het een tweede systeem, een uitbreiding of een vervanging is."}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </Page>
  );
}
