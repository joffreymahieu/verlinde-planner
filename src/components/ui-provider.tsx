"use client";
// Eén plek voor de planningsdialoog, het annuleren en de meldingen.
// Zo blijft een bevestiging zichtbaar, ook als de rij waaruit je plande uit een gefilterde lijst verdwijnt.
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Info, X } from "lucide-react";
import { PlanDialog, type PlanTarget } from "@/components/plan-dialog";
import { CancelDialog, type CancelTarget } from "@/components/cancel-dialog";
import { InstallPicker } from "@/components/install-picker";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface Toast {
  id: number;
  title: string;
  body?: string;
  href?: { label: string; to: string };
  undo?: () => void;
  /** info: iets om op te volgen of niets gebeurd; ok (standaard): gelukt. */
  tone?: "ok" | "info";
}

interface Ui {
  openPicker: () => void;
  openPlan: (installationId: string, workOrderId?: string) => void;
  editVisit: (visitId: string) => void;
  cancelVisit: (visitId: string, installationId?: string) => void;
  toast: (t: Omit<Toast, "id">) => void;
}

type Active =
  | { kind: "picker"; key: number }
  | { kind: "plan"; key: number; target: PlanTarget }
  | { kind: "cancel"; key: number; target: CancelTarget };

const Ctx = React.createContext<Ui | null>(null);

export function UiProvider({ children }: { children: React.ReactNode }) {
  // Eén venster voor zoeken, inplannen, wijzigen en annuleren. Gaat de gebruiker van het ene naar het andere
  // (zoeken → inplannen, wijzigen → annuleren), dan wisselt alleen de inhoud. Er sluit geen venster terwijl
  // een ander opent, dus de focus en het sluitgedrag van het oude venster kunnen het nieuwe niet meer storen.
  const [active, setActive] = React.useState<Active | null>(null);
  // Wie opende het venster? Daar gaat de focus naartoe bij sluiten, ook na een wissel van inhoud.
  const opener = React.useRef<HTMLElement | null>(null);
  const show = React.useCallback((next: Active) => {
    const el = document.activeElement;
    // Een wissel binnen het venster (zoeken → inplannen, wijzigen → annuleren) houdt de oorspronkelijke opener.
    if (el instanceof HTMLElement && !el.closest("[role=dialog]")) opener.current = el;
    setActive(next);
  }, []);
  const close = React.useCallback(() => setActive(null), []);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const opened = React.useRef<string | null>(null);
  const activeKey = active ? `${active.kind}-${active.key}` : null;
  React.useEffect(() => {
    // Bij een wissel binnen het open venster: focus naar het venster zelf, zodat ze niet verloren gaat
    // met de knop die net verdween (en er op gsm geen toetsenbord opspringt).
    if (activeKey && opened.current) contentRef.current?.focus({ preventScroll: true });
    if (activeKey) contentRef.current?.scrollTo({ top: 0 });
    opened.current = activeKey;
  }, [activeKey]);
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const nextId = React.useRef(1);

  const dismiss = React.useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = React.useCallback(
    (t: Omit<Toast, "id">) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      window.setTimeout(() => dismiss(id), t.tone === "info" ? 14000 : 9000);
    },
    [dismiss],
  );

  const ui = React.useMemo<Ui>(
    () => ({
      openPicker: () => show({ kind: "picker", key: Date.now() }),
      openPlan: (installationId, workOrderId) => { const key = Date.now(); show({ kind: "plan", key, target: { mode: "create", installationId, key, workOrderId } }); },
      editVisit: (visitId) => { const key = Date.now(); show({ kind: "plan", key, target: { mode: "edit", visitId, key } }); },
      cancelVisit: (visitId, installationId) => { const key = Date.now(); show({ kind: "cancel", key, target: { visitId, installationId, key } }); },
      toast,
    }),
    [toast, show],
  );

  return (
    <Ctx.Provider value={ui}>
      {children}
      <Dialog open={!!active} onOpenChange={(o) => !o && close()}>
        {active && (
          <DialogContent
            ref={contentRef}
            data-dialog-kind={active.kind}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              const el = opener.current;
              if (el?.isConnected) el.focus({ preventScroll: true });
            }}
            className={cn(
              active.kind === "picker" && "gap-3 sm:top-[18%] sm:max-w-xl sm:translate-y-0",
              active.kind === "cancel" && "sm:max-w-md",
              "sm:has-[[data-size=md]]:max-w-md",
            )}
          >
            {active.kind === "picker" && <InstallPicker key={active.key} />}
            {active.kind === "plan" && <PlanDialog key={active.key} target={active.target} onClose={close} />}
            {active.kind === "cancel" && <CancelDialog key={active.key} target={active.target} onClose={close} />}
          </DialogContent>
        )}
      </Dialog>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-20 z-[60] flex flex-col items-end gap-2 lg:inset-x-auto lg:right-6 lg:bottom-6"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm animate-[toast-in_180ms_ease-out] items-start gap-3 rounded-lg border bg-card p-4 shadow-lift"
          >
            {t.tone === "info" ? (
              <Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{t.title}</div>
              {t.body && <div className="mt-0.5 text-[13px] text-muted-foreground">{t.body}</div>}
              {(t.href || t.undo) && (
                <div className="mt-2 flex gap-4 text-[13px] font-medium">
                  {t.href && (
                    <Link href={t.href.to} className="text-primary hover:underline" onClick={() => dismiss(t.id)}>
                      {t.href.label}
                    </Link>
                  )}
                  {t.undo && (
                    <button
                      type="button"
                      className={cn("text-primary hover:underline")}
                      onClick={() => {
                        t.undo!();
                        dismiss(t.id);
                      }}
                    >
                      Ongedaan maken
                    </button>
                  )}
                </div>
              )}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="rounded p-0.5 text-muted-foreground hover:bg-muted" aria-label="Melding sluiten">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useUi(): Ui {
  const ui = React.useContext(Ctx);
  if (!ui) throw new Error("useUi buiten UiProvider");
  return ui;
}
