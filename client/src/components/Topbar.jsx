import { useLocation } from 'react-router-dom';
import { PAGE_TITLES } from '../utils/constants';
import Button from './ui/Button';

const Topbar = ({ onMenu, user, onLogout }) => {
  const location = useLocation();

  const title = PAGE_TITLES[location.pathname] || 'CuppaJoe?';
  const now = new Date().toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const roleLabel = user?.role ? user.role.replaceAll('_', ' ') : '';
  const initials = (user?.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3 backdrop-blur sm:px-5 lg:px-6 xl:px-8">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 lg:hidden"
          onClick={onMenu}
          type="button"
          aria-label="Open menu"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="flex min-w-0 items-baseline gap-3">
          <h2 className="truncate text-base font-semibold text-slate-900">{title}</h2>
          <span className="hidden text-xs text-slate-400 md:inline">{now}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        <span
          className="hidden items-center gap-1.5 text-xs text-slate-500 md:inline-flex"
          title="Live data refreshes automatically every 8 seconds"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
          Live
        </span>

        <div className="hidden h-4 w-px bg-slate-200 sm:block" />

        <div className="hidden items-center gap-2.5 sm:flex">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
            {initials}
          </span>
          <div className="leading-tight">
            <p className="text-sm font-medium text-slate-800">{user?.name}</p>
            <p className="text-[11px] font-medium text-slate-400">{roleLabel}</p>
          </div>
        </div>

        <Button type="button" onClick={onLogout} variant="neutral" size="sm">
          Sign out
        </Button>
      </div>
    </header>
  );
};

export default Topbar;
