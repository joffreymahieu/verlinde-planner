"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import Image from "next/image";
import { CalendarDays, ClipboardCheck, FileText, Handshake, LayoutGrid, ListChecks, LogOut, PanelLeftClose, PanelLeftOpen, Receipt, UsersRound } from "lucide-react";
import { useStore } from "@/lib/store";
import { useLastListUrl } from "@/lib/last-list";
import { data } from "@/lib/data";
import { isStalePlanned } from "@/lib/maintenance";
import { longDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageSkeleton } from "@/components/page-skeleton";
import { GlobalSearchProvider, HeaderSearch, SidebarSearch } from "@/components/global-search";
import { sectionOf, useOrigin, useRememberOriginOnClick } from "@/lib/origin";
import { LOGIN_PATH, endDemoSession, loginUrlFor, useDemoSession } from "@/lib/demo-session";

const FUTURE = [
  { label: "Werkbonnen", icon: FileText },
  { label: "Offertes", icon: Handshake },
  { label: "Facturatie", icon: Receipt },
];

type NavLink = { href: string; label: string; icon: typeof LayoutGrid; active: boolean; count?: number | null };

// Ingeklapte zijbalk: onthouden op dit toestel. useSyncExternalStore houdt server en browser in de pas.
const COLLAPSE_KEY = "verlinde:zijbalk-ingeklapt";
const collapseListeners = new Set<() => void>();
function subscribeCollapse(cb: () => void) {
  collapseListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    collapseListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
const readCollapsed = () => localStorage.getItem(COLLAPSE_KEY) === "1";
function setCollapsed(v: boolean) {
  localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
  collapseListeners.forEach((l) => l());
}

/** Eén doorlopende lijst. Modules die nog niet bestaan staan erin in dezelfde vorm, zonder link, hover of knopstijl. */
function SideNav({ links, collapsed }: { links: NavLink[]; collapsed: boolean }) {
  const item = cn("relative flex h-9 items-center gap-3 rounded-md text-[14px]", collapsed ? "justify-center px-0" : "px-3");
  return (
    <ul className="space-y-0.5">
      {links.map((l) => (
        <li key={l.label}>
          <Link
            href={l.href}
            aria-current={l.active ? "page" : undefined}
            title={collapsed ? l.label : undefined}
            className={cn(
              item,
              "transition-colors duration-100",
              l.active ? "bg-sidebar-active font-medium text-white" : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-white",
            )}
          >
            {/* Actieve pagina: een smal rood merkaccent links, zoals de boog in het logo. */}
            {l.active && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-sm bg-brand-red" aria-hidden />}
            <l.icon className="size-[18px] shrink-0" aria-hidden />
            <span className={cn(collapsed && "sr-only")}>{l.label}</span>
            {l.count && !collapsed ? <span className="ml-auto text-xs tabular-nums text-sidebar-muted">{l.count}</span> : null}
          </Link>
        </li>
      ))}
      <li aria-hidden className="mx-3 my-2 border-t border-sidebar-border" />
      {FUTURE.map((f) => (
        <li key={f.label} data-future title={collapsed ? `${f.label} (binnenkort)` : undefined} className={cn(item, "cursor-default text-sidebar-muted")}>
          <f.icon className="size-[18px] shrink-0 opacity-70" aria-hidden />
          <span className={cn(collapsed && "sr-only")}>{f.label}</span>
          <span className={cn("ml-auto text-[11px] text-sidebar-muted", collapsed && "sr-only")}>Binnenkort</span>
        </li>
      ))}
    </ul>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { today } = useStore();
  const listUrl = useLastListUrl();
  const followUp = today ? data.workOrders.filter((w) => isStalePlanned(w, today)).length : null;
  const collapsed = React.useSyncExternalStore(subscribeCollapse, readCollapsed, () => false);
  useRememberOriginOnClick();
  const origin = useOrigin();
  // Op een fiche licht de sectie op waar je vandaan kwam (bv. Klanten), anders Onderhoud.
  const section = path.startsWith("/installaties") ? sectionOf(origin) : null;
  const router = useRouter();
  const session = useDemoSession();
  const loggingOut = React.useRef(false);
  const onLogin = path === LOGIN_PATH;

  // Gesimuleerde login: zonder demo-sessie naar het loginscherm, met de bedoelde pagina als bestemming.
  React.useEffect(() => {
    if (onLogin || session !== false) return;
    router.replace(loggingOut.current ? LOGIN_PATH : loginUrlFor(window.location.pathname + window.location.search));
    loggingOut.current = false;
  }, [onLogin, session, router]);

  function logout() {
    loggingOut.current = true;
    endDemoSession();
  }

  const links: NavLink[] = [
    { href: "/", label: "Overzicht", icon: LayoutGrid, active: path === "/" || section === "/" },
    { href: listUrl, label: "Onderhoud", icon: ListChecks, active: path.startsWith("/onderhoud") || section === "/onderhoud" },
    { href: "/planning", label: "Planning", icon: CalendarDays, active: path.startsWith("/planning") || section === "/planning" },
    { href: "/opvolging", label: "Opvolging", icon: ClipboardCheck, active: path.startsWith("/opvolging") || section === "/opvolging", count: followUp },
    { href: "/klanten", label: "Klanten", icon: UsersRound, active: path.startsWith("/klanten") || section === "/klanten" },
  ];

  if (onLogin) return <>{children}</>;
  // Nog geen (bevestigde) sessie: niets van de app tonen.
  if (session !== true) return <div className="min-h-dvh bg-background" aria-busy="true" />;

  return (
    <GlobalSearchProvider>
      <div className={cn("min-h-dvh lg:grid", collapsed ? "lg:grid-cols-[64px_1fr]" : "lg:grid-cols-[240px_1fr]")}>
        {/* Zijbalk op desktop: nachtblauw, met het witte logo */}
        <aside data-sidebar className={cn("sticky top-0 hidden h-dvh flex-col bg-sidebar py-4 text-sidebar-foreground lg:flex", collapsed ? "px-2" : "px-3")}>
          <Link href="/" className={cn("mb-5 flex h-10 items-center rounded-md", collapsed ? "justify-center" : "px-2")} aria-label="Verlinde Beveiliging, naar het overzicht">
            {collapsed ? (
              <Image src="/brand/verlinde-beeldmerk-wit.svg" alt="" width={28} height={31} priority />
            ) : (
              <Image src="/brand/verlinde-logo-wit.svg" alt="" width={158} height={44} priority />
            )}
          </Link>
          <div className="mb-4">
            <SidebarSearch collapsed={collapsed} />
          </div>
          <nav aria-label="Hoofdmenu">
            <SideNav links={links} collapsed={collapsed} />
          </nav>
          <div className={cn("mt-auto flex items-center gap-2.5 border-t border-sidebar-border pt-3", collapsed ? "flex-col" : "px-1")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] font-semibold text-white" title={collapsed ? "Dirk Verlinde, zaakvoerder" : undefined}>
              DV
            </span>
            {!collapsed && (
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[13px] font-medium text-white">Dirk Verlinde</span>
                <span className="text-xs text-sidebar-muted">Zaakvoerder</span>
              </span>
            )}
            <button
              type="button"
              onClick={logout}
              aria-label="Uitloggen"
              title="Uitloggen"
              className="grid size-8 shrink-0 place-items-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-white"
            >
              <LogOut className="size-[18px]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Zijbalk uitklappen" : "Zijbalk inklappen"}
              aria-pressed={collapsed}
              className="grid size-8 shrink-0 place-items-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-white"
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden /> : <PanelLeftClose className="size-[18px]" aria-hidden />}
            </button>
          </div>
        </aside>

        {/* Bovenbalk op gsm en tablet */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-card px-4 lg:hidden">
          <Link href="/" aria-label="Verlinde Beveiliging, naar het overzicht" className="flex items-center">
            <Image src="/brand/verlinde-logo.svg" alt="" width={137} height={38} priority />
          </Link>
          <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">{today && path !== "/" ? longDate(today) : ""}</span>
          <span className="ml-auto flex items-center gap-2 sm:ml-0">
            <HeaderSearch />
            <button
              type="button"
              onClick={logout}
              aria-label="Uitloggen"
              title="Uitloggen"
              className="grid size-9 place-items-center rounded-md border border-input bg-card text-foreground-2 transition-colors hover:bg-hover"
            >
              <LogOut className="size-[18px]" aria-hidden />
            </button>
          </span>
        </header>

        <main className="min-w-0 pb-24 lg:pb-0">{children}</main>

        {/* Onderbalk op gsm en tablet */}
        <nav aria-label="Hoofdmenu" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              aria-current={l.active ? "page" : undefined}
              className={cn("relative flex flex-col items-center gap-1 py-2.5 text-xs", l.active ? "font-medium text-foreground" : "text-muted-foreground")}
            >
              {l.active && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-sm bg-brand-red" aria-hidden />}
              <l.icon className="size-5" aria-hidden />
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </GlobalSearchProvider>
  );
}

/** Vaste paginabreedte en marges. */
export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-10 lg:py-7", className)}>{children}</div>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] leading-8 font-semibold">{title}</h1>
        {description && <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Laadweergave tijdens het ophalen van de bezoeken op dit toestel: dezelfde vorm als een pagina, zodat er niets verspringt. */
export function Loading() {
  return (
    <Page>
      <PageSkeleton />
    </Page>
  );
}
