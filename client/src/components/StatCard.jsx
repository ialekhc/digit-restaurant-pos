import { currency } from '../utils/format';

const dotMap = {
  brand: 'bg-brand-500',
  emerald: 'bg-emerald-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400',
  amber: 'bg-amber-500'
};

const StatCard = ({ label, value, money = false, accent = 'brand' }) => {
  const dot = dotMap[accent] || dotMap.brand;
  return (
    <div className="app-card p-5">
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      </div>
      <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {money ? currency(value) : value}
      </p>
    </div>
  );
};

export default StatCard;
