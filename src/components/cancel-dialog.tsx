"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Gone } from "@/components/plan-dialog";
import { TypeMark } from "@/components/badges";
import { useUi } from "@/components/ui-provider";
import { installationsById, personName } from "@/lib/data";
import { longDate } from "@/lib/format";
import { useStore } from "@/lib/store";

export interface CancelTarget {
  visitId: string;
  /** Vanuit welke fiche er geannuleerd wordt. Bij een gebundeld bezoek kan je dan alleen die installatie eruit halen. */
  installationId?: string;
  key: number;
}

export function CancelDialog({ target, onClose }: { target: CancelTarget; onClose: () => void }) {
  const { visits, removeVisit, removeInstallationFromVisit, restoreVisit } = useStore();
  const { toast } = useUi();
  const [visit] = React.useState(() => visits.find((v) => v.id === target.visitId));
  if (!visit) return <Gone onClose={onClose} what="Dit bezoek bestaat niet meer of is al geannuleerd." />;

  const bundled = visit.installationIds.length > 1;
  const focus = target.installationId && visit.installationIds.includes(target.installationId) ? target.installationId : null;
  const focusInst = focus ? installationsById.get(focus) : undefined;
  const when = `${longDate(visit.date)}, ${visit.from}–${visit.to}, ${personName(visit.resource)}`;

  function cancelOne() {
    removeInstallationFromVisit(visit!.id, focus!);
    toast({
      title: `${focusInst?.description ?? focus} uit het bezoek gehaald`,
      body: `Het bezoek van ${when} blijft staan voor de andere installaties.`,
      undo: () => restoreVisit(visit!),
    });
    onClose();
  }
  function cancelAll() {
    removeVisit(visit!.id);
    toast({
      title: "Bezoek geannuleerd",
      body: when,
      undo: () => restoreVisit(visit!),
    });
    onClose();
  }

  return (
    <div data-size="md" className="contents">
        <DialogHeader>
          <DialogTitle>{bundled && focus ? "Wat wil je annuleren?" : "Bezoek annuleren?"}</DialogTitle>
          <DialogDescription>{when}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          {bundled && <p>Dit bezoek omvat {visit.installationIds.length} installaties:</p>}
          <ul className="divide-y rounded-lg border">
            {visit.installationIds.map((id) => {
              const i = installationsById.get(id);
              return (
                <li key={id} className="flex items-center gap-3 px-3 py-2.5">
                  {i && <TypeMark type={i.type} iconOnly />}
                  <span className="min-w-0 flex-1 truncate">
                    {i?.description ?? id} <span className="text-muted-foreground">· {id}</span>
                  </span>
                  {id === focus && bundled && <span className="text-xs text-muted-foreground">deze fiche</span>}
                </li>
              );
            })}
          </ul>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Niets annuleren
          </Button>
          {bundled && focus ? (
            <>
              <Button variant="outline" className="text-overdue hover:text-overdue" onClick={cancelAll}>
                Hele bezoek annuleren
              </Button>
              <Button onClick={cancelOne}>Alleen {focus} eruit halen</Button>
            </>
          ) : (
            <Button variant="destructive" onClick={cancelAll}>
              {bundled ? "Hele bezoek annuleren" : "Bezoek annuleren"}
            </Button>
          )}
        </DialogFooter>
    </div>
  );
}
