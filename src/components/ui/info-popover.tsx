"use client";
import * as React from "react";
import { Popover } from "radix-ui";
import { Info } from "lucide-react";

/** Klein i-icoon met uitleg in een popover. Werkt met klik, tik en toetsenbord (Enter, Escape). */
export function InfoPopover({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        title={label}
        className="-m-1 inline-grid size-6 place-items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground data-[state=open]:text-foreground"
      >
        <Info className="size-3.5" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-[min(22rem,calc(100vw-24px))] rounded-lg border bg-card p-4 text-[13px] leading-5 text-foreground-2 shadow-lift outline-none data-[state=open]:animate-[popover-in_120ms_ease-out]"
        >
          <p className="mb-1.5 text-sm font-medium text-foreground">{label}</p>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
