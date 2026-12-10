import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { reportService } from '../api/services';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import Loader from '../components/Loader';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Panel from '../components/ui/Panel';
import { currency } from '../utils/format';

const percent = (value, total) => {
  if (!total) return 0;
  return Math.round((Number(value || 0) / Number(total || 0)) * 100);
};

const KpiCard = ({ label, value, helper, dotClass = 'bg-brand-500' }) => (
  <div className="app-card p-5">
    <div className="flex items-center gap-2">
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
    </div>
    <p className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
    {helper ? <p className="mt-1 text-xs text-slate-500">{helper}</p> : null}
  </div>
);

const DashboardPage = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const fetchDashboard = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const response = await reportService.dashboard();
      setData(response);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  useAutoRefresh(() => fetchDashboard(false));

  const topItems = useMemo(() => data?.bestSellingItems || [], [data]);
  const lowStockItems = useMemo(() => data?.lowStockItems || [], [data]);
  const tableTotal = Number(data?.availableTables || 0) + Number(data?.occupiedTables || 0);
  const activeOrders = Number(data?.pendingOrders || 0);
  const averageOrderValue = data?.totalOrders ? Number(data.totalSales || 0) / Number(data.totalOrders || 1) : 0;
  const occupancyRate = percent(data?.occupiedTables || 0, tableTotal);

  if (loading) return <Loader text="Loading dashboard..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Today's sales, active orders, and table status."
        right={
          <>
            <Link
              to="/tables"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Tables ({data?.availableTables || 0} free)
            </Link>
            <Link
              to="/orders/create"
              className="inline-flex items-center rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
            >
              New Order
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Sales"
          value={currency(data?.totalSales || 0)}
          helper={`Avg. order ${currency(averageOrderValue)}`}
          dotClass="bg-brand-500"
        />
        <KpiCard
          label="Active Orders"
          value={activeOrders}
          helper={`${data?.completedOrders || 0} completed`}
          dotClass={activeOrders ? 'bg-amber-500' : 'bg-emerald-500'}
        />
        <KpiCard
          label="Tables Occupied"
          value={`${data?.occupiedTables || 0} / ${tableTotal}`}
          helper={`${occupancyRate}% occupied`}
          dotClass="bg-sky-500"
        />
        <KpiCard
          label="Low Stock"
          value={lowStockItems.length}
          helper={lowStockItems.length ? 'Needs restocking' : 'All stocked'}
          dotClass={lowStockItems.length ? 'bg-rose-500' : 'bg-emerald-500'}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel title="Daily Revenue" subtitle="Recent payment trend" className="xl:col-span-8">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.dailyRevenue || []} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} tickMargin={8} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => Number(value).toLocaleString()}
                  width={68}
                />
                <Tooltip
                  formatter={(v) => currency(v)}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    fontSize: '13px'
                  }}
                />
                <Line type="monotone" dataKey="total" stroke="#4e9612" strokeWidth={2.5} dot={{ r: 3, fill: '#4e9612' }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Top Selling Items" subtitle="Most ordered items" className="xl:col-span-4">
          <div className="space-y-3.5">
            {topItems.slice(0, 6).map((item, index) => {
              const max = Number(topItems[0]?.totalQuantity || 1);
              const width = percent(item.totalQuantity, max);
              return (
                <div key={item._id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-slate-800">
                      <span className="mr-2 text-xs text-slate-400">{index + 1}.</span>
                      {item._id}
                    </span>
                    <span className="shrink-0 text-xs font-medium text-slate-500 tabular-nums">
                      {item.totalQuantity} sold
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            })}
            {!topItems.length ? (
              <p className="py-10 text-center text-sm text-slate-400">No item sales yet.</p>
            ) : null}
          </div>
        </Panel>
      </div>

      {lowStockItems.length > 0 ? (
        <Panel
          title="Low Stock Alerts"
          subtitle="Items below minimum stock level"
          right={
            <Link to="/inventory" className="text-sm font-medium text-brand-600 hover:text-brand-700">
              Manage Inventory →
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="table-ui">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th>In Stock</th>
                  <th>Minimum</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.map((item) => (
                  <tr key={item._id}>
                    <td className="font-medium text-slate-900">{item.name}</td>
                    <td>{item.category}</td>
                    <td>{item.quantity} {item.unit}</td>
                    <td>{item.minimumStockLevel} {item.unit}</td>
                    <td><StatusBadge value="LOW" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </div>
  );
};

export default DashboardPage;
