import './paperStackMark.css';

export function PaperStackLoader({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 text-foreground">
      <span className="ps-mini" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {label ? <p className="text-sm text-secondary">{label}</p> : <span className="sr-only">Loading</span>}
    </div>
  );
}
