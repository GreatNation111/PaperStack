import { PaperStackLogo } from './PaperStackLogo';
import './paperStackMark.css';

export function PaperStackLoader({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 text-foreground">
      <PaperStackLogo className="ps-mini" />
      {label ? <p className="text-sm text-secondary">{label}</p> : <span className="sr-only">Loading</span>}
    </div>
  );
}
