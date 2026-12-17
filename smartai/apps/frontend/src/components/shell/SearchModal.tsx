import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight } from 'lucide-react';
import { Dialog } from '@/components/ui';
import { PORTAL_CONFIGS, PortalType } from '@/routes/portalConfig';

export interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  portal: PortalType;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  portal,
}) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setQuery('');
    }
  }, [isOpen]);

  const portalNavLinks = useMemo(() => {
    const config = PORTAL_CONFIGS[portal];
    const primary = config.primaryNav.map((item) => ({
      ...item,
      category: config.badge,
    }));
    const secondary = (config.secondaryNav || []).map((item) => ({
      ...item,
      category: 'Settings & Tools',
    }));
    return [...primary, ...secondary];
  }, [portal]);

  const filteredLinks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return portalNavLinks;
    return portalNavLinks.filter(
      (link) =>
        link.label.toLowerCase().includes(q) ||
        link.path.toLowerCase().includes(q) ||
        link.category.toLowerCase().includes(q)
    );
  }, [portalNavLinks, query]);

  const handleSelect = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Navigation Search"
      description={`Scoped to ${PORTAL_CONFIGS[portal].badge} routes`}
      maxWidth="md"
    >
      <div className="flex flex-col gap-4">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 pointer-events-none" />
          <input
            type="text"
            autoFocus
            placeholder="Jump to a section or route..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredLinks.length > 0) {
                e.preventDefault();
                handleSelect(filteredLinks[0].path);
              }
            }}
            className="w-full h-10 rounded-lg bg-surface text-text-primary text-sm border border-border pl-9 pr-4 shadow-subtle focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5 mt-1">
          <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider px-1">
            {query.trim() ? 'Matching Routes' : `${PORTAL_CONFIGS[portal].badge} Sections`}
          </span>
          <div className="flex flex-col gap-1 max-h-72 overflow-y-auto">
            {filteredLinks.length === 0 ? (
              <p className="text-xs text-text-secondary py-6 text-center">
                No matching routes found for "{query}".
              </p>
            ) : (
              filteredLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => handleSelect(link.path)}
                    className="flex items-center justify-between p-2.5 rounded-lg hover:bg-surface-subtle border border-transparent hover:border-border transition-all text-left group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-7 h-7 rounded-md bg-surface-subtle border border-border flex items-center justify-center text-text-secondary group-hover:text-primary group-hover:border-primary/30 transition-colors shrink-0">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text-primary group-hover:text-primary transition-colors truncate">
                          {link.label}
                        </p>
                        <p className="text-[10px] text-text-muted font-mono truncate">
                          {link.path}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-text-muted group-hover:text-primary transition-colors opacity-0 group-hover:opacity-100 shrink-0" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-border text-[11px] text-text-muted">
          <span>
            Press <kbd className="px-1 py-0.5 rounded bg-surface-subtle border border-border font-mono text-[10px]">Enter</kbd> to open top match
          </span>
          <span>
            Close with <kbd className="px-1 py-0.5 rounded bg-surface-subtle border border-border font-mono text-[10px]">ESC</kbd>
          </span>
        </div>
      </div>
    </Dialog>
  );
};
