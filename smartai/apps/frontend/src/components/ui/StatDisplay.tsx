import React from 'react';
import { LucideIcon, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StatDisplayProps {
  label: string;
  value: string | number;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
  timeframe?: string;
  icon?: LucideIcon;
  badge?: string;
  className?: string;
}

export const StatDisplay: React.FC<StatDisplayProps> = ({
  label,
  value,
  change,
  trend = 'neutral',
  timeframe,
  icon: Icon,
  badge,
  className,
}) => {
  return (
    <div
      className={cn(
        'rounded-lg bg-surface border border-border p-4 shadow-card hover:border-border-strong transition-all flex flex-col justify-between gap-3',
        className
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-text-secondary truncate">{label}</span>
        {Icon ? (
          <div className="w-7 h-7 rounded-md bg-surface-subtle border border-border flex items-center justify-center text-text-secondary shrink-0">
            <Icon className="w-3.5 h-3.5" />
          </div>
        ) : badge ? (
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-surface-subtle text-text-secondary border border-border">
            {badge}
          </span>
        ) : null}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight text-text-primary tabular-nums">
          {value}
        </span>

        {change && (
          <div
            className={cn(
              'inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded border',
              trend === 'up' &&
                'text-semantic-success-text bg-semantic-success-subtle border-semantic-success-border',
              trend === 'down' &&
                'text-semantic-danger-text bg-semantic-danger-subtle border-semantic-danger-border',
              trend === 'neutral' &&
                'text-text-secondary bg-surface-subtle border-border'
            )}
          >
            {trend === 'up' && <ArrowUpRight className="w-3 h-3" />}
            {trend === 'down' && <ArrowDownRight className="w-3 h-3" />}
            {trend === 'neutral' && <Minus className="w-3 h-3" />}
            <span>{change}</span>
          </div>
        )}
      </div>

      {timeframe && (
        <span className="text-[11px] text-text-muted mt-[-4px]">{timeframe}</span>
      )}
    </div>
  );
};
