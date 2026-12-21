import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ACTIVE_BRANCH_KEY, BRANCH_CHANGED_EVENT, DATA_REFRESH_EVENT } from '../api/axios';
import { vendorService } from '../api/services';
import { PAGE_TITLES } from '../utils/constants';
import Button from './ui/Button';

const Topbar = ({ onMenu, user, onLogout }) => {
  const location = useLocation();
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState(() => localStorage.getItem(ACTIVE_BRANCH_KEY) || '');

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const assignedBranchIds = Array.isArray(user?.branchIds) ? user.branchIds.map(String).filter(Boolean) : [];
  const isBranchRestricted = assignedBranchIds.length > 0 && user?.role !== 'RESTAURANT_OWNER';

  const refreshBranches = () => {
    if (!user || isSuperAdmin) {
      setBranches([]);
      return;
    }

    vendorService
      .myBranches()
      .then((list) => {
        const rows = Array.isArray(list) ? list : [];
        setBranches(rows);

        const current = localStorage.getItem(ACTIVE_BRANCH_KEY) || '';
        const isCurrentValid = rows.some((b) => String(b._id) === current);

        if (isBranchRestricted && rows.length > 0) {
          const nextBranch = isCurrentValid ? current : String(rows[0]._id);
          if (nextBranch !== current) {
            localStorage.setItem(ACTIVE_BRANCH_KEY, nextBranch);
            setActiveBranchId(nextBranch);
            window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT, { detail: { branchId: nextBranch } }));
          }
        } else if (current && !isCurrentValid) {
          localStorage.removeItem(ACTIVE_BRANCH_KEY);
          setActiveBranchId('');
        }
      })
      .catch(() => {
        setBranches([]);
      });
  };

  useEffect(() => {
    refreshBranches();
  }, [user, isSuperAdmin, isBranchRestricted]);

  useEffect(() => {
    const onBranchEvent = (event) => {
      const next = event?.detail?.branchId;
      if (typeof next === 'string') setActiveBranchId(next);
      refreshBranches();
    };
    window.addEventListener(BRANCH_CHANGED_EVENT, onBranchEvent);
    return () => window.removeEventListener(BRANCH_CHANGED_EVENT, onBranchEvent);
  }, [user, isSuperAdmin, isBranchRestricted]);

  const handleBranchChange = (nextId) => {
    setActiveBranchId(nextId);
    if (nextId) {
      localStorage.setItem(ACTIVE_BRANCH_KEY, nextId);
    } else {
      localStorage.removeItem(ACTIVE_BRANCH_KEY);
    }
    window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT, { detail: { branchId: nextId } }));
    window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT, { detail: { source: 'branch-switch' } }));
  };

  const title = PAGE_TITLES[location.pathname] || 'Digit POS';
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
        {branches.length > 0 ? (
          isBranchRestricted && branches.length === 1 ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden="true" />
              {branches[0].name}
            </span>
          ) : (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs font-medium text-slate-600 transition focus-within:border-brand-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/15">
              <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9Z" />
                <path d="M9 21V12h6v9" />
              </svg>
              <select
                aria-label="Select branch"
                value={activeBranchId}
                onChange={(e) => handleBranchChange(e.target.value)}
                className="max-w-[140px] cursor-pointer bg-transparent font-medium text-slate-800 outline-none sm:max-w-[190px]"
              >
                {!isBranchRestricted ? <option value="">All Branches</option> : null}
                {branches.map((branch) => (
                  <option key={branch._id} value={branch._id}>
                    {branch.name}{branch.isMainBranch ? ' (Main)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )
        ) : null}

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
