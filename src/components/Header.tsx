import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Menu, ShieldCheck, X } from 'lucide-react';
import {
  NAV_MENUS,
  NavDropdownItem,
  PlanCategory,
} from '../data/insuranceData';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  onSelectCategory: (category: PlanCategory, planId?: string) => void;
  onOpenQuote: (sourcePlan?: string) => void;
  onOpenCompare: () => void;
  onOpenCrm: (portal?: 'staff' | 'advisor' | 'admin') => void;
}

export function Header({
  onSelectCategory,
  onOpenQuote,
  onOpenCompare,
  onOpenCrm,
}: HeaderProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpandedId, setMobileExpandedId] = useState<string | null>('term');
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleNavAction = (item: NavDropdownItem) => {
    setOpenMenuId(null);
    setMobileOpen(false);

    if (item.label === 'Compare Term Plans') {
      onSelectCategory('term');
      onOpenCompare();
      return;
    }

    if (item.category) {
      onSelectCategory(item.category, item.planId);
    }

    const target = document.querySelector(item.targetSection);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 w-full bg-navy text-navy-foreground border-b border-white/15"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 md:h-[88px] flex items-center justify-between gap-8">
        {/* Zone 1: Brand Logo Lockup */}
        <a
          href="#top"
          className="flex items-center gap-2.5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-md py-1 whitespace-nowrap"
          aria-label="Revinsure Home"
        >
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-primary-foreground shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="font-heading text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Revinsure
          </span>
        </a>

        {/* Zone 2: Horizontal Navigation with Dropdowns */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-6"
        >
          {NAV_MENUS.map((group) => {
            const isOpen = openMenuId === group.id;
            return (
              <div
                key={group.id}
                className="relative"
                onMouseEnter={() => setOpenMenuId(group.id)}
                onMouseLeave={() => setOpenMenuId(null)}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-haspopup="true"
                  onClick={() => setOpenMenuId(isOpen ? null : group.id)}
                  className={`inline-flex items-center gap-1 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm ${
                    isOpen
                      ? 'text-white underline underline-offset-4 decoration-primary decoration-2'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-primary' : 'text-white/70'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full pt-1 w-[340px] z-50"
                  >
                    <div className="bg-card border border-border rounded-lg shadow-lg p-2">
                      <ul className="divide-y divide-border/50">
                        {group.items.map((item) => (
                          <li key={item.label}>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleNavAction(item)}
                              className="w-full text-left px-3 py-2.5 rounded-md hover:bg-muted transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary"
                            >
                              <div className="text-sm font-semibold text-navy">
                                {item.label}
                              </div>
                              <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                                {item.description}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <div
            className="relative"
            onMouseEnter={() => setOpenMenuId('crm-login')}
            onMouseLeave={() => setOpenMenuId(null)}
          >
            <button
              type="button"
              aria-expanded={openMenuId === 'crm-login'}
              aria-haspopup="true"
              onClick={() =>
                setOpenMenuId(openMenuId === 'crm-login' ? null : 'crm-login')
              }
              className={`inline-flex items-center gap-1 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm cursor-pointer ${
                openMenuId === 'crm-login'
                  ? 'text-white underline underline-offset-4 decoration-primary decoration-2'
                  : 'text-white/95 hover:text-white'
              }`}
            >
              <span>Staff &amp; Advisor Login</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${
                  openMenuId === 'crm-login'
                    ? 'rotate-180 text-primary'
                    : 'text-white/70'
                }`}
                aria-hidden="true"
              />
            </button>

            {openMenuId === 'crm-login' && (
              <div
                role="menu"
                className="absolute right-0 top-full pt-1 w-[300px] z-50"
              >
                <div className="bg-card border border-border rounded-lg shadow-lg p-2">
                  <ul className="divide-y divide-border/50">
                    <li>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onOpenCrm('staff');
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-md hover:bg-muted transition-colors duration-150 cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-navy">
                          Staff Desk Login
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                          Telecalling, lead follow-ups, claims &amp; documents desk.
                        </div>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onOpenCrm('advisor');
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-md hover:bg-muted transition-colors duration-150 cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-navy flex items-center justify-between gap-2">
                          <span>Advisor CRM Login</span>
                          <span className="text-[10px] font-mono font-bold text-primary">
                            App (/crm)
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                          Quotes, policy issuance, commission &amp; installable CRM app.
                        </div>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onOpenCrm('admin');
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-md hover:bg-muted transition-colors duration-150 cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-navy">
                          CRM Admin Login
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                          Approve staff/advisor access, RBAC &amp; workspace settings.
                        </div>
                      </button>
                    </li>
                  </ul>
                  <div className="pt-2 mt-1 border-t border-border/60">
                    <PWAInstallButton variant="card" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onOpenQuote('Sampoorna Raksha Supreme')}
            className="px-4 py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 transition-opacity duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Get Free Quote
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-md border border-white/25 text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-card border-t border-border max-h-[80vh] overflow-y-auto">
          <div className="px-4 py-4 space-y-2">
            {NAV_MENUS.map((group) => {
              const expanded = mobileExpandedId === group.id;
              return (
                <div key={group.id} className="border-b border-border/60 pb-2">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() =>
                      setMobileExpandedId(expanded ? null : group.id)
                    }
                    className="w-full flex items-center justify-between py-2.5 text-sm font-semibold text-foreground"
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform duration-150 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {expanded && (
                    <div className="pl-3 space-y-1 pb-2">
                      {group.items.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => handleNavAction(item)}
                          className="w-full text-left py-2 px-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="pt-1 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenCrm('staff');
                }}
                className="w-full text-left py-2 text-sm font-semibold text-accent cursor-pointer"
              >
                Staff Desk Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenCrm('advisor');
                }}
                className="w-full text-left py-2 text-sm font-semibold text-primary cursor-pointer"
              >
                Advisor CRM Login (App /crm)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenCrm('admin');
                }}
                className="w-full text-left py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
              >
                CRM Admin Login
              </button>
              <div className="pt-2">
                <PWAInstallButton variant="card" />
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
