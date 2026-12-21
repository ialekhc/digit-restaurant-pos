import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { API_BASE_URL } from '../api/axios';
import Panel from '../components/ui/Panel';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import { currency } from '../utils/format';
import { useAutoRefresh } from '../hooks/useAutoRefresh';

const menuTabs = [
  { label: 'Food Menu', value: 'FOOD' },
  { label: 'Drink Menu', value: 'DRINK' },
  { label: 'Smoke Menu', value: 'SMOKE' },
  { label: 'Combo Platter Menu', value: 'COMBO_PLATTER' }
];
const getMenuType = (item) => item.menuType || (item.kitchenSection === 'BAR' ? 'DRINK' : 'FOOD');
const menuTypeLabels = {
  FOOD: 'Food',
  DRINK: 'Drink',
  SMOKE: 'Smoke',
  COMBO_PLATTER: 'Combo Platter'
};

const CustomerQrOrderPage = () => {
  const { tableId } = useParams();
  const [table, setTable] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [items, setItems] = useState([]);
  const [activeMenuType, setActiveMenuType] = useState('FOOD');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setError('');
    const response = await fetch(`${API_BASE_URL}/public/qr-menu/${tableId}`);
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.message || 'Unable to load QR menu');
    }
    setTable(payload.data.table);
    setMenuItems(payload.data.menuItems);
  };

  useEffect(() => {
    load().catch((err) => setError(err.message || 'Unable to load QR menu'));
  }, [tableId]);

  useAutoRefresh(load, { refreshOnMutation: false });

  const total = useMemo(() => {
    return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [items]);

  const groupedMenu = useMemo(() => {
    return menuItems
      .filter((item) => getMenuType(item) === activeMenuType)
      .reduce((acc, item) => {
        const key = item.category?.name || 'General';
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      }, {});
  }, [activeMenuType, menuItems]);

  const addToCart = (menuItem) => {
    setItems((prev) => {
      const found = prev.find((item) => item.menuItem === menuItem._id);
      if (found) {
        return prev.map((item) =>
          item.menuItem === menuItem._id ? { ...item, quantity: item.quantity + 1 } : item
        );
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

  const placeOrder = async () => {
    setError('');
    setSuccess('');
    if (!items.length) {
      setError('Please add at least one item');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/public/qr-menu/${tableId}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.message || 'Failed to place order');
      }

      setSuccess(`Order ${payload.data.orderNumber} placed. Kitchen and waiter have received it.`);
      setItems([]);
    } catch (err) {
      setError(err.message || 'Failed to place order');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img src="/digit-nepal/mark-light.png" alt="Digit Nepal" className="h-8 w-8 rounded-lg object-cover ring-1 ring-slate-200" />
            <span className="text-sm font-semibold text-slate-900">Digit POS</span>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
            {table ? `Table ${table.tableNumber}` : 'Table Menu'}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        ) : null}

        <Panel title="Menu" subtitle="Tap items to add to your table order">
          <div className="mb-4 inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {menuTabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveMenuType(tab.value)}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                  activeMenuType === tab.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="space-y-5">
            {!Object.keys(groupedMenu).length ? (
              <p className="text-sm text-slate-600">
                No {(menuTypeLabels[activeMenuType] || 'menu').toLowerCase()} items are available right now.
              </p>
            ) : null}
            {Object.keys(groupedMenu).map((groupName) => (
              <section key={groupName}>
                <h4 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-600">{groupName}</h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {groupedMenu[groupName].map((item) => (
                    <article key={item._id} className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.kitchenSection || 'FOOD'}</p>
                      <p className="mt-2 text-sm font-semibold text-brand-700">{currency(item.price)}</p>
                      <Button className="mt-3 w-full" onClick={() => addToCart(item)}>
                        Add
                      </Button>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </Panel>

        <Panel title="Your Order">
          {!items.length ? <p className="text-sm text-slate-600">No items added yet.</p> : null}
          <div className="space-y-3">
            {items.map((item) => (
              <article key={item.menuItem} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="grid gap-2 md:grid-cols-4 md:items-end">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">{currency(item.price)} each</p>
                  </div>
                  <Input
                    label="Qty"
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => {
                      const qty = Math.max(1, Number(e.target.value || 1));
                      setItems((prev) =>
                        prev.map((x) => (x.menuItem === item.menuItem ? { ...x, quantity: qty } : x))
                      );
                    }}
                  />
                  <Input
                    label="Notes"
                    value={item.notes}
                    onChange={(e) => {
                      setItems((prev) =>
                        prev.map((x) => (x.menuItem === item.menuItem ? { ...x, notes: e.target.value } : x))
                      );
                    }}
                  />
                  <Button
                    variant="danger"
                    onClick={() => setItems((prev) => prev.filter((x) => x.menuItem !== item.menuItem))}
                  >
                    Remove
                  </Button>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-base font-bold text-slate-900">Total: {currency(total)}</p>
            <Button onClick={placeOrder} disabled={loading}>
              {loading ? 'Placing Order...' : 'Place Order'}
            </Button>
          </div>

          {success ? <p className="mt-3 text-sm font-semibold text-emerald-700">{success}</p> : null}
          {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
        </Panel>
      </div>
    </div>
  );
};

export default CustomerQrOrderPage;
