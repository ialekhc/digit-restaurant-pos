import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { customerService, menuService, orderService, planService, tableService } from '../api/services';
import PageHeader from '../components/PageHeader';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import { FEATURE_KEYS, ORDER_TYPES } from '../utils/constants';
import { currency } from '../utils/format';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { printCreatedOrderJobs } from '../utils/directOrderPrinting';

const initialState = {
  orderType: 'DINE_IN',
  table: '',
  customer: '',
  discount: 0
};

const activeFlowStatuses = ['PENDING', 'PREPARING', 'READY', 'SERVED'];
const orderMenuTabs = [
  { label: 'Food', value: 'FOOD' },
  { label: 'Drinks', value: 'DRINK' }
];

const getMenuType = (item) => item.menuType || (item.kitchenSection === 'BAR' ? 'DRINK' : 'FOOD');
const getCategoryId = (item) => item.category?._id || item.category || '';
const getCategoryName = (item) => item.category?.name || 'Uncategorized';

const menuTypeLabels = {
  FOOD: 'Food',
  DRINK: 'Drink'
};

const orderItemSortOptions = [
  { label: 'Name: A–Z', value: 'name-asc' },
  { label: 'Name: Z–A', value: 'name-desc' },
  { label: 'Category', value: 'category-asc' },
  { label: 'Price: Low–High', value: 'price-asc' },
  { label: 'Price: High–Low', value: 'price-desc' }
];

const formatOrderType = (type) => type === 'DINE_IN' ? 'Dine-in' : 'Takeaway';

const OrderCreatePage = () => {
  const [searchParams] = useSearchParams();
  const tableFromUrl = searchParams.get('table') || '';
  const tableNumberFromUrl = searchParams.get('tableNumber') || '';
  const orderFromUrl = searchParams.get('order') || '';
  const didApplyTableContext = useRef(false);
  const ticketRef = useRef(null);

  const [tables, setTables] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [enabledFeatures, setEnabledFeatures] = useState(new Set());
  const [orderState, setOrderState] = useState(initialState);
  const [activeMenuType, setActiveMenuType] = useState('FOOD');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [menuSearchQuery, setMenuSearchQuery] = useState('');
  const [menuSortBy, setMenuSortBy] = useState('name-asc');
  const [items, setItems] = useState([]);
  const [expandedNoteIdx, setExpandedNoteIdx] = useState(null);
  const [targetOrderId, setTargetOrderId] = useState(orderFromUrl);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [tableResult, customerResult, menuResult, orderResult, planResult] = await Promise.allSettled([
      tableService.list(),
      customerService.list(),
      menuService.list({ available: true }),
      orderService.list(),
      planService.active()
    ]);

    setTables(tableResult.status === 'fulfilled' ? tableResult.value : []);
    setCustomers(customerResult.status === 'fulfilled' ? customerResult.value : []);
    setMenuItems(menuResult.status === 'fulfilled' ? menuResult.value : []);
    setOrders(orderResult.status === 'fulfilled' ? orderResult.value : []);
    setOrdersLoaded(orderResult.status === 'fulfilled');
    setEnabledFeatures(new Set(planResult.status === 'fulfilled' ? planResult.value?.enabledFeatureKeys || [] : []));

    const requiredFailures = [
      tableResult.status === 'rejected' ? 'tables' : '',
      menuResult.status === 'rejected' ? 'menu items' : ''
    ].filter(Boolean);

    if (requiredFailures.length) {
      setError(`Unable to load ${requiredFailures.join(' and ')} for order creation. Please check role permissions.`);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useAutoRefresh(load);

  useEffect(() => {
    if (!tableFromUrl || !tables.length || didApplyTableContext.current) return;
    const hasTable = tables.some((table) => table._id === tableFromUrl);
    if (hasTable) {
      setOrderState((prev) => ({
        ...prev,
        orderType: 'DINE_IN',
        table: tableFromUrl
      }));
    }
    didApplyTableContext.current = true;
  }, [tables, tableFromUrl]);

  const selectableTables = useMemo(() => {
    return tables.filter((table) => !['RESERVED', 'Unavailable'].includes(table.status));
  }, [tables]);

  const selectedTableActiveOrders = useMemo(() => {
    if (!orderState.table) return [];
    return orders.filter(
      (order) => order.table?._id === orderState.table && activeFlowStatuses.includes(order.status)
    );
  }, [orders, orderState.table]);

  useEffect(() => {
    if (!targetOrderId) return;
    const target = orders.find((order) => order._id === targetOrderId);
    if (!target || !activeFlowStatuses.includes(target.status)) return;
    const targetTableId = target.table?._id || target.table || '';
    setOrderState((prev) => (
      prev.orderType === target.orderType && prev.table === targetTableId
        ? prev
        : { ...prev, orderType: target.orderType, table: targetTableId }
    ));
  }, [orders, targetOrderId]);

  const orderTypeOptions = useMemo(() => {
    if (!enabledFeatures.size) return ORDER_TYPES;
    return ORDER_TYPES.filter((type) => {
      if (type === 'DINE_IN') return enabledFeatures.has(FEATURE_KEYS.DINE_IN_ORDERS);
      if (type === 'TAKEAWAY') return enabledFeatures.has(FEATURE_KEYS.TAKEAWAY_ORDERS);
      return false;
    });
  }, [enabledFeatures]);

  useEffect(() => {
    if (targetOrderId || !orderTypeOptions.length) return;
    if (!orderTypeOptions.includes(orderState.orderType)) {
      setOrderState((prev) => ({ ...prev, orderType: orderTypeOptions[0] }));
    }
  }, [orderTypeOptions, orderState.orderType, targetOrderId]);

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [items]);

  const total = useMemo(() => {
    return Math.max(0, subtotal - (targetOrderId ? 0 : Number(orderState.discount || 0)));
  }, [subtotal, orderState.discount, targetOrderId]);

  const totalItemCount = useMemo(() => {
    return items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  }, [items]);

  const cartQtyByMenuId = useMemo(() => {
    return items.reduce((acc, item) => {
      acc[item.menuItem] = (acc[item.menuItem] || 0) + Number(item.quantity || 0);
      return acc;
    }, {});
  }, [items]);

  const activeMenuItems = useMemo(() => {
    return menuItems.filter((item) => getMenuType(item) === activeMenuType);
  }, [activeMenuType, menuItems]);

  const categoryOptions = useMemo(() => {
    const categoriesById = new Map();
    activeMenuItems.forEach((item) => {
      const categoryId = getCategoryId(item);
      if (categoryId && !categoriesById.has(categoryId)) {
        categoriesById.set(categoryId, getCategoryName(item));
      }
    });

    return [...categoriesById.entries()]
      .sort((left, right) => left[1].localeCompare(right[1]))
      .map(([value, label]) => ({ value, label }));
  }, [activeMenuItems]);

  const visibleMenuItems = useMemo(() => {
    const query = menuSearchQuery.trim().toLocaleLowerCase();
    const filteredItems = activeMenuItems.filter((item) => {
      if (selectedCategory && getCategoryId(item) !== selectedCategory) return false;
      if (!query) return true;

      return [item.name, getCategoryName(item), item.description, item.price]
        .some((value) => String(value ?? '').toLocaleLowerCase().includes(query));
    });

    const compareText = (left, right) => String(left || '').localeCompare(String(right || ''), undefined, {
      numeric: true,
      sensitivity: 'base'
    });

    return filteredItems.sort((left, right) => {
      switch (menuSortBy) {
        case 'name-desc':
          return compareText(right.name, left.name);
        case 'category-asc':
          return compareText(getCategoryName(left), getCategoryName(right)) || compareText(left.name, right.name);
        case 'price-asc':
          return Number(left.price || 0) - Number(right.price || 0) || compareText(left.name, right.name);
        case 'price-desc':
          return Number(right.price || 0) - Number(left.price || 0) || compareText(left.name, right.name);
        case 'name-asc':
        default:
          return compareText(left.name, right.name);
      }
    });
  }, [activeMenuItems, menuSearchQuery, menuSortBy, selectedCategory]);

  const changeMenuType = (menuType) => {
    setActiveMenuType(menuType);
    setSelectedCategory('');
    setMenuSearchQuery('');
  };

  const quickAddItem = (menuItem) => {
    setError('');
    setSuccess('');
    setItems((prev) => {
      const index = prev.findIndex((x) => x.menuItem === menuItem._id && !x.notes);
      if (index >= 0) {
        const clone = [...prev];
        clone[index] = { ...clone[index], quantity: clone[index].quantity + 1 };
        return clone;
      }
      return [
        ...prev,
        {
          menuItem: menuItem._id,
          name: menuItem.name,
          price: menuItem.price,
          quantity: 1,
          notes: ''
        }
      ];
    });
  };

  const adjustItemQty = (idx, delta) => {
    setItems((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) {
        if (expandedNoteIdx === idx) setExpandedNoteIdx(null);
        return prev.filter((_, i) => i !== idx);
      }
      const clone = [...prev];
      clone[idx] = { ...target, quantity: nextQty };
      return clone;
    });
  };

  const updateItemNote = (idx, noteValue) => {
    setItems((prev) => {
      const clone = [...prev];
      if (!clone[idx]) return prev;
      clone[idx] = { ...clone[idx], notes: noteValue };
      return clone;
    });
  };

  const submitOrder = async () => {
    setError('');
    setSuccess('');
    if (!items.length) {
      setError('Please add at least one item to the order.');
      return;
    }

    if (!targetOrderId && orderState.orderType === 'DINE_IN' && !orderState.table) {
      setError('Please select a table for a dine-in order.');
      return;
    }

    setSaving(true);
    try {
      const created = targetOrderId
        ? await orderService.addItems(targetOrderId, { items })
        : await orderService.create({
            ...orderState,
            table: orderState.table || undefined,
            customer: orderState.customer || undefined,
            items,
            discount: Number(orderState.discount || 0)
          });
      setItems([]);
      setExpandedNoteIdx(null);
      setOrderState((prev) => ({
        ...prev,
        discount: 0
      }));
      setSuccess(`Order ${created.orderNumber} ${targetOrderId ? 'updated' : 'placed'}.`);
      try {
        const printResult = await printCreatedOrderJobs(created.printJobs || []);
        if (!printResult.totalCount) {
          setError('Order saved. No active printer is configured for its kitchen ticket.');
        } else if (printResult.printedCount !== printResult.totalCount) {
          setError('The kitchen ticket could not print. Retry it from Print Station.');
        }
      } catch {
        setError('The kitchen ticket could not print. Retry it from Print Station.');
      }
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create order');
    } finally {
      setSaving(false);
    }
  };

  const selectedTableName =
    tables.find((table) => table._id === orderState.table)?.tableNumber
    || (orderState.table && orderState.table === tableFromUrl ? tableNumberFromUrl : '');
  const targetOrder = orders.find((order) => order._id === targetOrderId && activeFlowStatuses.includes(order.status));
  const isAddingToOrder = Boolean(targetOrderId);
  const needsTable = !isAddingToOrder && orderState.orderType === 'DINE_IN' && !orderState.table;
  const canSubmit = items.length > 0 && !saving && !needsTable && (!isAddingToOrder || targetOrder);
  const changeService = (orderType) => {
    setTargetOrderId('');
    setOrderState((prev) => ({
      ...prev,
      orderType,
      table: orderType === 'TAKEAWAY' ? '' : prev.table
    }));
  };

  return (
    <div className="space-y-5 pb-20 lg:pb-0">
      <PageHeader
        title={isAddingToOrder ? 'Add items' : 'New Order'}
        right={
          <Link
            to={orderState.table
              ? `/orders?table=${orderState.table}&tableNumber=${encodeURIComponent(selectedTableName)}`
              : '/orders'}
            className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {orderState.table ? `Table ${selectedTableName} orders` : 'View orders'}
          </Link>
        }
      />

      <fieldset disabled={saving} className="app-card flex min-w-0 flex-wrap items-end gap-3 p-3 sm:p-4">
        {orderFromUrl && isAddingToOrder ? (
          <div>
            <p className="font-semibold text-slate-900">{targetOrder?.orderNumber || 'Selected order'}</p>
            <p className="text-sm text-slate-600">
              {targetOrder ? (selectedTableName ? `Table ${selectedTableName}` : formatOrderType(targetOrder.orderType)) : 'Check whether this order is still open.'}
            </p>
            {!targetOrder && ordersLoaded ? (
              <p role="alert" className="mt-1 text-sm text-rose-700">This order is no longer open for additions.</p>
            ) : null}
          </div>
        ) : (
          <>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Service type</p>
              <div className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
                {orderTypeOptions.map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={orderState.orderType === type}
                    onClick={() => changeService(type)}
                    className={`min-h-8 rounded-md px-3 text-sm font-medium transition-colors ${
                      orderState.orderType === type ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {formatOrderType(type)}
                  </button>
                ))}
              </div>
            </div>
            {orderState.orderType === 'DINE_IN' ? (
              <div className="min-w-36 flex-1 sm:max-w-52">
                <Select
                  id="order-table"
                  label="Table"
                  value={orderState.table}
                  options={[{ label: 'Choose a table', value: '' }].concat(selectableTables.map((table) => ({
                    label: `Table ${table.tableNumber}${table.status === 'OCCUPIED' ? ' · Occupied' : ''}`,
                    value: table._id
                  })))}
                  onChange={(event) => {
                    setTargetOrderId('');
                    setOrderState((prev) => ({ ...prev, table: event.target.value }));
                  }}
                />
              </div>
            ) : null}
            {orderState.orderType === 'DINE_IN' && selectedTableActiveOrders.length ? (
              <div className="w-full sm:w-auto">
                <Select
                  label="Send items to"
                  value={targetOrderId}
                  options={[
                    { value: '', label: 'A new order' },
                    ...selectedTableActiveOrders.map((order) => ({
                      value: order._id, label: `Existing order ${order.orderNumber}`
                    }))
                  ]}
                  onChange={(event) => setTargetOrderId(event.target.value)}
                />
              </div>
            ) : null}
          </>
        )}
      </fieldset>

      <div className="grid items-start gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Left: Menu Browser */}
        <div className="min-w-0 space-y-4 lg:col-span-7 xl:col-span-8">
          <div className="app-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {orderMenuTabs.map((tab) => {
                  const active = activeMenuType === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => changeMenuType(tab.value)}
                      className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs text-slate-500">
                {visibleMenuItems.length} of {activeMenuItems.length} items
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <Input
                type="search"
                aria-label="Search menu"
                placeholder={`Search ${menuTypeLabels[activeMenuType]?.toLowerCase() || 'menu'} items...`}
                value={menuSearchQuery}
                onChange={(e) => setMenuSearchQuery(e.target.value)}
              />
              <Select
                aria-label="Sort menu"
                value={menuSortBy}
                options={orderItemSortOptions}
                onChange={(e) => setMenuSortBy(e.target.value)}
              />
            </div>

            {categoryOptions.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={!selectedCategory}
                  onClick={() => setSelectedCategory('')}
                  className={`min-h-8 rounded-full px-3 py-1 text-xs font-medium transition ${
                    !selectedCategory
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All
                </button>
                {categoryOptions.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    aria-pressed={selectedCategory === cat.value}
                    onClick={() => setSelectedCategory(cat.value)}
                    className={`min-h-8 rounded-full px-3 py-1 text-xs font-medium transition ${
                      selectedCategory === cat.value
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="mt-5">
              {!activeMenuItems.length ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center text-sm text-slate-500">
                  No {(menuTypeLabels[activeMenuType] || 'menu').toLowerCase()} items available right now.
                </div>
              ) : !visibleMenuItems.length ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center text-sm text-slate-500">
                  No items match your search or category filter.
                </div>
              ) : (
                <div className="grid gap-2.5 min-[380px]:grid-cols-2 xl:grid-cols-3">
                  {visibleMenuItems.map((item) => {
                    const qtyInCart = cartQtyByMenuId[item._id] || 0;
                    return (
                      <button
                        key={item._id}
                        type="button"
                        aria-label={`Add ${item.name}, ${currency(item.price)}${qtyInCart ? `, ${qtyInCart} in order` : ''}`}
                        disabled={saving}
                        onClick={() => quickAddItem(item)}
                        className={`group relative flex min-h-24 flex-col justify-between rounded-xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-60 ${
                          qtyInCart > 0
                            ? 'border-brand-400 bg-brand-50/40 ring-1 ring-brand-400/30'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 group-hover:text-brand-700">
                              {item.name}
                            </p>
                            {qtyInCart > 0 ? (
                              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white tabular-nums">
                                {qtyInCart}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">{getCategoryName(item)}</p>
                        </div>

                        <div className="mt-3 flex items-center justify-between pt-2">
                          <span className="text-sm font-semibold text-slate-900 tabular-nums">
                            {currency(item.price)}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 transition group-hover:bg-brand-600 group-hover:text-white">
                            + Add
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Sticky Order Ticket */}
        <section ref={ticketRef} tabIndex={-1} aria-label="Current order" className="min-w-0 scroll-mt-20 lg:sticky lg:top-20 lg:col-span-5 xl:col-span-4">
          <div className="app-card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Current Order</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                  {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
                </span>
              </div>

            </div>

            {/* Cart Items */}
            <fieldset disabled={saving} className="max-h-[340px] min-w-0 divide-y divide-slate-100 overflow-y-auto px-5">
              {!items.length ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Add items from the menu to get started.
                </div>
              ) : (
                items.map((item, idx) => (
                  <div key={`${item.menuItem}-${idx}`} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {currency(item.price)} each
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-slate-900 tabular-nums">
                        {currency(item.price * item.quantity)}
                      </p>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          onClick={() => adjustItemQty(idx, -1)}
                          className="px-2.5 py-1 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          aria-label={`Decrease ${item.name}`}
                        >
                          −
                        </button>
                        <span className="min-w-7 text-center text-xs font-semibold text-slate-900 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustItemQty(idx, 1)}
                          className="px-2.5 py-1 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          aria-label={`Increase ${item.name}`}
                        >
                          +
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedNoteIdx(expandedNoteIdx === idx ? null : idx)}
                          className="text-xs font-medium text-slate-500 transition hover:text-slate-900"
                        >
                          {item.notes ? 'Edit note' : '+ Note'}
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustItemQty(idx, -item.quantity)}
                          className="text-xs font-medium text-rose-600 transition hover:text-rose-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {expandedNoteIdx === idx || item.notes ? (
                      <input
                        type="text"
                        aria-label={`Special instructions for ${item.name}`}
                        placeholder="Special instructions (e.g. less spicy, no ice)"
                        value={item.notes}
                        onChange={(e) => updateItemNote(idx, e.target.value)}
                        className="mt-2 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:border-brand-500 focus:bg-white"
                      />
                    ) : null}
                  </div>
                ))
              )}
            </fieldset>

            {/* Totals & Action */}
            <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-4">
              {!isAddingToOrder ? (
                <details className="mb-3">
                  <summary className="w-fit cursor-pointer rounded py-1 text-sm font-medium text-slate-600 hover:text-slate-900">
                    Customer and discount
                  </summary>
                  <fieldset disabled={saving} className="mt-2 space-y-2">
                    <Select
                      label="Customer"
                      value={orderState.customer}
                      options={[{ label: 'Walk-in guest', value: '' }].concat(
                        customers.map((customer) => ({ label: customer.phone ? `${customer.name} (${customer.phone})` : customer.name, value: customer._id }))
                      )}
                      onChange={(event) => setOrderState((prev) => ({ ...prev, customer: event.target.value }))}
                    />
                    <Input
                      label="Discount (NPR)"
                      type="number"
                      min="0"
                      step="0.01"
                      value={orderState.discount}
                      onChange={(event) => setOrderState((prev) => ({ ...prev, discount: event.target.value }))}
                    />
                  </fieldset>
                </details>
              ) : null}
              <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-base font-semibold text-slate-900">
                <span>{isAddingToOrder ? 'Items total' : 'Total'}</span>
                <span className="text-lg tabular-nums text-brand-700">{currency(total)}</span>
              </div>
              {needsTable && items.length ? (
                <button
                  type="button"
                  className="mt-2 text-sm font-medium text-brand-700 hover:underline"
                  onClick={() => document.getElementById('order-table')?.focus()}
                >
                  Choose a table to place this order
                </button>
              ) : null}

              {error ? (
                <div role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </div>
              ) : null}
              {success ? (
                <div role="status" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                  {success}
                </div>
              ) : null}

              <Button
                className="mt-4 w-full py-2.5"
                size="lg"
                onClick={submitOrder}
                disabled={!canSubmit}
              >
                {saving ? 'Saving order…' : isAddingToOrder ? 'Add items to order' : 'Place order'}
              </Button>
            </div>
          </div>
        </section>
      </div>

      {items.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'} in order
              </p>
              <p className="text-base font-semibold text-slate-900 tabular-nums">{currency(total)}</p>
            </div>
            <Button
              type="button"
              onClick={() => {
                ticketRef.current?.focus({ preventScroll: true });
                ticketRef.current?.scrollIntoView({ block: 'start' });
              }}
            >
              Review order
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default OrderCreatePage;
