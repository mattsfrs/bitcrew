import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import * as RDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { StatusTone } from '@nexus/shared';
import { cn } from '../../lib/format';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-[#1a1408] hover:brightness-110 font-semibold',
  secondary: 'bg-elevated text-text border border-border hover:bg-hover',
  ghost: 'text-text-2 hover:text-text hover:bg-hover',
  danger: 'bg-error/15 text-error border border-error/40 hover:bg-error/25',
  success: 'bg-success/15 text-success border border-success/40 hover:bg-success/25',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'icon' }>(
  ({ variant = 'secondary', size = 'md', className, ...p }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-md transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap',
        size === 'sm' && 'h-7 px-2.5 text-xs',
        size === 'md' && 'h-8 px-3 text-[13px]',
        size === 'icon' && 'h-7 w-7',
        VARIANT[variant],
        className,
      )}
      {...p}
    />
  ),
);

const TONE: Record<StatusTone, string> = {
  neutral: 'text-text-2 bg-text-3/15', info: 'text-accent-2 bg-accent-2/12', success: 'text-success bg-success/12',
  warning: 'text-warning bg-warning/12', error: 'text-error bg-error/12', agent: 'text-agent bg-agent/12',
};
const DOT: Record<StatusTone, string> = {
  neutral: 'bg-text-3', info: 'bg-accent-2', success: 'bg-success', warning: 'bg-warning', error: 'bg-error', agent: 'bg-agent',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: StatusTone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded px-1.5 h-[18px] text-2xs font-medium', TONE[tone], className)}>{children}</span>;
}

export function Dot({ tone = 'neutral', pulse }: { tone?: StatusTone; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0">
      {pulse && <span className={cn('absolute inset-0 rounded-full opacity-60 animate-ping', DOT[tone])} />}
      <span className={cn('relative inline-flex h-2 w-2 rounded-full', DOT[tone])} />
    </span>
  );
}

const field = 'w-full rounded-md bg-bg border border-border px-2.5 text-[13px] text-text placeholder:text-text-3 focus:border-accent-2 outline-none';
export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(field, 'h-8', p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cn(field, 'py-1.5 min-h-[64px] resize-y', p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(field, 'h-8', p.className)} />;

/** `group` = several controls (checkbox/toggle sets): a fieldset+legend, so the caption never becomes the first control's name. */
export function Field({ label, hint, children, group }: { label: string; hint?: string; children: ReactNode; group?: boolean }) {
  if (group) {
    return (
      <fieldset className="flex min-w-0 flex-col gap-1">
        <legend className="mb-1 text-2xs font-medium uppercase tracking-wide text-text-2">{label}</legend>
        {children}
        {hint && <span className="text-2xs text-text-3">{hint}</span>}
      </fieldset>
    );
  }
  return (
    <label className="flex flex-col gap-1">
      <span className="text-2xs font-medium uppercase tracking-wide text-text-2">{label}</span>
      {children}
      {hint && <span className="text-2xs text-text-3">{hint}</span>}
    </label>
  );
}

export function Dialog({ open, onOpenChange, title, description, children, footer, wide }: {
  open: boolean; onOpenChange(o: boolean): void; title: string; description?: string; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-black/55" />
        <RDialog.Content className={cn('fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 max-h-[88vh] flex flex-col rounded-lg border border-border bg-surface shadow-2xl', wide ? 'w-[720px]' : 'w-[520px]')}>
          <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-3.5">
            <div>
              <RDialog.Title className="text-[15px] font-semibold">{title}</RDialog.Title>
              {description && <RDialog.Description className="mt-0.5 text-xs text-text-2">{description}</RDialog.Description>}
            </div>
            <RDialog.Close asChild><Button variant="ghost" size="icon" aria-label="Fechar"><X size={15} /></Button></RDialog.Close>
          </div>
          <div className="scroll-thin overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-border-subtle px-5 py-3">{footer}</div>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border bg-bg px-1 font-mono text-[10px] text-text-3">{children}</kbd>;
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-7 items-center justify-between px-3 text-2xs font-semibold uppercase tracking-wider text-text-3">
      <span>{children}</span>{action}
    </div>
  );
}
