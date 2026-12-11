import { Page } from "@/components/app-shell";
import { PageSkeleton } from "@/components/page-skeleton";

// Laadweergave tijdens een navigatie die nog op de server wacht.
export default function Loading() {
  return (
    <Page>
      <PageSkeleton />
    </Page>
  );
}
