import React from 'react';
import { cn } from '@/lib/utils';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  badge,
  actions,
  className,
}) => {
  return (
    <div
      className={cn(
        'w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3',
        className
      )}
    >
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold tracking-tight text-text-primary uppercase">
            {title}
          </h2>
          {badge && <div>{badge}</div>}
        </div>
        {subtitle && <p className="text-xs text-text-secondary mt-0.5">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          {actions}
        </div>
      )}
    </div>
  );
};
