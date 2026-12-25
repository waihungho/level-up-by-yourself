/** Three hopping blocks and a line of text, for anything that is still loading. */
export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-lu-dim" role="status">
      <div className="lu-loading" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <span className="lu-display text-[15px]">{label}…</span>
    </div>
  );
}
