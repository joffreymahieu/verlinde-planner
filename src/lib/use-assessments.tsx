"use client";
// Berekent één keer per wijziging de status van alle installaties en deelt die met alle schermen.
import * as React from "react";
import { data, workOrdersByInstallation } from "./data";
import { assess, compareUrgency, type Assessment } from "./maintenance";
import { useStore } from "./store";
import type { Installation } from "./types";

export interface Row {
  inst: Installation;
  a: Assessment;
}

const Ctx = React.createContext<Row[]>([]);

export function AssessmentsProvider({ children }: { children: React.ReactNode }) {
  const { today, visits, ready } = useStore();
  const rows = React.useMemo(() => {
    if (!ready) return [];
    return data.installations
      .map((inst) => ({ inst, a: assess(inst, workOrdersByInstallation.get(inst.id) ?? [], visits, today) }))
      .sort(compareUrgency);
  }, [today, visits, ready]);
  return <Ctx.Provider value={rows}>{children}</Ctx.Provider>;
}

export function useAssessments(): Row[] {
  return React.useContext(Ctx);
}
