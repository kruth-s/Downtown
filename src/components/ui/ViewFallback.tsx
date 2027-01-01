import { Loader2 } from 'lucide-react';

interface ViewFallbackProps {
  label?: string;
}

export function ViewFallback({ label = 'Loading view…' }: ViewFallbackProps) {
  return (
    <div className="glass-panel flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-3xl p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-500/15 text-violet-300 shadow-[0_0_24px_rgba(168,85,247,0.28)]">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
      <p className="font-display text-sm font-medium text-zinc-200">{label}</p>
      <p className="text-[11px] text-zinc-500">Lazy-loading interactive module</p>
    </div>
  );
}
