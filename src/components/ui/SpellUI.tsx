import { useState, type ReactNode, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Spell UI (spell.sh) — BlurReveal
 * Word-by-word animated blur + vertical lift stagger reveal.
 */
interface BlurRevealProps {
  children: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div';
  className?: string;
  delay?: number;
  speedReveal?: number;
  speedSegment?: number;
}

export function BlurReveal({
  children,
  as = 'p',
  className,
  delay = 0,
  speedReveal = 1.6,
  speedSegment = 0.7,
}: BlurRevealProps) {
  const words = children.split(' ');
  const stagger = 0.055 / Math.max(0.5, speedReveal);
  const duration = 0.65 / Math.max(0.5, speedSegment);
  const Component = motion[as];

  return (
    <Component className={cn('inline-block', className)}>
      {words.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          initial={{ opacity: 0, filter: 'blur(12px)', y: 12 }}
          animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
          transition={{
            duration,
            delay: delay + i * stagger,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block mr-[0.26em] last:mr-0 will-change-[transform,opacity,filter]"
        >
          {word}
        </motion.span>
      ))}
    </Component>
  );
}

/**
 * Spell UI — GradientWaveText
 */
export function GradientWaveText({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'animate-gradient-wave bg-gradient-to-r from-violet-300 via-emerald-300 to-amber-300 bg-clip-text text-transparent',
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * Spell UI — ShimmerText
 */
export function ShimmerText({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'animate-shimmer bg-gradient-to-r from-zinc-300 via-white to-zinc-300 bg-clip-text text-transparent',
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * Spell UI — LightRays (radial volumetric top glow)
 */
export function LightRays({ className }: { className?: string }) {
  return (
    <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-[440px] overflow-hidden', className)} aria-hidden="true">
      <div
        className="animate-ray absolute left-1/2 top-[-140px] h-[520px] w-[960px] -translate-x-1/2 rounded-full opacity-40 blur-[60px]"
        style={{
          background:
            'conic-gradient(from 180deg at 50% 0%, transparent 0deg, rgba(168,85,247,0.32) 32deg, transparent 58deg, rgba(16,185,129,0.24) 88deg, transparent 122deg, rgba(245,158,11,0.16) 152deg, transparent 180deg)',
        }}
      />
    </div>
  );
}

/**
 * Spell UI — FlowButton (animated flowing dashed border on hover)
 */
interface FlowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  accent?: 'purple' | 'emerald';
}

export function FlowButton({ children, className, accent = 'purple', ...props }: FlowButtonProps) {
  const glow =
    accent === 'emerald'
      ? 'from-emerald-400 via-teal-300 to-cyan-400'
      : 'from-violet-400 via-fuchsia-300 to-emerald-300';

  return (
    <button
      {...props}
      className={cn(
        'group relative inline-flex items-center justify-center rounded-xl p-[1.5px] font-medium transition-transform duration-200 active:scale-[0.97] cursor-pointer disabled:opacity-50',
        className
      )}
    >
      <span
        className={cn(
          'animate-gradient-wave absolute inset-0 rounded-xl bg-gradient-to-r opacity-75 blur-[1px] transition-opacity duration-300 group-hover:opacity-100',
          glow
        )}
      />
      <span className="relative flex h-full w-full items-center justify-center gap-2 rounded-[10.5px] bg-[#0b0d15]/95 px-5 py-2.5 text-sm font-medium text-white transition-colors group-hover:bg-[#111524]">
        {children}
      </span>
    </button>
  );
}

/**
 * Spell UI — PopButton (3D push-down micro-interaction)
 */
interface PopButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export function PopButton({ children, className, ...props }: PopButtonProps) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-zinc-100 shadow-[0_3px_0_rgba(255,255,255,0.08)] transition-all duration-150 hover:bg-white/[0.11] active:translate-y-[2px] active:shadow-none cursor-pointer',
        className
      )}
    >
      {children}
    </button>
  );
}

/**
 * Spell UI — CopyButton (blur transition icon morph)
 */
export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1] cursor-pointer',
        copied && 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
        className
      )}
    >
      <motion.span
        key={copied ? 'check' : 'copy'}
        initial={{ opacity: 0, scale: 0.6, filter: 'blur(4px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.18 }}
        className="flex items-center"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </motion.span>
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

/**
 * Spell UI — TiltCard (3D cursor-tracking card with specular sheen)
 */
export function TiltCard({
  children,
  className,
  maxTilt = 4.5,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const [transform, setTransform] = useState('perspective(1000px) rotateX(0deg) rotateY(0deg)');
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * maxTilt * 2;
    const ry = (px - 0.5) * maxTilt * 2;
    setTransform(`perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`);
    setGlare({ x: px * 100, y: py * 100, opacity: 0.12 });
  };

  const onLeave = () => {
    setTransform('perspective(1000px) rotateX(0deg) rotateY(0deg)');
    setGlare((g) => ({ ...g, opacity: 0 }));
  };

  return (
    <div
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{ transform, transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      className={cn('relative overflow-hidden', className)}
    >
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: glare.opacity,
          background: `radial-gradient(circle 220px at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.65), transparent 70%)`,
        }}
      />
      {children}
    </div>
  );
}

/**
 * Spell UI — Marquee (infinite horizontal ticker)
 */
export function Marquee({
  items,
  className,
}: {
  items: ReactNode[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]',
        className
      )}
    >
      <div className="animate-marquee flex items-center gap-3">
        {[...items, ...items].map((item, idx) => (
          <div key={idx} className="shrink-0">
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Spell UI — Badge
 */
export function SpellBadge({
  children,
  variant = 'neutral',
  className,
}: {
  children: ReactNode;
  variant?: 'neutral' | 'purple' | 'emerald' | 'amber' | 'rose' | 'sky';
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'border-white/12 bg-white/[0.06] text-zinc-300',
    purple: 'border-purple-400/30 bg-purple-500/15 text-purple-200',
    emerald: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
    amber: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
    rose: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
    sky: 'border-sky-400/30 bg-sky-500/15 text-sky-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-tight',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
