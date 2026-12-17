import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface LoadingStateProps {
  message?: string;
  className?: string;
  variant?: 'spinner' | 'skeleton';
  rows?: number;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = 'Loading data...',
  className,
  variant = 'spinner',
  rows = 3,
}) => {
  if (variant === 'skeleton') {
    return (
      <div className={cn('w-full flex flex-col gap-3 animate-pulse', className)}>
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="w-full h-10 bg-surface-muted rounded-md border border-border/50"
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'w-full flex flex-col items-center justify-center py-12 gap-3 text-text-secondary',
        className
      )}
    >
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
      <span className="text-xs font-medium">{message}</span>
    </div>
  );
};
