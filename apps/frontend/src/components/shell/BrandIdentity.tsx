import React from 'react';
import { cn } from '@/lib/utils';

export interface BrandIdentityProps {
  collapsed?: boolean;
  edition?: string;
  className?: string;
}

export const BrandIdentity: React.FC<BrandIdentityProps> = ({
  collapsed = false,
  edition = 'Academic 2.0',
  className,
}) => {
  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {/* Distinctive SmartAI monogram mark: precision geometry on warm surface */}
      <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center font-bold tracking-tight shadow-card shrink-0 relative overflow-hidden group">
        <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
        <span className="text-sm font-black tracking-tighter">S</span>
        <span className="text-[10px] text-white/80 font-semibold absolute top-1 right-1.5">·</span>
      </div>

      {!collapsed && (
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5 leading-none">
            <span className="text-sm font-black tracking-tight text-text-primary">
              Smart<span className="text-primary">AI</span>
            </span>
            <span className="text-[10px] font-bold text-text-secondary tracking-normal bg-surface-subtle px-1.5 py-0.5 rounded border border-border">
              2.0
            </span>
          </div>
          {edition && (
            <span className="text-[10px] font-medium text-text-muted mt-0.5 tracking-wider uppercase truncate">
              {edition}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
