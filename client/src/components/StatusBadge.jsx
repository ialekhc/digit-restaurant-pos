const toneMap = {
  AVAILABLE: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  OCCUPIED: { badge: 'bg-amber-50 text-amber-700 ring-amber-600/15', dot: 'bg-amber-500' },
  RESERVED: { badge: 'bg-sky-50 text-sky-700 ring-sky-600/15', dot: 'bg-sky-500' },
  UNAVAILABLE: { badge: 'bg-slate-100 text-slate-600 ring-slate-500/15', dot: 'bg-slate-400' },
  PENDING: { badge: 'bg-amber-50 text-amber-700 ring-amber-600/15', dot: 'bg-amber-500' },
  PREPARING: { badge: 'bg-blue-50 text-blue-700 ring-blue-600/15', dot: 'bg-blue-500' },
  READY: { badge: 'bg-cyan-50 text-cyan-700 ring-cyan-600/15', dot: 'bg-cyan-500' },
  SERVED: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  PACKED: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  COMPLETED: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  CANCELLED: { badge: 'bg-rose-50 text-rose-700 ring-rose-600/15', dot: 'bg-rose-500' },
  PAID: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  UNPAID: { badge: 'bg-rose-50 text-rose-700 ring-rose-600/15', dot: 'bg-rose-500' },
  PARTIAL: { badge: 'bg-amber-50 text-amber-700 ring-amber-600/15', dot: 'bg-amber-500' },
  LOW: { badge: 'bg-rose-50 text-rose-700 ring-rose-600/15', dot: 'bg-rose-500' },
  OK: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  ACTIVE: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  INACTIVE: { badge: 'bg-slate-100 text-slate-600 ring-slate-500/15', dot: 'bg-slate-400' }
};

const defaultTone = { badge: 'bg-slate-100 text-slate-700 ring-slate-500/15', dot: 'bg-slate-400' };

const StatusBadge = ({ value, label }) => {
  const key = String(value || '').toUpperCase();
  const tone = toneMap[key] || defaultTone;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {label ?? (value || 'N/A')}
    </span>
  );
};

export default StatusBadge;
