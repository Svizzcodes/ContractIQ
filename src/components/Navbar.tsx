import React, { useEffect, useRef, useState } from 'react';
import { Menu, ArrowUpRight } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { RouteView } from '../types/clm';

interface NavbarProps {
  activeView: RouteView;
  onNavigate: (view: RouteView, sectionId?: string) => void;
  onOpenProviders: () => void;
}

const NAV_ITEMS: Array<{
  id: string;
  label: string;
  view: RouteView;
  sectionId?: string;
}> = [
  { id: 'overview', label: 'Overview', view: 'landing', sectionId: 'top' },
  { id: 'the-flow', label: 'How It Works', view: 'landing', sectionId: 'the-flow' },
  { id: 'workbench', label: 'Workspace', view: 'workbench' },
  { id: 'repository', label: 'Contracts', view: 'repository' },
  { id: 'obligations', label: 'Deadlines', view: 'obligations' },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onNavigate,
  onOpenProviders,
}) => {
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [isWide, setIsWide] = useState(true);
  const [activeLandingSection, setActiveLandingSection] = useState<string>('overview');

  useEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    let lastWidth = header.clientWidth;
    let wideNow = true;

    const measure = () => {
      const wasOpen = menu.matches(':popover-open');
      header.classList.add('is-measuring', 'is-wide');
      menu.removeAttribute('popover');

      const fits = inner.scrollWidth <= inner.clientWidth + 2;
      wideNow = fits;
      setIsWide(fits);

      if (fits) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
      } else {
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasOpen) {
          try {
            menu.showPopover();
          } catch {
            // ignore
          }
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    measure();
    const ro = new ResizeObserver(() => {
      const w = header.clientWidth;
      if (wideNow || w > lastWidth) {
        measure();
      }
      lastWidth = w;
    });
    ro.observe(header);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: (typeof NAV_ITEMS)[number]
  ) => {
    e.preventDefault();
    if (item.view === 'landing') {
      setActiveLandingSection(item.id);
    }
    onNavigate(item.view, item.sectionId);
    const menu = menuRef.current;
    if (menu && menu.hasAttribute('popover') && menu.matches(':popover-open')) {
      menu.hidePopover();
    }
  };

  return (
    <header ref={headerRef} className={`site-header ${isWide ? 'is-wide' : ''}`}>
      <div ref={innerRef} className="header-inner">
        <a
          href="#overview"
          className="site-logo"
          onClick={(e) => {
            e.preventDefault();
            setActiveLandingSection('overview');
            onNavigate('landing', 'top');
          }}
          aria-label="ContractIQ Home"
        >
          <BrandMark size={26} />
        </a>

        <nav className="site-nav" aria-label="Primary">
          <button
            className="menu-button"
            type="button"
            popoverTarget="site-menu"
            popoverTargetAction="toggle"
            aria-controls="site-menu"
          >
            <Menu size={16} aria-hidden="true" />
            <span>Menu</span>
          </button>

          <ul id="site-menu" ref={menuRef} className="site-menu">
            {NAV_ITEMS.map((item) => {
              const isCurrent =
                activeView === item.view &&
                (item.view !== 'landing' || activeLandingSection === item.id);

              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    className="nav-link"
                    onClick={(e) => handleLinkClick(e, item)}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="btn-nav-subtle"
            onClick={onOpenProviders}
          >
            API Keys
          </button>

          <button
            type="button"
            className="btn-primary-nav"
            onClick={() => onNavigate('workbench')}
          >
            <span>Open Workspace</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
