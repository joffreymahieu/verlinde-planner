import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

/** Adres als link naar de kaart. Opent in een nieuw tabblad; op gsm kiest het toestel de kaartapp. */
export function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function MapLink({ address, className, label }: { address: string; className?: string; label?: string }) {
  return (
    <a
      href={mapsUrl(address)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("group/map inline-flex items-start gap-1.5 text-foreground-2 hover:text-primary", className)}
      title="Open in Google Maps"
    >
      <span className="flex h-lh shrink-0 items-center" aria-hidden><MapPin className="size-4 text-primary" /></span>
      <span className="underline decoration-border underline-offset-[3px] group-hover/map:decoration-primary">{label ?? address}</span>
      <span className="sr-only"> (kaart, opent in een nieuw tabblad)</span>
    </a>
  );
}
