import { ChevronDown } from 'lucide-react';
import { LANGUAGE_LABELS, type Language } from '@qbank/shared';
import { cn } from '@/lib/utils';

/** Compact native select for the editor header: which language to solve in. */
export function LanguagePicker({ languages, value, onChange, className }: { languages: Language[]; value: Language; onChange: (l: Language) => void; className?: string }) {
  if (languages.length < 2) return null;
  return (
    <label className={cn('relative flex shrink-0 items-center', className)}>
      <span className="sr-only">Language</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Language)}
        className="h-7 appearance-none rounded-[3px] border border-input bg-card/60 pl-2 pr-7 font-mono text-[12px] focus-visible:border-foreground focus-visible:outline-none"
      >
        {languages.map((l) => (
          <option key={l} value={l}>
            {LANGUAGE_LABELS[l]}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
    </label>
  );
}
