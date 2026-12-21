import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { planService } from '../api/services';
import { FEATURE_KEYS, PERMISSIONS } from '../utils/constants';
import { usePermissions } from '../hooks/usePermissions';
import { getReceiptSettings, RECEIPT_SETTINGS_EVENT, RECEIPT_SETTINGS_KEY } from '../utils/receiptSettings';

const navItems = [
  // Super Admin
  { path: '/super-admin/dashboard', label: 'Dashboard', icon: 'dashboard', group: 'Super Admin', anyPermissions: [PERMISSIONS.PLATFORM_VIEW] },
  { path: '/super-admin/vendors', label: 'Vendors', icon: 'vendors', group: 'Super Admin', anyPermissions: [PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE] },
  { path: '/super-admin/subscriptions', label: 'Subscriptions', icon: 'subscription', group: 'Super Admin', anyPermissions: [PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE] },
  { path: '/super-admin/plans', label: 'Plans & Features', icon: 'plans', group: 'Super Admin', anyPermissions: [PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE] },
  { path: '/super-admin/users', label: 'Users', icon: 'users', group: 'Super Admin', anyPermissions: [PERMISSIONS.PLATFORM_VIEW] },
  { path: '/super-admin/settings', label: 'Settings', icon: 'settings', group: 'Super Admin', anyPermissions: [PERMISSIONS.PLATFORM_VIEW] },

  // Primary daily POS items (always visible)
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard', group: 'Primary', anyPermissions: [PERMISSIONS.DASHBOARD_VIEW], featureKey: FEATURE_KEYS.DASHBOARD_OVERVIEW },
  { path: '/orders/create', label: 'New Order', icon: 'create', group: 'Primary', anyPermissions: [PERMISSIONS.ORDER_CREATE], featureKey: FEATURE_KEYS.ORDER_HISTORY },
  { path: '/tables', label: 'Tables', icon: 'tables', group: 'Primary', anyPermissions: [PERMISSIONS.TABLE_VIEW], featureKey: FEATURE_KEYS.TABLE_MANAGEMENT },
  { path: '/orders', label: 'Orders', icon: 'orders', group: 'Primary', anyPermissions: [PERMISSIONS.ORDER_VIEW, PERMISSIONS.KITCHEN_VIEW_ORDERS], featureKey: FEATURE_KEYS.ORDER_HISTORY },
  { path: '/billing', label: 'Billing', icon: 'billing', group: 'Primary', anyPermissions: [PERMISSIONS.PAYMENT_VIEW, PERMISSIONS.PAYMENT_COLLECT], featureKey: FEATURE_KEYS.BASIC_BILLING },

  // Collapsible: Kitchen & Displays
  { path: '/kitchen', label: 'Kitchen Display', icon: 'kitchen', group: 'Displays', anyPermissions: [PERMISSIONS.KITCHEN_VIEW_ORDERS], featureKey: FEATURE_KEYS.KITCHEN_DISPLAY_SYSTEM },
  { path: '/bar', label: 'Bar Display', icon: 'bar', group: 'Displays', anyPermissions: [PERMISSIONS.KITCHEN_VIEW_ORDERS], featureKey: FEATURE_KEYS.KITCHEN_DISPLAY_SYSTEM },
  { path: '/smoke-display', label: 'Smoke Display', icon: 'smoke', group: 'Displays', anyPermissions: [PERMISSIONS.KITCHEN_VIEW_ORDERS], featureKey: FEATURE_KEYS.KITCHEN_DISPLAY_SYSTEM },
  { path: '/print-station', label: 'Print Station', icon: 'printer', group: 'Displays', anyPermissions: [PERMISSIONS.KITCHEN_VIEW_ORDERS, PERMISSIONS.PAYMENT_VIEW, PERMISSIONS.ORDER_VIEW], featureKey: FEATURE_KEYS.KITCHEN_DISPLAY_SYSTEM },

  // Collapsible: Menu & Stock
  { path: '/menu/categories', label: 'Categories', icon: 'categories', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.MENU_VIEW], featureKey: FEATURE_KEYS.CATEGORY_MANAGEMENT },
  { path: '/menu/items', label: 'Food Menu', icon: 'menu', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.MENU_VIEW], featureKey: FEATURE_KEYS.MENU_MANAGEMENT },
  { path: '/drink/items', label: 'Drinks', icon: 'drink', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.MENU_VIEW], featureKey: FEATURE_KEYS.MENU_MANAGEMENT },
  { path: '/smoke/items', label: 'Smoke Items', icon: 'smoke', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.MENU_VIEW], featureKey: FEATURE_KEYS.MENU_MANAGEMENT },
  { path: '/combo-platter/items', label: 'Combo Platters', icon: 'menu', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.MENU_VIEW], featureKey: FEATURE_KEYS.MENU_MANAGEMENT },
  { path: '/inventory', label: 'Inventory', icon: 'inventory', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.INVENTORY_VIEW], featureKey: FEATURE_KEYS.INVENTORY_MANAGEMENT },
  { path: '/purchase-in', label: 'Purchase In', icon: 'purchaseIn', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.PURCHASE_VIEW, PERMISSIONS.PURCHASE_CREATE], featureKey: FEATURE_KEYS.INVENTORY_MANAGEMENT },
  { path: '/purchase-out', label: 'Purchase Out', icon: 'purchaseOut', group: 'Menu & Stock', anyPermissions: [PERMISSIONS.PURCHASE_VIEW, PERMISSIONS.PURCHASE_CREATE], featureKey: FEATURE_KEYS.INVENTORY_MANAGEMENT },

  // Collapsible: Manage
  { path: '/reports', label: 'Reports', icon: 'reports', group: 'Manage', anyPermissions: [PERMISSIONS.REPORT_OWN_SHIFT, PERMISSIONS.REPORT_BRANCH_SALES, PERMISSIONS.REPORT_RESTAURANT_SALES], featureKey: FEATURE_KEYS.BASIC_REPORTS },
  { path: '/customers', label: 'Customers', icon: 'customers', group: 'Manage', anyPermissions: [PERMISSIONS.CUSTOMER_VIEW], featureKey: FEATURE_KEYS.CUSTOMER_MANAGEMENT },
  { path: '/suppliers', label: 'Suppliers', icon: 'suppliers', group: 'Manage', anyPermissions: [PERMISSIONS.SUPPLIER_VIEW], featureKey: FEATURE_KEYS.SUPPLIER_MANAGEMENT },
  { path: '/users', label: 'Staff & Users', icon: 'users', group: 'Manage', anyPermissions: [PERMISSIONS.USER_VIEW] },
  { path: '/settings', label: 'Settings', icon: 'settings', group: 'Manage', anyPermissions: [PERMISSIONS.SETTINGS_VIEW, PERMISSIONS.ORDER_VIEW, PERMISSIONS.KITCHEN_VIEW_ORDERS] }
];

const collapsibleGroups = ['Displays', 'Menu & Stock', 'Manage'];
const linkBase = 'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors';

const iconPaths = {
  dashboard: ['M3 13h8V3H3v10Z', 'M13 21h8V11h-8v10Z', 'M13 3v6h8V3h-8Z', 'M3 21h8v-6H3v6Z'],
  vendors: ['M4 21V7l8-4 8 4v14', 'M9 21v-7h6v7', 'M8 10h.01', 'M16 10h.01'],
  subscription: ['M4 7h16v10H4z', 'M4 11h16', 'M8 15h4'],
  plans: ['M12 3l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8L6.8 19l1-5.8L3.6 9.1l5.8-.8L12 3Z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  orders: ['M8 4h8l1 2h3v15H4V6h3l1-2Z', 'M8 11h8', 'M8 15h6'],
  create: ['M12 5v14', 'M5 12h14'],
  kitchen: ['M6 3v7', 'M10 3v7', 'M8 10v11', 'M16 3c2 2 2 6 0 8v10'],
  bar: ['M6 3h12l-1 7a5 5 0 0 1-10 0L6 3Z', 'M12 15v6', 'M9 21h6'],
  smoke: ['M4 17h10', 'M4 20h10', 'M17 17c2-1 2-3 0-4', 'M19 11c2-2 1-5-2-6'],
  printer: ['M6 9V3h12v6', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v7H6z'],
  billing: ['M3 6h18v12H3z', 'M3 10h18', 'M7 15h.01', 'M11 15h3'],
  purchaseIn: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 21h16'],
  purchaseOut: ['M12 21V9', 'M7 14l5-5 5 5', 'M4 3h16'],
  tables: ['M4 10h16', 'M6 10v10', 'M18 10v10', 'M8 4h8a2 2 0 0 1 2 2v4H6V6a2 2 0 0 1 2-2Z'],
  categories: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  drink: ['M6 3h12l-2 18H8L6 3Z', 'M8 8h8'],
  inventory: ['M21 8l-9-5-9 5 9 5 9-5Z', 'M3 8v8l9 5 9-5V8', 'M12 13v8'],
  suppliers: ['M3 7h11v10H3z', 'M14 11h4l3 3v3h-7z', 'M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', 'M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z'],
  customers: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M23 21v-2a4 4 0 0 0-3-3.87'],
  reports: ['M4 19V5', 'M4 19h17', 'M8 16v-5', 'M13 16V8', 'M18 16v-8'],
  settings: ['M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z', 'M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .34 1.7 1.7 0 0 1-2 0 1.7 1.7 0 0 0-1-.34 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.34-1 1.7 1.7 0 0 1 0-2 1.7 1.7 0 0 0 .34-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.34 1.7 1.7 0 0 1 2 0 1.7 1.7 0 0 0 1 .34 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c0 .35.12.7.34 1a1.7 1.7 0 0 1 0 2 1.7 1.7 0 0 0-.34 1Z']
};

const NavIcon = ({ name }) => {
  const paths = iconPaths[name] || iconPaths.menu;
  return (
    <svg
      className="h-[18px] w-[18px] shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
};

const ChevronIcon = ({ open }) => (
  <svg
    className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

const APP_NAME = 'Digit POS';

const getUserVendorName = (user = {}) =>
  user.vendorName ||
  user.restaurantName ||
  user.businessName ||
  user.tenantName ||
  user.accessScope?.vendorName ||
  user.accessScope?.restaurantName ||
  '';

const Sidebar = ({ user, userRole, open, onClose }) => {
  const location = useLocation();
  const [enabledFeatures, setEnabledFeatures] = useState(null);
  const [receiptBusinessName, setReceiptBusinessName] = useState(() => getReceiptSettings().businessName || 'Digit POS');
  const [openGroups, setOpenGroups] = useState({});
  const { hasAnyPermission } = usePermissions();
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const sidebarTitle = isSuperAdmin ? APP_NAME : getUserVendorName(user) || receiptBusinessName || 'Digit POS';

  const getItemLabel = (item) => {
    if (item.path === '/users' && userRole === 'RESTAURANT_OWNER') return 'My Staff';
    return item.label;
  };

  useEffect(() => {
    let mounted = true;
    planService
      .active()
      .then((data) => {
        if (!mounted) return;
        setEnabledFeatures(new Set(data?.enabledFeatureKeys || []));
      })
      .catch(() => {
        if (!mounted) return;
        setEnabledFeatures(null);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const syncReceiptBusinessName = () => {
      setReceiptBusinessName(getReceiptSettings().businessName || 'Digit POS');
    };

    const handleStorage = (event) => {
      if (event.key === RECEIPT_SETTINGS_KEY) syncReceiptBusinessName();
    };

    window.addEventListener(RECEIPT_SETTINGS_EVENT, syncReceiptBusinessName);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(RECEIPT_SETTINGS_EVENT, syncReceiptBusinessName);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const items = useMemo(() => {
    const permissionItems = navItems.filter((item) => hasAnyPermission(item.anyPermissions));

    if (userRole === 'SUPER_ADMIN') {
      return permissionItems.filter((item) => item.group === 'Super Admin');
    }

    return permissionItems.filter((item) => {
      if (hasAnyPermission([PERMISSIONS.PLATFORM_VIEW])) return true;
      if (!item.featureKey) return true;
      if (!enabledFeatures) return true;
      return enabledFeatures.has(item.featureKey);
    });
  }, [enabledFeatures, hasAnyPermission, userRole]);

  // Auto-open the collapsible group that contains the active route
  useEffect(() => {
    const activeItem = items.find((item) => item.path === location.pathname);
    if (activeItem && collapsibleGroups.includes(activeItem.group)) {
      setOpenGroups((prev) => (prev[activeItem.group] ? prev : { ...prev, [activeItem.group]: true }));
    }
  }, [items, location.pathname]);

  const toggleGroup = (group) => {
    setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const primaryItems = isSuperAdmin
    ? items
    : items.filter((item) => item.group === 'Primary');

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-20 bg-slate-900/30 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-slate-200 bg-white text-slate-700 transition-transform duration-200 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 px-4">
          <img
            src="/digit-nepal/mark-light.png"
            alt="Digit Nepal"
            className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
          />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-slate-900">{sidebarTitle}</h1>
            <p className="truncate text-[11px] font-medium text-slate-400">
              {isSuperAdmin ? 'by Digit Nepal · Admin' : 'by Digit Nepal'}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {primaryItems.length > 0 ? (
            <div className="space-y-0.5">
              {primaryItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/orders'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `${linkBase} ${
                      isActive
                        ? 'bg-brand-50 font-semibold text-brand-700'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <NavIcon name={item.icon} />
                  <span className="truncate">{getItemLabel(item)}</span>
                </NavLink>
              ))}
            </div>
          ) : null}

          {!isSuperAdmin ? (
            <div className="space-y-1 border-t border-slate-100 pt-3">
              {collapsibleGroups.map((group) => {
                const groupItems = items.filter((item) => item.group === group);
                if (!groupItems.length) return null;
                const isOpen = Boolean(openGroups[group]);

                return (
                  <div key={group}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
                    >
                      <span>{group}</span>
                      <ChevronIcon open={isOpen} />
                    </button>

                    {isOpen ? (
                      <div className="mt-0.5 space-y-0.5 pl-1">
                        {groupItems.map((item) => (
                          <NavLink
                            key={item.path}
                            to={item.path}
                            onClick={onClose}
                            className={({ isActive }) =>
                              `${linkBase} ${
                                isActive
                                  ? 'bg-brand-50 font-semibold text-brand-700'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                              }`
                            }
                          >
                            <NavIcon name={item.icon} />
                            <span className="truncate">{getItemLabel(item)}</span>
                          </NavLink>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </nav>

        <div className="shrink-0 border-t border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-600">Digit POS</span>
            <span>by Digit Nepal</span>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
