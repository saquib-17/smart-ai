import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'subtle' | 'destructive';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer select-none disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99]';

    const sizeStyles = {
      xs: 'text-xs h-7 px-2.5 rounded gap-1.5',
      sm: 'text-xs h-8 px-3 rounded gap-1.5',
      md: 'text-sm h-9 px-3.5 rounded-md gap-2',
      lg: 'text-sm h-10 px-4.5 rounded-md gap-2.5 font-semibold',
    };

    const variantStyles = {
      primary:
        'bg-primary text-white shadow-subtle hover:bg-primary-hover active:bg-primary-active border border-primary',
      secondary:
        'bg-surface-subtle text-text-primary hover:bg-surface-muted active:bg-border border border-border shadow-subtle',
      outline:
        'bg-surface text-text-primary border border-border hover:bg-surface-subtle hover:border-border-strong shadow-subtle',
      ghost:
        'bg-transparent text-text-primary hover:bg-surface-subtle active:bg-surface-muted',
      subtle:
        'bg-primary-subtle text-primary hover:bg-primary-muted/50 border border-primary-subtle font-semibold',
      destructive:
        'bg-semantic-danger text-white hover:bg-semantic-danger-text active:bg-semantic-danger-text border border-semantic-danger shadow-subtle',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
