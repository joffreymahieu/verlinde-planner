import { Suspense } from "react";
import { MaintenanceList } from "@/components/maintenance-list";

export default function Page() {
  return (
    <Suspense>
      <MaintenanceList />
    </Suspense>
  );
}
