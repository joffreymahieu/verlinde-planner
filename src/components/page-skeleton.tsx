export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Laden" className="animate-pulse space-y-4 p-1">
      <div className="h-4 w-32 rounded bg-black/5" />
      <div className="h-8 w-2/3 max-w-md rounded bg-black/5" />
      <div className="h-40 rounded-lg bg-black/[0.04]" />
    </div>
  );
}
