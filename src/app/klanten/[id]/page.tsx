import { Suspense } from "react";
import { CustomerDetail } from "@/components/customers";
import { PageSkeleton } from "@/components/page-skeleton";
import { data } from "@/lib/data";

export function generateStaticParams() {
  return data.customers.map((c) => ({ id: c.id }));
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
  return <CustomerDetail id={id} />;
}
