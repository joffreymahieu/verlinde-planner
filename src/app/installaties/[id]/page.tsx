import { Suspense } from "react";
import { InstallationDetail } from "@/components/installation-detail";
import { PageSkeleton } from "@/components/page-skeleton";
import { data } from "@/lib/data";

// Alle fiches worden vooraf als statische pagina gebouwd.
export function generateStaticParams() {
  return data.installations.map((i) => ({ id: i.id }));
}

// De parameter wordt binnen een Suspense-grens gelezen, zodat Next.js de
// navigatie meteen kan tonen (zie README, navigatieonderzoek v7).
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InstallationDetail id={id} />;
}
