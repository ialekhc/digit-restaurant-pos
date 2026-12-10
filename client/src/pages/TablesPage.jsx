import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../api/axios';
import { menuService, orderService, paymentService, tableService } from '../api/services';
import Panel from '../components/ui/Panel';
import PageHeader from '../components/PageHeader';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Button from '../components/ui/Button';
import StatusBadge from '../components/StatusBadge';
import OrderCancellationDialog from '../components/OrderCancellationDialog';
import { usePermissions } from '../hooks/usePermissions';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { PERMISSIONS, TABLE_STATUSES } from '../utils/constants';
import { currency } from '../utils/format';
import { printCreatedOrderJobs } from '../utils/directOrderPrinting';

const roundMoney = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
const paymentOrderId = (payment) => (typeof payment?.order === 'string' ? payment.order : payment?.order?._id || '');

const defaultForm = {
  tableNumber: '',
  seatingCapacity: 2,
  status: 'AVAILABLE'
};

const activeOrderStatuses = ['PENDING', 'PREPARING', 'READY', 'SERVED'];

const statusPriority = {
  AVAILABLE: 1,
  OCCUPIED: 2,
  RESERVED: 3,
  Unavailable: 4
};

const tableBoxClass = {
  AVAILABLE: 'border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50',
  OCCUPIED: 'border-amber-400 bg-amber-100 text-amber-950 hover:border-amber-500 hover:bg-amber-200/70',
  RESERVED: 'border-blue-400 bg-blue-100 text-blue-950 hover:border-blue-500 hover:bg-blue-200/70',
  Unavailable: 'border-rose-400 bg-rose-100 text-rose-950 hover:border-rose-500 hover:bg-rose-200/70'
};

const statusSwatchClass = {
  AVAILABLE: 'border border-slate-300 bg-white',
  OCCUPIED: 'border border-amber-400 bg-amber-100',
  RESERVED: 'border border-blue-400 bg-blue-100',
  Unavailable: 'border border-rose-400 bg-rose-100'
};

const statusFilterLabels = {
  ALL: 'All',
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  RESERVED: 'Reserved',
  Unavailable: 'Unavailable'
};

const tableSortOptions = [
  { label: 'Status, then Table Number', value: 'status-asc' },
  { label: 'Table Number: Low to High', value: 'number-asc' },
  { label: 'Table Number: High to Low', value: 'number-desc' },
  { label: 'Capacity: Low to High', value: 'capacity-asc' },
  { label: 'Capacity: High to Low', value: 'capacity-desc' },
  { label: 'Active Orders: High to Low', value: 'orders-desc' }
];

const tableNumberValue = (tableNumber) => {
  const numeric = String(tableNumber || '').match(/\d+/);
  return numeric ? Number(numeric[0]) : Number.MAX_SAFE_INTEGER;
};

const compareTableNumbers = (left, right) => {
  const numericDifference = tableNumberValue(left) - tableNumberValue(right);
  if (numericDifference !== 0) return numericDifference;
  return String(left || '').localeCompare(String(right || ''), undefined, { numeric: true, sensitivity: 'base' });
};

const getTableAlphabet = (tableNumber) => {
  const match = String(tableNumber || '').trim().match(/^[a-z]/i);
  return match ? match[0].toUpperCase() : '';
};

const transferItemKey = (orderId, itemId) => `${orderId}:${itemId}`;

const transferItemType = (item) => {
  if (item.menuType === 'COMBO_PLATTER') return 'COMBO PLATTER';
  if (item.kitchenSection === 'BAR' || item.preparationStation === 'BAR') return 'DRINK';
  if (item.kitchenSection === 'SMOKE' || item.preparationStation === 'SMOKE') return 'SMOKE';
  return 'FOOD';
};

const SvgIcon = ({ children, className = 'h-4 w-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const EditIcon = () => (
  <SvgIcon>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </SvgIcon>
);

const DeleteIcon = () => (
  <SvgIcon>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6l-1 14H6L5 6" />
    <path d="M10 11v5" />
    <path d="M14 11v5" />
  </SvgIcon>
);

const ScanIcon = () => (
  <SvgIcon>
    <path d="M4 7V5a1 1 0 0 1 1-1h2" />
    <path d="M17 4h2a1 1 0 0 1 1 1v2" />
    <path d="M20 17v2a1 1 0 0 1-1 1h-2" />
    <path d="M7 20H5a1 1 0 0 1-1-1v-2" />
    <path d="M7 8h3v3H7z" />
    <path d="M14 8h3v3h-3z" />
    <path d="M7 14h3v3H7z" />
    <path d="M14 14h1.5" />
    <path d="M17 14v3h-3" />
  </SvgIcon>
);

const TablesPage = () => {
  const { hasAnyPermission } = usePermissions();
  const [tables, setTables] = useState([]);
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [form, setForm] = useState(defaultForm);
  const [editingId, setEditingId] = useState('');
  const [error, setError] = useState('');
  const [transferFromTableId, setTransferFromTableId] = useState('');
  const [transferToTableId, setTransferToTableId] = useState('');
  const [transferItemQuantities, setTransferItemQuantities] = useState({});
  const [transferMessage, setTransferMessage] = useState('');
  const [transferError, setTransferError] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [bulkAdding, setBulkAdding] = useState(false);
  const [qrTable, setQrTable] = useState(null);
  const [qrVersion, setQrVersion] = useState('0');
  const [qrLoading, setQrLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [tableSortBy, setTableSortBy] = useState('status-asc');
  const [showTableForm, setShowTableForm] = useState(false);
  const [showTransferPanel, setShowTransferPanel] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState('');
  const [showTableOrdersModal, setShowTableOrdersModal] = useState(false);
  const [tableOrderBusyId, setTableOrderBusyId] = useState('');
  const [tableOrderError, setTableOrderError] = useState('');
  const [tableOrderSuccess, setTableOrderSuccess] = useState('');
  const [addingToOrderId, setAddingToOrderId] = useState('');
  const [addItemMenuId, setAddItemMenuId] = useState('');
  const [addItemQty, setAddItemQty] = useState(1);
  const [cancellationOrder, setCancellationOrder] = useState(null);
  const [cancellationBusy, setCancellationBusy] = useState(false);
  const [cancellationError, setCancellationError] = useState('');
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [payoutMethod, setPayoutMethod] = useState('CASH');
  const [payoutDiscountPercent, setPayoutDiscountPercent] = useState('');
  const [payoutAmountPaid, setPayoutAmountPaid] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const [payoutError, setPayoutError] = useState('');
  const [payoutSuccess, setPayoutSuccess] = useState('');
  const canManageTables = hasAnyPermission([PERMISSIONS.TABLE_MANAGE]);
  const canPlaceOrders = hasAnyPermission([PERMISSIONS.ORDER_CREATE]);
  const canUpdateOrders = hasAnyPermission([PERMISSIONS.ORDER_UPDATE]);
  const canCancelOrders = hasAnyPermission([PERMISSIONS.ORDER_CANCEL]);
  const canTransferTables = hasAnyPermission([PERMISSIONS.ORDER_TRANSFER]);
  const canCollectPayments = hasAnyPermission([PERMISSIONS.PAYMENT_COLLECT]);

  const load = async () => {
    const [tableRes, orderRes, paymentRes, menuRes] = await Promise.allSettled([
      tableService.list(),
      orderService.list({ orderType: 'DINE_IN' }),
      paymentService.list(),
      menuService.list({ available: true })
    ]);
    if (tableRes.status === 'fulfilled') setTables(tableRes.value);
    if (orderRes.status === 'fulfilled') setOrders(orderRes.value);
    if (paymentRes.status === 'fulfilled') setPayments(paymentRes.value);
    if (menuRes.status === 'fulfilled') setMenuItems(menuRes.value);
  };

  useEffect(() => {
    load();
  }, []);

  useAutoRefresh(load);

  const sortedTables = useMemo(() => {
    return [...tables].sort((a, b) => {
      const statusSort = (statusPriority[a.status] || 99) - (statusPriority[b.status] || 99);
      if (statusSort !== 0) return statusSort;
      return compareTableNumbers(a.tableNumber, b.tableNumber);
    });
  }, [tables]);

  const statusCounts = useMemo(() => {
    return TABLE_STATUSES.reduce((acc, status) => {
      acc[status] = tables.filter((table) => table.status === status).length;
      return acc;
    }, {});
  }, [tables]);

  const activeOrders = useMemo(() => {
    return orders.filter((order) => activeOrderStatuses.includes(order.status));
  }, [orders]);

  const activeOrderCountByTable = useMemo(() => {
    return activeOrders.reduce((acc, order) => {
      const tableId = order.table?._id;
      if (!tableId) return acc;
      acc[tableId] = (acc[tableId] || 0) + 1;
      return acc;
    }, {});
  }, [activeOrders]);

  const tableAlphabetOptions = useMemo(() => {
    const alphabets = [...new Set(tables.map((table) => getTableAlphabet(table.tableNumber)).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));

    return [
      { label: 'Show All Table Alphabets', value: 'prefix:ALL' },
      ...alphabets.map((alphabet) => ({
        label: `Show ${alphabet} Tables`,
        value: `prefix:${alphabet}`
      }))
    ];
  }, [tables]);

  useEffect(() => {
    if (!tableSortBy.startsWith('prefix:')) return;
    if (!tableAlphabetOptions.some((option) => option.value === tableSortBy)) {
      setTableSortBy('prefix:ALL');
    }
  }, [tableAlphabetOptions, tableSortBy]);

  const visibleTables = useMemo(() => {
    const query = tableSearchQuery.trim().toLocaleLowerCase();
    const selectedAlphabet = tableSortBy.startsWith('prefix:') ? tableSortBy.slice('prefix:'.length) : 'ALL';
    const filteredTables = tables.filter((table) => {
      if (statusFilter !== 'ALL' && table.status !== statusFilter) return false;
      if (selectedAlphabet !== 'ALL' && getTableAlphabet(table.tableNumber) !== selectedAlphabet) return false;
      if (!query) return true;

      const activeOrderCount = activeOrderCountByTable[table._id] || 0;
      return [
        table.tableNumber,
        table.status,
        statusFilterLabels[table.status],
        table.seatingCapacity,
        activeOrderCount,
        `${table.seatingCapacity} guests`,
        `${activeOrderCount} active orders`
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query));
    });

    return filteredTables.sort((left, right) => {
      switch (tableSortBy) {
        case 'number-asc':
          return compareTableNumbers(left.tableNumber, right.tableNumber);
        case 'number-desc':
          return compareTableNumbers(right.tableNumber, left.tableNumber);
        case 'capacity-asc':
          return Number(left.seatingCapacity || 0) - Number(right.seatingCapacity || 0)
            || compareTableNumbers(left.tableNumber, right.tableNumber);
        case 'capacity-desc':
          return Number(right.seatingCapacity || 0) - Number(left.seatingCapacity || 0)
            || compareTableNumbers(left.tableNumber, right.tableNumber);
        case 'orders-desc':
          return (activeOrderCountByTable[right._id] || 0) - (activeOrderCountByTable[left._id] || 0)
            || compareTableNumbers(left.tableNumber, right.tableNumber);
        case 'status-asc':
        default:
          return (statusPriority[left.status] || 99) - (statusPriority[right.status] || 99)
            || compareTableNumbers(left.tableNumber, right.tableNumber);
      }
    });
  }, [activeOrderCountByTable, statusFilter, tableSearchQuery, tableSortBy, tables]);

  const transferTargets = useMemo(() => {
    return sortedTables.filter((table) => table._id !== transferFromTableId && table.status === 'AVAILABLE');
  }, [sortedTables, transferFromTableId]);

  const sourceTableForTransfer = useMemo(() => {
    return tables.find((table) => table._id === transferFromTableId);
  }, [tables, transferFromTableId]);

  const sourceOrdersForTransfer = useMemo(() => {
    return activeOrders.filter((order) => order.table?._id === transferFromTableId);
  }, [activeOrders, transferFromTableId]);

  const sourceItemsForTransfer = useMemo(() => {
    return sourceOrdersForTransfer.flatMap((order) => (
      (order.items || []).map((item) => ({ order, item }))
    ));
  }, [sourceOrdersForTransfer]);

  const selectedTransferQuantity = Object.values(transferItemQuantities).reduce(
    (sum, quantity) => sum + Number(quantity || 0),
    0
  );
  const sourceTotalQuantity = sourceItemsForTransfer.reduce(
    (sum, { item }) => sum + Number(item.quantity || 0),
    0
  );

  const allSourceItemsSelected = sourceItemsForTransfer.length > 0
    && sourceItemsForTransfer.every(({ order, item }) => (
      Number(transferItemQuantities[transferItemKey(order._id, item._id)] || 0) === Number(item.quantity || 0)
    ));

  const selectTransferSource = (tableId) => {
    setTransferFromTableId(tableId);
    setTransferToTableId('');
    setTransferItemQuantities({});
    setTransferMessage('');
    setTransferError('');
  };

  const onTransferTable = async () => {
    setError('');
    setTransferMessage('');
    setTransferError('');

    if (!transferFromTableId || !transferToTableId) {
      setTransferError('Please select source and target table for transfer');
      return;
    }

    if (selectedTransferQuantity <= 0) {
      setTransferError('Please select at least one item to transfer');
      return;
    }

    setTransferring(true);
    try {
      const itemSelections = sourceOrdersForTransfer
        .map((order) => ({
          orderId: order._id,
          items: (order.items || [])
            .map((item) => ({
              itemId: item._id,
              quantity: Number(transferItemQuantities[transferItemKey(order._id, item._id)] || 0)
            }))
            .filter((item) => item.quantity > 0)
        }))
        .filter((selection) => selection.items.length > 0);
      const result = await tableService.transfer(transferFromTableId, transferToTableId, itemSelections);
      setTransferMessage(result.message || 'Table transferred successfully');
      setTransferFromTableId('');
      setTransferToTableId('');
      setTransferItemQuantities({});
      await load();
    } catch (err) {
      setTransferError(err.response?.data?.message || 'Unable to transfer selected items');
    } finally {
      setTransferring(false);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.tableNumber || !form.seatingCapacity) {
      setError('Table number and seating capacity are required');
      return;
    }

    try {
      setTransferMessage('');
      if (editingId) {
        await tableService.update(editingId, {
          ...form,
          seatingCapacity: Number(form.seatingCapacity)
        });
      } else {
        await tableService.create({
          ...form,
          seatingCapacity: Number(form.seatingCapacity)
        });
      }
      setEditingId('');
      setForm(defaultForm);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save table');
    }
  };

  const onAdd10Tables = async () => {
    setError('');
    setTransferMessage('');
    setBulkAdding(true);
    try {
      const usedNumbers = new Set(
        tables
          .map((table) => {
            const match = String(table.tableNumber || '').match(/\d+/);
            return match ? Number(match[0]) : null;
          })
          .filter((value) => Number.isFinite(value))
      );
      const currentMax = usedNumbers.size ? Math.max(...usedNumbers) : 0;
      const payloads = [];
      for (let index = 1; index <= 10; index += 1) {
        let next = currentMax + index;
        while (usedNumbers.has(next)) {
          next += 1;
        }
        usedNumbers.add(next);
        payloads.push({
          tableNumber: `T-${next}`,
          seatingCapacity: 4,
          status: 'AVAILABLE'
        });
      }

      await Promise.all(payloads.map((payload) => tableService.create(payload)));
      await load();
      setTransferMessage('10 new tables have been added successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to add 10 tables');
    } finally {
      setBulkAdding(false);
    }
  };

  const qrUrlForTable = (tableId, menuVersion) =>
    `${window.location.origin}/scan/${tableId}${menuVersion ? `?mv=${encodeURIComponent(menuVersion)}` : ''}`;
  const qrImageUrlForTable = (tableId) =>
    `https://api.qrserver.com/v1/create-qr-code/?size=420x420&data=${encodeURIComponent(qrUrlForTable(tableId, qrVersion))}`;

  const openQrForTable = async (table) => {
    setError('');
    setQrLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/public/qr-meta/${table._id}`);
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.message || 'Unable to prepare QR');
      }
      setQrVersion(payload?.data?.menuVersion || '0');
      setQrTable(table);
    } catch (err) {
      setError(err.message || 'Unable to prepare QR');
    } finally {
      setQrLoading(false);
    }
  };

  const editTable = (table) => {
    setEditingId(table._id);
    setShowTableForm(true);
    setForm({
      tableNumber: table.tableNumber,
      seatingCapacity: table.seatingCapacity,
      status: table.status
    });
  };

  const deleteTable = async (table) => {
    if (!window.confirm('Delete this table?')) return;
    try {
      await tableService.remove(table._id);
      if (selectedTableId === table._id) setSelectedTableId('');
      setError('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to delete table');
    }
  };

  const selectedTable = useMemo(
    () => tables.find((table) => table._id === selectedTableId) || null,
    [tables, selectedTableId]
  );

  const paidOrderIds = useMemo(
    () => new Set(payments.map((payment) => paymentOrderId(payment)).filter(Boolean)),
    [payments]
  );

  const selectedTableOrders = useMemo(() => {
    if (!selectedTable) return [];
    return orders.filter(
      (order) =>
        order.table?._id === selectedTable._id &&
        !paidOrderIds.has(order._id) &&
        !['CANCELLED', 'COMPLETED'].includes(order.status)
    );
  }, [orders, paidOrderIds, selectedTable]);

  const selectedTableBillableOrders = useMemo(
    () => selectedTableOrders.filter((order) => ['READY', 'SERVED'].includes(order.status)),
    [selectedTableOrders]
  );

  const selectedTablePendingOrders = useMemo(
    () => selectedTableOrders.filter((order) => !['READY', 'SERVED'].includes(order.status)),
    [selectedTableOrders]
  );

  const parsedPayoutDiscount = Number(payoutDiscountPercent || 0);
  const validPayoutDiscount =
    Number.isFinite(parsedPayoutDiscount) && parsedPayoutDiscount >= 0
      ? Math.min(parsedPayoutDiscount, 100)
      : 0;

  const getOrderSubtotal = (order) => {
    const itemSubtotal = (order.items || []).reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
    return roundMoney(Number(order.subtotal ?? itemSubtotal));
  };

  const getOrderPayableTotal = (order) => {
    const subtotal = getOrderSubtotal(order);
    if (payoutDiscountPercent === '') return roundMoney(Number(order.total ?? subtotal));
    return roundMoney(Math.max(0, subtotal * (1 - validPayoutDiscount / 100)));
  };

  const payoutSubtotal = useMemo(
    () => roundMoney(selectedTableBillableOrders.reduce((sum, order) => sum + getOrderSubtotal(order), 0)),
    [selectedTableBillableOrders]
  );

  const payoutTotal = useMemo(
    () => roundMoney(selectedTableBillableOrders.reduce((sum, order) => sum + getOrderPayableTotal(order), 0)),
    [selectedTableBillableOrders, payoutDiscountPercent, validPayoutDiscount]
  );

  const payoutDiscountAmount = roundMoney(Math.max(0, payoutSubtotal - payoutTotal));
  const enteredPayoutAmount = Number(payoutAmountPaid);
  const payoutChangeAmount = roundMoney(
    Number.isFinite(enteredPayoutAmount) ? Math.max(0, enteredPayoutAmount - payoutTotal) : 0
  );

  const openPayoutForTable = () => {
    setPayoutError('');
    setPayoutSuccess('');
    setPayoutMethod('CASH');
    setPayoutDiscountPercent('');
    setPayoutAmountPaid(payoutTotal ? String(payoutTotal) : '');
    setShowPayoutModal(true);
  };

  const submitTablePayout = async () => {
    if (!selectedTable) return;
    setPayoutError('');
    setPayoutSuccess('');

    if (!selectedTableBillableOrders.length) {
      setPayoutError('No READY or SERVED unpaid orders found for this table.');
      return;
    }

    const numericAmountPaid = Number(payoutAmountPaid);
    if (!Number.isFinite(numericAmountPaid) || numericAmountPaid < payoutTotal) {
      setPayoutError(`Paid amount must be at least ${currency(payoutTotal)}.`);
      return;
    }

    setPayoutSubmitting(true);
    try {
      const createdPayments = [];
      const billGroupId =
        selectedTableBillableOrders.length > 1
          ? `TABLE-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
          : '';

      for (const [index, order] of selectedTableBillableOrders.entries()) {
        const orderTotal = getOrderPayableTotal(order);
        const isLastOrder = index === selectedTableBillableOrders.length - 1;
        let splitPaid = orderTotal;
        if (isLastOrder && numericAmountPaid > payoutTotal) {
          splitPaid = roundMoney(splitPaid + numericAmountPaid - payoutTotal);
        }

        const payload = {
          order: order._id,
          tableNumber: selectedTable.tableNumber,
          paymentMethod: payoutMethod,
          amountPaid: splitPaid,
          paymentStatus: 'PAID',
          billGroupId,
          billGroupTableNumber: selectedTable.tableNumber,
          billGroupOrderCount: selectedTableBillableOrders.length
        };
        if (payoutDiscountPercent !== '') payload.discountPercent = validPayoutDiscount;

        createdPayments.push(await paymentService.create(payload));
      }

      const billNumbers = createdPayments.map((p) => p.billNumber).filter(Boolean).join(', ');
      setPayoutSuccess(`Paid via ${payoutMethod}${billNumbers ? ` · Bill ${billNumbers}` : ''}`);
      setPayoutAmountPaid('');
      setPayoutDiscountPercent('');
      await load();
    } catch (err) {
      setPayoutError(err.response?.data?.message || 'Unable to complete payout');
    } finally {
      setPayoutSubmitting(false);
    }
  };

  const openTableOrdersModal = () => {
    setTableOrderError('');
    setTableOrderSuccess('');
    setAddingToOrderId('');
    setAddItemMenuId('');
    setAddItemQty(1);
    setShowTableOrdersModal(true);
  };

  const handleServeItem = async (orderId, itemIndex, quantity = 1) => {
    setTableOrderError('');
    setTableOrderSuccess('');
    setTableOrderBusyId(orderId);
    try {
      await orderService.updateStatus(orderId, 'SERVED', { itemIndex, quantity });
      setTableOrderSuccess('Marked as served.');
      await load();
    } catch (err) {
      setTableOrderError(err.response?.data?.message || 'Unable to mark item served');
    } finally {
      setTableOrderBusyId('');
    }
  };

  const handleServeAllReady = async (order) => {
    setTableOrderError('');
    setTableOrderSuccess('');
    setTableOrderBusyId(order._id);
    try {
      const readyItems = (order.items || [])
        .map((item, idx) => ({
          idx,
          remaining: Math.max(0, Number(item.readyQuantity || 0) - Number(item.servedQuantity || 0))
        }))
        .filter((x) => x.remaining > 0);

      if (readyItems.length > 0) {
        for (const entry of readyItems) {
          await orderService.updateStatus(order._id, 'SERVED', { itemIndex: entry.idx, quantity: entry.remaining });
        }
      } else {
        await orderService.updateStatus(order._id, 'SERVED');
      }
      setTableOrderSuccess(`Order ${order.orderNumber} marked as served.`);
      await load();
    } catch (err) {
      setTableOrderError(err.response?.data?.message || 'Unable to mark order served');
    } finally {
      setTableOrderBusyId('');
    }
  };

  const handleAddItemToOrder = async (orderId) => {
    setTableOrderError('');
    setTableOrderSuccess('');
    if (!addItemMenuId) {
      setTableOrderError('Please select a menu item to add.');
      return;
    }
    const menuItem = menuItems.find((item) => item._id === addItemMenuId);
    if (!menuItem) return;

    const qty = Math.max(1, Number(addItemQty || 1));
    setTableOrderBusyId(orderId);
    try {
      const updated = await orderService.addItems(orderId, {
        items: [
          {
            menuItem: menuItem._id,
            name: menuItem.name,
            price: menuItem.price,
            quantity: qty,
            notes: ''
          }
        ]
      });
      await printCreatedOrderJobs(updated.printJobs || []);
      setTableOrderSuccess(`Added ${qty}× ${menuItem.name} and printed KOT.`);
      setAddItemMenuId('');
      setAddItemQty(1);
      setAddingToOrderId('');
      await load();
    } catch (err) {
      setTableOrderError(err.response?.data?.message || 'Unable to add item to order');
    } finally {
      setTableOrderBusyId('');
    }
  };

  const confirmTableOrderCancellation = async ({ mode, reason, items }) => {
    if (!cancellationOrder) return;
    setCancellationBusy(true);
    setCancellationError('');
    try {
      const cancelled =
        mode === 'ORDER'
          ? await orderService.cancel(cancellationOrder._id, reason)
          : await orderService.cancelItems(cancellationOrder._id, items, reason);
      await printCreatedOrderJobs(cancelled.printJobs || []);
      setCancellationOrder(null);
      setTableOrderSuccess(mode === 'ORDER' ? `Order ${cancellationOrder.orderNumber} cancelled.` : 'Selected items removed.');
      await load();
    } catch (err) {
      setCancellationError(err?.response?.data?.message || 'Unable to delete/cancel order.');
    } finally {
      setCancellationBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tables"
        subtitle="Select a table to take an order, view active orders, or update status."
        right={
          <>
            {canTransferTables ? (
              <Button
                type="button"
                variant={showTransferPanel ? 'secondary' : 'neutral'}
                onClick={() => setShowTransferPanel((prev) => !prev)}
              >
                {showTransferPanel ? 'Close Transfer' : 'Transfer Table'}
              </Button>
            ) : null}
            {canManageTables ? (
              <>
                <Button type="button" variant="neutral" onClick={onAdd10Tables} disabled={bulkAdding}>
                  {bulkAdding ? 'Adding...' : '+10 Tables'}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (showTableForm && editingId) {
                      setEditingId('');
                      setForm(defaultForm);
                    }
                    setShowTableForm((prev) => !prev);
                  }}
                >
                  {showTableForm ? 'Close Form' : '+ Add Table'}
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      ) : null}

      {canManageTables && showTableForm ? (
        <Panel title={editingId ? 'Edit Table' : 'Add Table'}>
          <form
            className="grid gap-3 md:grid-cols-3"
            onSubmit={async (e) => {
              await onSubmit(e);
              setShowTableForm(false);
            }}
          >
            <Input label="Table Number" value={form.tableNumber} onChange={(e) => setForm((p) => ({ ...p, tableNumber: e.target.value }))} />
            <Input label="Seating Capacity" type="number" min={1} value={form.seatingCapacity} onChange={(e) => setForm((p) => ({ ...p, seatingCapacity: e.target.value }))} />
            <Select
              label="Status"
              options={TABLE_STATUSES.map((x) => ({ label: x, value: x }))}
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            />
            <div className="flex gap-2 md:col-span-3">
              <Button type="submit">{editingId ? 'Update Table' : 'Save Table'}</Button>
              <Button
                type="button"
                variant="neutral"
                onClick={() => {
                  setEditingId('');
                  setForm(defaultForm);
                  setShowTableForm(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {['ALL', ...TABLE_STATUSES].map((status) => {
              const isActive = statusFilter === status;
              const count = status === 'ALL' ? tables.length : statusCounts[status] || 0;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status !== 'ALL' ? (
                    <span className={`h-2.5 w-2.5 rounded-sm ${statusSwatchClass[status]}`} aria-hidden="true" />
                  ) : null}
                  <span>{statusFilterLabels[status]} ({count})</span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500">
            Click any table to view details · {visibleTables.length} of {tables.length}
          </span>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <Input
            type="search"
            placeholder="Search table number..."
            value={tableSearchQuery}
            onChange={(e) => setTableSearchQuery(e.target.value)}
          />
          <Select
            options={tableAlphabetOptions.concat(tableSortOptions)}
            value={tableSortBy}
            onChange={(e) => setTableSortBy(e.target.value)}
          />
        </div>

        {canTransferTables && showTransferPanel ? (
          <div className="mb-5 rounded-xl border border-brand-200 bg-brand-50/60 p-4">
            <h4 className="text-sm font-semibold text-brand-900">Transfer Table</h4>
            <p className="mt-1 text-xs text-brand-800">
              Choose particular food, drink, or smoke items—or select all items—to move between tables.
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <Select
                label="From Table"
                value={transferFromTableId}
                options={[
                  { label: 'Select source table', value: '' },
                  ...sortedTables
                    .filter((table) => (activeOrderCountByTable[table._id] || 0) > 0)
                    .map((table) => ({
                      label: `${table.tableNumber} (${activeOrderCountByTable[table._id]} active order(s))`,
                      value: table._id
                    }))
                ]}
                onChange={(e) => {
                  selectTransferSource(e.target.value);
                }}
              />

              <Select
                label="To Table"
                value={transferToTableId}
                options={[
                  { label: 'Select target table', value: '' },
                  ...transferTargets.map((table) => ({
                    label: `${table.tableNumber} (${table.status})`,
                    value: table._id
                  }))
                ]}
                onChange={(e) => {
                  setTransferToTableId(e.target.value);
                  setTransferMessage('');
                  setTransferError('');
                }}
                disabled={!transferFromTableId}
              />

              <div className="flex items-end gap-2">
                <Button
                  className="w-full"
                  onClick={onTransferTable}
                  disabled={transferring || !transferFromTableId || !transferToTableId || selectedTransferQuantity <= 0}
                >
                  {transferring ? 'Transferring...' : 'Transfer Now'}
                </Button>
                {transferFromTableId ? (
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={() => {
                      selectTransferSource('');
                    }}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
            </div>

            {sourceTableForTransfer ? (
              <div className="mt-3 rounded-xl border border-brand-200 bg-white/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-brand-900">
                    Source table: <span className="font-semibold">{sourceTableForTransfer.tableNumber}</span>.{' '}
                    <span className="font-semibold">{selectedTransferQuantity}</span> of{' '}
                    <span className="font-semibold">{sourceTotalQuantity}</span> unit(s) selected.
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-brand-900">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-brand-300 text-brand-600 focus:ring-brand-300"
                      checked={allSourceItemsSelected}
                      onChange={(e) => {
                        setTransferItemQuantities(
                          e.target.checked
                            ? Object.fromEntries(sourceItemsForTransfer.map(({ order, item }) => (
                              [transferItemKey(order._id, item._id), Number(item.quantity || 0)]
                            )))
                            : {}
                        );
                        setTransferMessage('');
                        setTransferError('');
                      }}
                    />
                    Select all items
                  </label>
                </div>

                <div className="mt-3 space-y-3">
                  {sourceOrdersForTransfer.map((order) => (
                    <div key={order._id} className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900">{order.orderNumber}</span>
                        <span className="text-slate-500">
                          {order.customer?.name || 'No customer'} · {order.status}
                        </span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {(order.items || []).map((item) => {
                          const key = transferItemKey(order._id, item._id);
                          const selectedQuantity = Number(transferItemQuantities[key] || 0);
                          const selected = selectedQuantity > 0;
                          const type = transferItemType(item);
                          return (
                            <div
                              key={item._id}
                              className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition ${
                                selected
                                  ? 'border-brand-400 bg-brand-50'
                                  : 'border-slate-200 bg-white hover:border-brand-200'
                              }`}
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer gap-3">
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 rounded border-brand-300 text-brand-600 focus:ring-brand-300"
                                  checked={selected}
                                  onChange={(e) => {
                                    setTransferItemQuantities((current) => ({
                                      ...current,
                                      [key]: e.target.checked ? 1 : 0
                                    }));
                                    setTransferMessage('');
                                    setTransferError('');
                                  }}
                                />
                                <span className="min-w-0 text-xs text-slate-700">
                                  <span className="block truncate font-bold text-slate-900">{item.name}</span>
                                  <span className="block">Ordered: {item.quantity} · {type}</span>
                                  <span className="block text-slate-500">
                                    Ready {Number(item.readyQuantity || 0)}/{item.quantity}
                                  </span>
                                </span>
                              </label>
                              {selected ? (
                                <label className="w-20 text-[11px] font-semibold text-brand-900">
                                  Move qty
                                  <input
                                    type="number"
                                    min="1"
                                    max={item.quantity}
                                    step="1"
                                    value={selectedQuantity}
                                    onChange={(e) => {
                                      const requested = Math.floor(Number(e.target.value) || 1);
                                      const quantity = Math.max(1, Math.min(Number(item.quantity), requested));
                                      setTransferItemQuantities((current) => ({ ...current, [key]: quantity }));
                                      setTransferMessage('');
                                      setTransferError('');
                                    }}
                                    className="mt-1 w-full rounded-lg border border-brand-200 bg-white px-2 py-1.5 text-sm text-slate-800 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                                    aria-label={`Transfer quantity for ${item.name}`}
                                  />
                                </label>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {transferMessage ? <p className="mt-2 text-sm font-semibold text-emerald-700">{transferMessage}</p> : null}
            {transferError ? <p className="mt-2 text-sm font-semibold text-rose-700">{transferError}</p> : null}
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10">
          {visibleTables.map((item) => {
            const isSelected = selectedTableId === item._id;
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => setSelectedTableId(item._id)}
                title={`${item.tableNumber} · ${statusFilterLabels[item.status] || item.status}`}
                className={`flex aspect-square min-h-[64px] items-center justify-center rounded-xl border-2 p-2 text-center shadow-xs transition duration-150 focus:outline-none focus:ring-2 focus:ring-brand-500/30 ${
                  tableBoxClass[item.status] || tableBoxClass.AVAILABLE
                } ${isSelected ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}
              >
                <span className="line-clamp-2 text-sm font-semibold tracking-tight sm:text-base">
                  {item.tableNumber}
                </span>
              </button>
            );
          })}
        </div>
        {!visibleTables.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-sm font-semibold text-slate-500">
            {tableSearchQuery.trim()
              ? `No ${statusFilterLabels[statusFilter].toLowerCase()} tables match “${tableSearchQuery.trim()}”.`
              : `No ${statusFilterLabels[statusFilter].toLowerCase()} tables found.`}
          </div>
        ) : null}

      </Panel>

      {selectedTable ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onClick={() => setSelectedTableId('')}
        >
          <div
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 text-sm font-semibold ${
                    tableBoxClass[selectedTable.status] || tableBoxClass.AVAILABLE
                  }`}
                >
                  {selectedTable.tableNumber}
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Table {selectedTable.tableNumber}
                  </h3>
                  <div className="mt-1 flex items-center gap-2">
                    <span className={`inline-block h-2.5 w-2.5 rounded-sm ${statusSwatchClass[selectedTable.status]}`} />
                    <span className="text-xs font-medium text-slate-600">
                      {statusFilterLabels[selectedTable.status] || selectedTable.status}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTableId('')}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close table details"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Seating Capacity</p>
                <p className="mt-0.5 text-base font-semibold text-slate-900">
                  {selectedTable.seatingCapacity} seats
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Active Orders</p>
                <p className="mt-0.5 text-base font-semibold text-slate-900">
                  {activeOrderCountByTable[selectedTable._id] || 0}
                </p>
              </div>
            </div>

            {canManageTables ? (
              <div className="mt-4">
                <Select
                  label="Change Status"
                  value={selectedTable.status}
                  options={TABLE_STATUSES.map((status) => ({
                    label: statusFilterLabels[status] || status,
                    value: status
                  }))}
                  onChange={async (e) => {
                    try {
                      await tableService.updateStatus(selectedTable._id, e.target.value);
                      setError('');
                      load();
                    } catch (err) {
                      setError(err.response?.data?.message || 'Unable to update table status');
                    }
                  }}
                />
              </div>
            ) : null}

            {canPlaceOrders || selectedTableOrders.length > 0 ? (
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="neutral"
                  onClick={openTableOrdersModal}
                >
                  View Orders ({selectedTableOrders.length})
                </Button>
                {canPlaceOrders ? (
                  <Link
                    to={`/orders/create?table=${selectedTable._id}&tableNumber=${encodeURIComponent(selectedTable.tableNumber)}`}
                    className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-3.5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-700"
                  >
                    New Order
                  </Link>
                ) : null}
                {canPlaceOrders ? (
                  <Button
                    type="button"
                    variant="neutral"
                    className="col-span-2"
                    onClick={() => openQrForTable(selectedTable)}
                    disabled={qrLoading}
                  >
                    <ScanIcon />
                    <span>{qrLoading && qrTable?._id === selectedTable._id ? 'Loading QR...' : 'Show Table QR'}</span>
                  </Button>
                ) : null}
              </div>
            ) : null}

            {canCollectPayments ? (
              <Button
                type="button"
                variant="success"
                className="mt-2.5 w-full"
                onClick={openPayoutForTable}
              >
                Payout {selectedTableBillableOrders.length ? `(${currency(payoutTotal)})` : ''}
              </Button>
            ) : null}

            {canTransferTables && (activeOrderCountByTable[selectedTable._id] || 0) > 0 ? (
              <Button
                type="button"
                variant="secondary"
                className="mt-2.5 w-full"
                onClick={() => {
                  selectTransferSource(selectedTable._id);
                  setShowTransferPanel(true);
                  setSelectedTableId('');
                  setError('');
                }}
              >
                Transfer From This Table
              </Button>
            ) : null}

            {canManageTables ? (
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                <Button
                  type="button"
                  variant="neutral"
                  size="sm"
                  onClick={() => {
                    editTable(selectedTable);
                    setSelectedTableId('');
                  }}
                >
                  <EditIcon />
                  <span>Edit Table</span>
                </Button>
                <Button
                  type="button"
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => deleteTable(selectedTable)}
                >
                  <DeleteIcon />
                  <span>Delete</span>
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {selectedTable && showTableOrdersModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setShowTableOrdersModal(false)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Orders · Table {selectedTable.tableNumber}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Manage items, mark orders served, add new items, or remove items
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTableOrdersModal(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close table orders"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
              {tableOrderError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {tableOrderError}
                </div>
              ) : null}
              {tableOrderSuccess ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700">
                  {tableOrderSuccess}
                </div>
              ) : null}

              {!selectedTableOrders.length ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                  <p className="text-sm text-slate-500">
                    No active orders for Table {selectedTable.tableNumber}.
                  </p>
                  {canPlaceOrders ? (
                    <Link
                      to={`/orders/create?table=${selectedTable._id}&tableNumber=${encodeURIComponent(selectedTable.tableNumber)}`}
                      className="mt-3 inline-flex items-center rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
                    >
                      + New Order
                    </Link>
                  ) : null}
                </div>
              ) : (
                selectedTableOrders.map((order) => {
                  const isBusy = tableOrderBusyId === order._id;
                  const hasReadyUnserved = (order.items || []).some(
                    (item) => Number(item.readyQuantity || 0) > Number(item.servedQuantity || 0)
                  );
                  const canMarkServed =
                    canUpdateOrders &&
                    order.status !== 'SERVED' &&
                    (hasReadyUnserved || order.status === 'READY');
                  const isAddingHere = addingToOrderId === order._id;

                  return (
                    <div key={order._id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-semibold text-slate-900">{order.orderNumber}</span>
                          <StatusBadge value={order.status} />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {canMarkServed ? (
                            <Button
                              type="button"
                              variant="success"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleServeAllReady(order)}
                            >
                              {isBusy ? 'Saving...' : 'Served'}
                            </Button>
                          ) : null}
                          {canUpdateOrders ? (
                            <Button
                              type="button"
                              variant="neutral"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => {
                                setAddingToOrderId(isAddingHere ? '' : order._id);
                                setAddItemMenuId('');
                                setAddItemQty(1);
                                setTableOrderError('');
                              }}
                            >
                              {isAddingHere ? 'Close Add' : '+ Add'}
                            </Button>
                          ) : null}
                          {canCancelOrders ? (
                            <Button
                              type="button"
                              variant="dangerOutline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => {
                                setCancellationError('');
                                setCancellationOrder(order);
                              }}
                            >
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      {isAddingHere ? (
                        <div className="mt-3 rounded-lg border border-brand-200 bg-brand-50/50 p-3">
                          <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_88px_auto]">
                            <Select
                              label="Menu Item"
                              value={addItemMenuId}
                              options={[{ label: 'Select item...', value: '' }].concat(
                                menuItems.map((m) => ({
                                  label: `${m.name} (${currency(m.price)})`,
                                  value: m._id
                                }))
                              )}
                              onChange={(e) => setAddItemMenuId(e.target.value)}
                            />
                            <Input
                              label="Qty"
                              type="number"
                              min="1"
                              value={addItemQty}
                              onChange={(e) => setAddItemQty(Number(e.target.value || 1))}
                            />
                            <div className="flex items-end">
                              <Button
                                type="button"
                                size="md"
                                className="w-full sm:w-auto"
                                disabled={isBusy || !addItemMenuId}
                                onClick={() => handleAddItemToOrder(order._id)}
                              >
                                {isBusy ? 'Adding...' : 'Add & Print'}
                              </Button>
                            </div>
                          </div>
                        </div>
                      ) : null}

                      <div className="mt-3 divide-y divide-slate-100">
                        {(order.items || []).map((item, idx) => {
                          const readyQty = Number(item.readyQuantity || 0);
                          const servedQty = Number(item.servedQuantity || 0);
                          const unservedReady = Math.max(0, readyQty - servedQty);

                          return (
                            <div key={item._id || `${order._id}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                              <div className="min-w-0">
                                <p className="font-medium text-slate-900">
                                  <span className="mr-1.5 text-slate-600">{item.quantity}×</span>
                                  {item.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  Ready {readyQty}/{item.quantity} · Served {servedQty}/{item.quantity}
                                  {item.notes ? ` · ${item.notes}` : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="font-medium text-slate-900 tabular-nums">
                                  {currency(Number(item.price || 0) * Number(item.quantity || 0))}
                                </span>
                                {canUpdateOrders && unservedReady > 0 ? (
                                  <Button
                                    type="button"
                                    variant="success"
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() => handleServeItem(order._id, idx, 1)}
                                  >
                                    Serve
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-sm">
                        <span className="text-slate-500">Order Total</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {currency(order.total)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2">
                {canPlaceOrders ? (
                  <Link
                    to={`/orders/create?table=${selectedTable._id}&tableNumber=${encodeURIComponent(selectedTable.tableNumber)}`}
                    className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    + New Order
                  </Link>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <Button type="button" variant="neutral" onClick={() => setShowTableOrdersModal(false)}>
                  Close
                </Button>
                {canCollectPayments && selectedTableBillableOrders.length > 0 ? (
                  <Button
                    type="button"
                    variant="success"
                    onClick={() => {
                      setShowTableOrdersModal(false);
                      openPayoutForTable();
                    }}
                  >
                    Payout ({currency(payoutTotal)})
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {cancellationOrder ? (
        <OrderCancellationDialog
          order={cancellationOrder}
          busy={cancellationBusy}
          error={cancellationError}
          onClose={() => !cancellationBusy && setCancellationOrder(null)}
          onConfirm={confirmTableOrderCancellation}
        />
      ) : null}

      {selectedTable && showPayoutModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setShowPayoutModal(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Payout · Table {selectedTable.tableNumber}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Review order details and settle bill via Cash, QR, or Card
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPayoutModal(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close payout"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {payoutSuccess ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                  <p>{payoutSuccess}</p>
                  <Button
                    type="button"
                    variant="success"
                    size="sm"
                    className="mt-3"
                    onClick={() => {
                      setShowPayoutModal(false);
                      setSelectedTableId('');
                    }}
                  >
                    Done
                  </Button>
                </div>
              ) : null}

              {selectedTableOrders.length === 0 && !payoutSuccess ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No active unpaid orders found for Table {selectedTable.tableNumber}.
                </div>
              ) : null}

              {selectedTablePendingOrders.length > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  {selectedTablePendingOrders.length} order(s) still in kitchen ({selectedTablePendingOrders.map((o) => o.orderNumber).join(', ')}). Only READY or SERVED orders can be paid out now.
                </div>
              ) : null}

              {selectedTableOrders.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Order Details</h4>
                  {selectedTableOrders.map((order) => (
                    <div key={order._id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">{order.orderNumber}</span>
                        <StatusBadge value={order.status} />
                      </div>
                      <div className="mt-2.5 divide-y divide-slate-100">
                        {(order.items || []).map((item, idx) => (
                          <div key={`${order._id}-${idx}`} className="flex items-center justify-between py-1.5 text-sm">
                            <span className="text-slate-700">
                              <span className="font-medium text-slate-900">{item.quantity}×</span> {item.name}
                            </span>
                            <span className="font-medium text-slate-900 tabular-nums">
                              {currency(Number(item.price || 0) * Number(item.quantity || 0))}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {selectedTableBillableOrders.length > 0 ? (
                <>
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Bill Summary</h4>
                    <div className="mt-3 space-y-2 text-sm">
                      <div className="flex items-center justify-between text-slate-600">
                        <span>Subtotal</span>
                        <span className="font-medium text-slate-900 tabular-nums">{currency(payoutSubtotal)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 text-slate-600">
                        <span>Discount (%)</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          placeholder="0"
                          value={payoutDiscountPercent}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPayoutDiscountPercent(val);
                            const pct = Math.min(100, Math.max(0, Number(val || 0)));
                            const nextTotal = roundMoney(
                              selectedTableBillableOrders.reduce((sum, order) => {
                                const sub = getOrderSubtotal(order);
                                return sum + (val === '' ? Number(order.total ?? sub) : Math.max(0, sub * (1 - pct / 100)));
                              }, 0)
                            );
                            if (payoutMethod !== 'CASH') {
                              setPayoutAmountPaid(String(nextTotal));
                            }
                          }}
                          className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-medium text-slate-900 tabular-nums outline-none focus:border-brand-500"
                        />
                      </div>
                      {payoutDiscountAmount > 0 ? (
                        <div className="flex items-center justify-between text-emerald-700">
                          <span>Discount Applied</span>
                          <span className="font-medium tabular-nums">−{currency(payoutDiscountAmount)}</span>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-base font-semibold text-slate-900">
                        <span>Grand Total</span>
                        <span className="text-lg text-brand-700 tabular-nums">{currency(payoutTotal)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Payment Method
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: 'Cash', value: 'CASH' },
                        { label: 'QR', value: 'QR' },
                        { label: 'Card', value: 'CARD' }
                      ].map((method) => {
                        const active = payoutMethod === method.value;
                        return (
                          <button
                            key={method.value}
                            type="button"
                            onClick={() => {
                              setPayoutMethod(method.value);
                              setPayoutAmountPaid(String(payoutTotal));
                              setPayoutError('');
                            }}
                            className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                              active
                                ? 'border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {method.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input
                        label="Amount Received (NPR)"
                        type="number"
                        min="0"
                        step="0.01"
                        value={payoutAmountPaid}
                        onChange={(e) => setPayoutAmountPaid(e.target.value)}
                      />
                      <div className="flex flex-col justify-end rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                        <span className="text-xs text-slate-500">Change Return</span>
                        <span className="text-base font-semibold text-slate-900 tabular-nums">
                          {currency(payoutChangeAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              ) : null}

              {payoutError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {payoutError}
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <Button type="button" variant="neutral" onClick={() => setShowPayoutModal(false)}>
                Close
              </Button>
              {selectedTableBillableOrders.length > 0 ? (
                <Button
                  type="button"
                  variant="success"
                  onClick={submitTablePayout}
                  disabled={payoutSubmitting}
                >
                  {payoutSubmitting ? 'Processing...' : `Pay ${currency(payoutTotal)} via ${payoutMethod}`}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {qrTable ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-lg font-bold text-slate-900">Permanent QR - Table {qrTable.tableNumber}</h4>
                <p className="text-sm text-slate-600">
                  QR changes only when menu items are updated. Otherwise this QR remains unchanged for this table.
                </p>
              </div>
              <Button type="button" variant="secondary" onClick={() => setQrTable(null)}>
                Close
              </Button>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-[240px,1fr]">
              <img
                src={qrImageUrlForTable(qrTable._id)}
                alt={`QR for ${qrTable.tableNumber}`}
                className="mx-auto aspect-square w-full max-w-[240px] rounded-xl border border-slate-200 bg-white p-2"
              />
              <div className="space-y-3">
                <p className="text-sm text-slate-700 break-all">
                  Menu URL: <span className="font-semibold">{qrUrlForTable(qrTable._id, qrVersion)}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={qrImageUrlForTable(qrTable._id)}
                    download={`table-${String(qrTable.tableNumber || '').replace(/\s+/g, '-').toLowerCase()}-qr.png`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
                  >
                    Download QR
                  </a>
                  <Button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(qrUrlForTable(qrTable._id, qrVersion));
                        setTransferMessage(`QR link copied for ${qrTable.tableNumber}`);
                      } catch (_err) {
                        setError('Unable to copy QR link');
                      }
                    }}
                  >
                    Copy Menu Link
                  </Button>
                  <a
                    href={qrUrlForTable(qrTable._id, qrVersion)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    Open Menu
                  </a>
                </div>
                <p className="text-xs text-slate-500">
                  Customer orders from this QR go to the same dine-in order pipeline, so waiter and kitchen receive them.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default TablesPage;
