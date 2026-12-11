import { Suspense } from "react";
import { WeekPlanning } from "@/components/week-planning";

export default function Page() {
  return (
    <Suspense>
      <WeekPlanning />
    </Suspense>
  );
}
