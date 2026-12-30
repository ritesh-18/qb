import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Stamps rather than pills: mono, small caps-ish, square corners.
export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-px font-mono text-[11px] font-medium tracking-wide whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-foreground/70 text-foreground',
        secondary: 'border-transparent bg-muted text-ink-2',
        outline: 'border-border text-muted-foreground',
        success: 'border-pass/50 bg-pass/8 text-pass',
        warning: 'border-warning/50 bg-warning/8 text-warning',
        destructive: 'border-fail/50 bg-fail/8 text-fail',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Badge({ className, variant, ...props }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
