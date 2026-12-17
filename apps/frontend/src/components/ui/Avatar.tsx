import React from 'react';
import { cn } from '@/lib/utils';

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: 'online' | 'offline' | 'busy' | 'away';
}

export const Avatar: React.FC<AvatarProps> = ({
  className,
  name,
  src,
  size = 'md',
  status,
  ...props
}) => {
  const getInitials = (str: string): string => {
    const parts = str.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return str.slice(0, 2).toUpperCase();
  };

  const sizeStyles = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-7 h-7 text-xs',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
    xl: 'w-12 h-12 text-base',
  };

  const statusStyles = {
    online: 'bg-semantic-success',
    offline: 'bg-text-muted',
    busy: 'bg-semantic-danger',
    away: 'bg-semantic-warning',
  };

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center rounded-full shrink-0 font-semibold select-none bg-surface-subtle border border-border text-text-primary overflow-hidden shadow-subtle',
        sizeStyles[size],
        className
      )}
      title={name}
      {...props}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          className="w-full h-full object-cover"
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}

      {status && (
        <span
          className={cn(
            'absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-surface',
            statusStyles[status]
          )}
        />
      )}
    </div>
  );
};
