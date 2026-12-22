import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { orderService, tableService } from '../api/services';
import PageHeader from '../components/PageHeader';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Button from '../components/ui/Button';
import StatusBadge from '../components/StatusBadge';
import OrderCancellationDialog from '../components/OrderCancellationDialog';
import { useAuth } from '../hooks/useAuth';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { ORDER_TYPES, PERMISSIONS } from '../utils/constants';
import { currency, formatDateTime } from '../utils/format';
import { printCreatedOrderJobs } from '../utils/directOrderPrinting';

const ActionIcon = ({ children }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-4 w-4 shrink-0"
  >
    {children}
  </svg>
);

const TicketIcon = () => (
  <ActionIcon>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
    <path d="M9 8h6M9 12h6" />
  </ActionIcon>
);

const ServeIcon = () => (
  <ActionIcon>
    <path d="M4 15h16M6 15a6 6 0 0 1 12 0M12 7V5" />
    <path d="M3 19h18" />
  </ActionIcon>
);

const CancelIcon = () => (
  <ActionIcon>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m9 9 6 6m0-6-6 6" />
  </ActionIcon>
);

const statusLabels = {
  PENDING: 'New',
  PREPARING: 'Preparing',
  READY: 'Ready',
  SERVED: 'Served / Packed',
  PAID: 'Paid',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled'
};

const orderStages = Object.keys(statusLabels);

const getOrderStage = (order) => (
  order.paymentStatus === 'PAID' && order.status !== 'CANCELLED' ? 'PAID' : order.status
);

const paymentLabels = { PAID: 'Paid', PARTIAL: 'Partially paid', UNPAID: 'Unpaid' };

const OrdersPage = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTableFilter = searchParams.get('table') || '';
  const initialTableLabel = searchParams.get('tableNumber') || '';

  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [expandedItemsByOrder, setExpandedItemsByOrder] = useState({});
  const [actionError, setActionError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [orderActionBusy, setOrderActionBusy] = useState(false);
  const [cancellationOrder, setCancellationOrder] = useState(null);
  const [cancellationBusy, setCancellationBusy] = useState(false);
  const [cancellationError, setCancellationError] = useState('');
  const [filters, setFilters] = useState({
    status: '',
    orderType: '',
    search: '',
  });
  const load = async () => {
    const data = await orderService.list({ includePaymentStatus: true });
    setOrders(data);
    setLoadError('');
  };

  const loadTables = async () => setTables(await tableService.list());

  useEffect(() => {
    load()
      .catch(() => setLoadError('Could not load orders. Try again.'))
      .finally(() => setLoading(false));
    loadTables().catch(() => {});
  }, []);

  useAutoRefresh(() => Promise.all([load(), loadTables()]));

  const selectedTable = tables.find((table) => table._id === initialTableFilter);
  const visibleOrders = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus = filters.status === 'PAID'
        ? order.paymentStatus === 'PAID'
        : order.status === filters.status;
      if (filters.status && !matchesStatus) return false;
      if (filters.orderType && order.orderType !== filters.orderType) return false;
      if (initialTableFilter && (order.table?._id || order.table) !== initialTableFilter) return false;
      return !search || [order.orderNumber, ...order.items.map((item) => item.name)]
        .some((value) => String(value || '').toLowerCase().includes(search));
    });
  }, [orders, filters, initialTableFilter]);

  const orderGroups = useMemo(() => {
    if (filters.status) return [{ orders: visibleOrders }];
    const groups = new Map(orderStages.map((stage) => [stage, []]));
    for (const order of visibleOrders) {
      const stage = getOrderStage(order);
      if (!groups.has(stage)) groups.set(stage, []);
      groups.get(stage).push(order);
    }
    return [...groups].filter(([, orders]) => orders.length).map(([stage, orders]) => ({
      stage, orders, label: statusLabels[stage] || stage
    }));
  }, [filters.status, visibleOrders]);

  const changeTable = (tableId) => {
    const params = new URLSearchParams();
    if (tableId) {
      params.set('table', tableId);
      const table = tables.find((entry) => entry._id === tableId);
      if (table) params.set('tableNumber', table.tableNumber);
    }
    setSearchParams(params, { replace: true });
  };

  const clearFilters = () => {
    setFilters({ status: '', orderType: '', search: '' });
    changeTable('');
  };

  const hasPermission = (permission) => Array.isArray(user?.permissions) && user.permissions.includes(permission);
  const canPrepareOrders = hasPermission(PERMISSIONS.KITCHEN_UPDATE_STATUS);
  const canCreateOrders = hasPermission(PERMISSIONS.ORDER_CREATE);

  const attendedByLabel = (order) => {
    const attendedBy = order?.createdBy;
    if (!attendedBy) return 'Unknown staff';
    const name = attendedBy.name || attendedBy.email || 'Unknown staff';
    const role = attendedBy.role ? ` (${String(attendedBy.role).replaceAll('_', ' ')})` : '';
    return `${name}${role}`;
  };

  const getAllowedActions = (order) => {
    if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
      return { canServe: false, canCancel: false };
    }

    const canServe =
      hasPermission(PERMISSIONS.ORDER_UPDATE) &&
      order.items.some((item) => Number(item.servedQuantity || 0) < Number(item.readyQuantity || 0));
    const canCancel = hasPermission(PERMISSIONS.ORDER_CANCEL);

    return { canServe, canCancel };
  };

  const runOrderAction = async (action) => {
    setOrderActionBusy(true);
    setActionError('');
    try {
      await action();
      await load();
    } catch (error) {
      setActionError(error?.response?.data?.message || 'Action failed. Please check your permission and try again.');
    } finally {
      setOrderActionBusy(false);
    }
  };

  const printStationTickets = async (order) => {
    setActionError('');
    try {
      const jobs = await orderService.printStationTickets(order._id, {});
      const result = await printCreatedOrderJobs(jobs);
      if (result.printedCount !== result.totalCount) {
        setActionError(`Reprint KOT failed. ${result.errorMessage || 'Use Retry Print in Print Station.'}`);
      }
    } catch (error) {
      setActionError(error?.response?.data?.message || error?.message || 'Unable to reprint KOT');
    }
  };

  const openCancellation = (order) => {
    setActionError('');
    setCancellationError('');
    setCancellationOrder(order);
  };

  const confirmCancellation = async ({ mode, reason, items }) => {
    if (!cancellationOrder) return;
    setCancellationBusy(true);
    setCancellationError('');
    try {
      const cancelled = mode === 'ORDER'
        ? await orderService.cancel(cancellationOrder._id, reason)
        : await orderService.cancelItems(cancellationOrder._id, items, reason);
      const printResult = await printCreatedOrderJobs(cancelled.printJobs || []);
      if (printResult.printedCount !== printResult.totalCount) {
        setActionError(
          `Cancellation saved, but the cancellation KOT failed to print. ${printResult.errorMessage || 'Use Retry Print in Print Station.'}`
        );
      }
      await load();
      setCancellationOrder(null);
    } catch (error) {
      setCancellationError(error?.response?.data?.message || 'Cancellation failed. Please try again.');
    } finally {
      setCancellationBusy(false);
    }
  };

  const renderItemProgress = (order) => {
    const isExpanded = Boolean(expandedItemsByOrder[order._id]);
    const visibleItems = isExpanded ? order.items : order.items.slice(0, 3);
    const hiddenCount = Math.max(0, order.items.length - 3);

    return (
      <ul className="space-y-1.5 text-sm">
        {visibleItems.map((item, i) => {
          const ready = Number(item.readyQuantity || 0);
          const served = Number(item.servedQuantity || 0);
          return (
            <li
              key={`${item.name}-${i}`}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2"
            >
              <span className="min-w-0 text-slate-800">
                <span className="mr-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-2 text-xs font-bold text-slate-700 shadow-sm">
                  {item.quantity}x
                </span>
                <span className="font-semibold">{item.name}</span>
              </span>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="whitespace-nowrap text-xs font-semibold text-slate-500">
                  {served >= item.quantity
                    ? order.orderType === 'TAKEAWAY' ? 'Packed' : 'Served'
                    : ready ? `${ready}/${item.quantity} ready` : 'Waiting'}
                </span>
                {canPrepareOrders && ['PREPARING', 'READY'].includes(order.status) && ready < item.quantity ? (
                  <Button
                    size="sm"
                    variant="neutral"
                    disabled={orderActionBusy}
                    aria-label={`Mark ${item.name} ready`}
                    onClick={() => runOrderAction(() => orderService.updateStatus(order._id, 'READY', {
                      itemIndex: i,
                      quantity: item.quantity - ready
                    }))}
                  >
                    Mark ready
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
        {!isExpanded && hiddenCount > 0 ? (
          <li>
            <button
              type="button"
              className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 hover:text-sky-900"
              onClick={() => setExpandedItemsByOrder((prev) => ({ ...prev, [order._id]: true }))}
            >
              +{hiddenCount} more
            </button>
          </li>
        ) : null}
        {isExpanded && order.items.length > 3 ? (
          <li>
            <button
              type="button"
              className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-800"
              onClick={() => setExpandedItemsByOrder((prev) => ({ ...prev, [order._id]: false }))}
            >
              Show less
            </button>
          </li>
        ) : null}
      </ul>
    );
  };

  const renderOrderActions = (order) => {
    const { canServe, canCancel } = getAllowedActions(order);
    const canAdd = canCreateOrders && hasPermission(PERMISSIONS.ORDER_UPDATE)
      && !order.paymentStatus && !['COMPLETED', 'CANCELLED'].includes(order.status);
    const tableId = order.table?._id || order.table || '';

    return (
      <div className="mt-auto flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3" aria-label={`Actions for ${order.orderNumber}`}>
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {canPrepareOrders && order.status === 'PENDING' ? (
            <Button
              size="sm"
              className="min-h-9"
              disabled={orderActionBusy}
              onClick={() => runOrderAction(() => orderService.updateStatus(order._id, 'PREPARING'))}
            >
              Start preparation
            </Button>
          ) : null}
          {canServe ? (
            <Button
              variant="success"
              size="sm"
              className="min-h-9"
              disabled={orderActionBusy}
              onClick={() => runOrderAction(() => {
                const itemIndex = order.items.findIndex(
                  (item) => Number(item.servedQuantity || 0) < Number(item.readyQuantity || 0)
                );
                return orderService.updateStatus(order._id, 'SERVED', { itemIndex, quantity: 1 });
              })}
            >
              <ServeIcon />
              {order.orderType === 'TAKEAWAY' ? 'Pack item' : 'Serve item'}
            </Button>
          ) : null}
          {canAdd ? (
            <Link
              to={`/orders/create?order=${order._id}&table=${tableId}&tableNumber=${encodeURIComponent(order.table?.tableNumber || '')}`}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              + Add items
            </Link>
          ) : null}
        </div>
        <details className="min-w-0">
          <summary className="w-fit min-h-9 cursor-pointer rounded py-2 text-xs font-medium text-slate-600 hover:text-slate-900">
            More actions
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="neutral" size="sm" onClick={() => printStationTickets(order)}>
              <TicketIcon />
              Reprint kitchen ticket
            </Button>
            {canCancel ? (
              <Button variant="dangerOutline" size="sm" onClick={() => openCancellation(order)}>
                <CancelIcon />
                Cancel order
              </Button>
            ) : null}
          </div>
        </details>
      </div>
    );
  };

  const hasFilters = Boolean(filters.status || filters.orderType || initialTableFilter || filters.search.trim());
  const tableName = selectedTable?.tableNumber || initialTableLabel;
  const newOrderPath = initialTableFilter
    ? `/orders/create?table=${initialTableFilter}&tableNumber=${encodeURIComponent(tableName)}`
    : '/orders/create';

  return (
    <div className="space-y-6">
      <PageHeader
        title={initialTableFilter && tableName ? `Orders · Table ${tableName}` : 'Orders'}
        right={canCreateOrders ? (
          <Link
            to={newOrderPath}
            className="inline-flex min-h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            + New order
          </Link>
        ) : null}
      />

      <section className="app-card space-y-3 p-4 sm:p-5" aria-label="Order filters">
        <div className="flex flex-wrap gap-1.5" aria-label="Order status">
          {['', ...orderStages].map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={filters.status === status}
              onClick={() => setFilters((previous) => ({ ...previous, status }))}
              className={`min-h-9 rounded-lg px-3 text-sm font-medium transition-colors ${
                filters.status === status ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {status ? statusLabels[status] || status : 'All orders'}
            </button>
          ))}
        </div>
        <div className="grid items-start gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]">
          <Input
            type="search"
            aria-label="Search orders"
            placeholder="Search order number or item"
            value={filters.search}
            onChange={(event) => setFilters((previous) => ({ ...previous, search: event.target.value }))}
          />
          <Select
            aria-label="Service type"
            value={filters.orderType}
            options={[{ label: 'All service types', value: '' }, ...ORDER_TYPES.map((value) => ({
              label: value === 'DINE_IN' ? 'Dine-in' : 'Takeaway', value
            }))]}
            onChange={(event) => setFilters((previous) => ({ ...previous, orderType: event.target.value }))}
          />
          <Select
            aria-label="Filter by table"
            value={initialTableFilter}
            options={[
              { label: 'All tables', value: '' },
              ...(initialTableFilter && !selectedTable ? [{ label: tableName || 'Selected table', value: initialTableFilter }] : []),
              ...tables.map((table) => ({ label: table.tableNumber, value: table._id }))
            ]}
            onChange={(event) => changeTable(event.target.value)}
          />
          {hasFilters ? <Button variant="neutral" onClick={clearFilters}>Clear filters</Button> : null}
        </div>
      </section>

      {actionError || loadError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError || loadError}
          {loadError ? <Button size="sm" variant="neutral" onClick={() => load().catch(() => {})}>Retry</Button> : null}
        </div>
      ) : null}

      <section aria-label="Order list" aria-busy={loading}>
        <p role="status" className="mb-3 text-sm text-slate-500">
          {loading ? 'Loading orders…' : `${visibleOrders.length} ${visibleOrders.length === 1 ? 'order' : 'orders'}`}
        </p>
        {!loading && !loadError && !visibleOrders.length ? (
          <div className="app-card p-8 text-center">
            <p className="font-semibold text-slate-800">{hasFilters ? 'No orders match these filters' : 'No orders yet'}</p>
            {hasFilters ? <Button variant="neutral" className="mt-3" onClick={clearFilters}>Clear filters</Button> : null}
          </div>
        ) : null}
        <div className="space-y-7">
          {orderGroups.map(({ stage, label, orders: groupOrders }) => (
            <div key={stage || filters.status} className="space-y-3">
              {label ? (
                <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                  <h2 className="text-sm font-semibold text-slate-900">{label}</h2>
                  <span className="rounded-full bg-slate-200/65 px-2 py-0.5 text-xs tabular-nums text-slate-600">{groupOrders.length}</span>
                </div>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {groupOrders.map((order) => {
                  const status = order.status === 'SERVED' && order.orderType === 'TAKEAWAY' ? 'PACKED' : order.status;
                  const label = status === 'PACKED' ? 'Packed' : status === 'SERVED' ? 'Served' : statusLabels[status];
                  const showOrderStatus = order.paymentStatus !== 'PAID' || status !== 'COMPLETED';

                  return (
                    <article key={order._id} className="app-card flex min-w-0 flex-col gap-3 p-4 sm:p-5">
                      <header className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="break-words font-semibold text-slate-900">{order.orderNumber}</h3>
                          <p className="mt-0.5 text-sm text-slate-600">
                            {order.orderType === 'TAKEAWAY' ? 'Takeaway' : order.table?.tableNumber ? `Table ${order.table.tableNumber}` : 'Dine-in'}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{currency(order.total)}</p>
                      </header>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {showOrderStatus ? <StatusBadge value={status} label={label} /> : null}
                        {order.paymentStatus ? <StatusBadge value={order.paymentStatus} label={paymentLabels[order.paymentStatus]} /> : null}
                      </div>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(order.createdAt)} · {attendedByLabel(order)}
                      </p>
                      {renderItemProgress(order)}
                      {renderOrderActions(order)}
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      {cancellationOrder ? (
        <OrderCancellationDialog
          order={cancellationOrder}
          busy={cancellationBusy}
          error={cancellationError}
          onClose={() => {
            if (cancellationBusy) return;
            setCancellationOrder(null);
            setCancellationError('');
          }}
          onConfirm={confirmCancellation}
        />
      ) : null}
    </div>
  );
};

export default OrdersPage;
