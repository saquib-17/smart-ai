import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to load content',
  message = 'An unexpected error occurred while communicating with the server. Please try again.',
  onRetry,
  className,
}) => {
  return (
    <div
      className={cn(
        'w-full flex flex-col items-center justify-center p-8 text-center rounded-xl border border-semantic-danger-border bg-semantic-danger-subtle/40',
        className
      )}
    >
      <div className="w-10 h-10 rounded-full bg-semantic-danger-subtle border border-semantic-danger-border flex items-center justify-center text-semantic-danger mb-3">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-semantic-danger-text">{title}</h3>
      <p className="text-xs text-text-secondary max-w-sm mt-1 mb-4 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
        >
          Try Again
        </Button>
      )}
    </div>
  );
};
