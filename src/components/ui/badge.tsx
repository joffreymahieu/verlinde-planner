import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Statusindicatoren zijn geen pillen: een bolletje of icoon met tekst. Alleen de algemene varianten hebben een vlak.
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "rounded-sm bg-primary px-1.5 py-px text-xs text-primary-foreground",
        secondary: "rounded-sm bg-secondary px-1.5 py-px text-xs text-secondary-foreground",
        outline: "rounded-sm border border-border px-1.5 py-px text-xs text-muted-foreground",
        "te-laat": "text-danger",
        binnenkort: "text-warning",
        onbekend: "text-foreground-2",
        "op-vraag": "text-muted-foreground",
        "in-orde": "text-success",
        planned: "text-info",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
