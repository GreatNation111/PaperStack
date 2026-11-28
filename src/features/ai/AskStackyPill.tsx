import { StackyBlob } from './StackyBlob';

export function AskStackyPill({ onClick, pro = false }: { onClick: () => void; pro?: boolean }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4"
      style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        onClick={onClick}
        className="pointer-events-auto inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25"
      >
        <StackyBlob size={26} pro={pro} />
        Ask Stacky
      </button>
    </div>
  );
}
