import React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'outline';
  size?: 'sm' | 'md';
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'default',
  size = 'sm',
  dot = false,
  children,
  ...props
}) => {
  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 gap-1.5',
    md: 'text-xs px-2.5 py-0.5 gap-1.5',
  };

  const variantStyles = {
    default: 'bg-surface-subtle text-text-secondary border-border',
    primary: 'bg-primary-subtle text-primary border-primary-muted/40 font-medium',
    success: 'bg-semantic-success-subtle text-semantic-success-text border-semantic-success-border font-medium',
    warning: 'bg-semantic-warning-subtle text-semantic-warning-text border-semantic-warning-border font-medium',
    danger: 'bg-semantic-danger-subtle text-semantic-danger-text border-semantic-danger-border font-medium',
    info: 'bg-semantic-info-subtle text-semantic-info-text border-semantic-info-border font-medium',
    outline: 'bg-transparent text-text-primary border-border font-medium',
  };

  const dotColors = {
    default: 'bg-text-secondary',
    primary: 'bg-primary',
    success: 'bg-semantic-success',
    warning: 'bg-semantic-warning',
    danger: 'bg-semantic-danger',
    info: 'bg-semantic-info',
    outline: 'bg-text-primary',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center font-medium rounded-full border leading-tight select-none',
        sizeStyles[size],
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotColors[variant])}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
};
