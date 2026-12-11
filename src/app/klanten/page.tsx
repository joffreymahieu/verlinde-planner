import { Suspense } from "react";
import { CustomerList } from "@/components/customers";

export default function Page() {
  return (
    <Suspense>
      <CustomerList />
    </Suspense>
  );
}
