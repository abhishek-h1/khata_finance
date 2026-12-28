/** Shown the moment a tab is tapped, while the server is still fetching. */
export default function Loading() {
  return (
    <div role="status" className="mx-auto grid max-w-3xl gap-4 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] motion-safe:animate-pulse">
      <span className="sr-only">Loading</span>
      <div className="cover-bg h-36 rounded-[1.75rem]" />
      <div className="card h-24" />
      <div className="card h-48" />
    </div>
  );
}
