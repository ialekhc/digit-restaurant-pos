import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ACTIVE_BRANCH_KEY, BRANCH_CHANGED_EVENT, DATA_REFRESH_EVENT } from '../api/axios';
import { authService, printerService, vendorService } from '../api/services';
import Panel from '../components/ui/Panel';
import PageHeader from '../components/PageHeader';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';
import {
  buildReceiptSettingsFromVendor,
  getReceiptSettings,
  saveReceiptSettings
} from '../utils/receiptSettings';
import { useAutoRefresh } from '../hooks/useAutoRefresh';

const schema = z
  .object({
    oldPassword: z.string().min(6),
    newPassword: z.string().min(6),
    confirmPassword: z.string().min(6)
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword']
  });

const printerPurposes = [
  { value: 'KITCHEN', label: 'Kitchen printer' },
  { value: 'BAR', label: 'Bar printer' },
  { value: 'SMOKE', label: 'Hookah printer' },
  { value: 'COUNTER', label: 'Reception printer' }
];

const defaultPrinterForm = {
  name: '',
  purpose: 'KITCHEN',
  printerSystemName: '',
  connectionType: 'SYSTEM',
  ipAddress: '',
  port: '',
  paperWidthMm: 58,
  copies: 1,
  isActive: true
};

const defaultBranchForm = {
  name: '',
  code: '',
  phone: '',
  address: '',
  isMainBranch: false
};

const SettingsPage = () => {
  const { user } = useAuth();
  const { canAny } = usePermissions();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const assignedBranchIds = Array.isArray(user?.branchIds) ? user.branchIds.map(String).filter(Boolean) : [];
  const isBranchRestricted = assignedBranchIds.length > 0 && user?.role !== 'RESTAURANT_OWNER';
  const canManageBranches =
    !isSuperAdmin &&
    !isBranchRestricted &&
    canAny([PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.USER_ASSIGN_BRANCH]);

  const [activeTab, setActiveTab] = useState(canManageBranches ? 'branches' : 'receipt');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Branches state
  const [branches, setBranches] = useState([]);
  const [branchForm, setBranchForm] = useState(defaultBranchForm);
  const [editingBranchId, setEditingBranchId] = useState('');
  const [showBranchForm, setShowBranchForm] = useState(false);

  // Receipt & Printers state
  const [receiptForm, setReceiptForm] = useState(() => getReceiptSettings());
  const [printers, setPrinters] = useState([]);
  const [printerForm, setPrinterForm] = useState(defaultPrinterForm);
  const [editingPrinterId, setEditingPrinterId] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(schema) });

  const loadBranches = async () => {
    if (!canManageBranches) return;
    try {
      const list = await vendorService.myBranches();
      setBranches(Array.isArray(list) ? list : []);
    } catch {
      setBranches([]);
    }
  };

  const loadPrinters = async () => {
    try {
      setPrinters(await printerService.list());
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load printer settings');
    }
  };

  useEffect(() => {
    loadPrinters();
    loadBranches();
  }, [canManageBranches]);

  useAutoRefresh(loadPrinters, { enabled: !editingPrinterId });

  const broadcastBranchUpdate = (branchId) => {
    const current = branchId !== undefined ? branchId : localStorage.getItem(ACTIVE_BRANCH_KEY) || '';
    if (branchId !== undefined) {
      if (branchId) localStorage.setItem(ACTIVE_BRANCH_KEY, branchId);
      else localStorage.removeItem(ACTIVE_BRANCH_KEY);
    }
    window.dispatchEvent(new CustomEvent(BRANCH_CHANGED_EVENT, { detail: { branchId: current } }));
    window.dispatchEvent(new CustomEvent(DATA_REFRESH_EVENT, { detail: { source: 'branch-settings' } }));
  };

  const saveBranch = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      if (editingBranchId) {
        await vendorService.updateMyBranch(editingBranchId, branchForm);
        setMessage('Branch updated');
      } else {
        await vendorService.addMyBranch(branchForm);
        setMessage('Branch added');
      }
      setBranchForm(defaultBranchForm);
      setEditingBranchId('');
      setShowBranchForm(false);
      await loadBranches();
      broadcastBranchUpdate();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save branch');
    }
  };

  const editBranch = (branch) => {
    setEditingBranchId(branch._id);
    setBranchForm({
      name: branch.name || '',
      code: branch.code || '',
      phone: branch.phone || '',
      address: branch.address || '',
      isMainBranch: Boolean(branch.isMainBranch)
    });
    setShowBranchForm(true);
  };

  const removeBranch = async (branch) => {
    if (!window.confirm(`Delete branch "${branch.name}"?`)) return;
    setError('');
    setMessage('');
    try {
      await vendorService.deleteMyBranch(branch._id);
      if (localStorage.getItem(ACTIVE_BRANCH_KEY) === String(branch._id)) {
        broadcastBranchUpdate('');
      } else {
        broadcastBranchUpdate();
      }
      await loadBranches();
      setMessage('Branch removed');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to delete branch');
    }
  };

  const onSubmit = async (values) => {
    setError('');
    setMessage('');

    try {
      await authService.changePassword({
        oldPassword: values.oldPassword,
        newPassword: values.newPassword
      });

      setMessage('Password changed successfully');
      reset();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to change password');
    }
  };

  const updateReceiptField = (field, value) => {
    setReceiptForm((prev) => ({ ...prev, [field]: value }));
  };

  const saveReceiptForm = () => {
    const saved = saveReceiptSettings(receiptForm);
    setReceiptForm(saved);
    setMessage('Receipt content saved successfully');
    setError('');
  };

  const useVendorReceiptDetails = async () => {
    setError('');
    setMessage('');
    try {
      const data = await vendorService.mySubscription();
      const settings = buildReceiptSettingsFromVendor(data.vendor || {});
      const saved = saveReceiptSettings({ ...getReceiptSettings(), ...settings });
      setReceiptForm(saved);
      setMessage('Receipt content loaded from vendor profile');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load vendor profile for receipt');
    }
  };

  const savePrinter = async () => {
    setError('');
    setMessage('');
    try {
      const payload = {
        ...printerForm,
        paperWidthMm: Number(printerForm.paperWidthMm || 58),
        copies: Number(printerForm.copies || 1)
      };
      if (editingPrinterId) await printerService.update(editingPrinterId, payload);
      else await printerService.create(payload);
      setPrinterForm(defaultPrinterForm);
      setEditingPrinterId('');
      await loadPrinters();
      setMessage('Printer settings saved');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save printer');
    }
  };

  const editPrinter = (printer) => {
    setEditingPrinterId(printer._id);
    setPrinterForm({
      name: printer.name || '',
      purpose: printer.purpose || 'KITCHEN',
      printerSystemName: printer.printerSystemName || '',
      connectionType: printer.connectionType || 'SYSTEM',
      ipAddress: printer.ipAddress || '',
      port: printer.port || '',
      paperWidthMm: printer.paperWidthMm || 58,
      copies: printer.copies || 1,
      isActive: printer.isActive !== false
    });
  };

  const testPrinter = async (printer) => {
    setError('');
    setMessage('');
    try {
      await printerService.test(printer._id);
      setMessage(`Test print queued for ${printer.name}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to queue test print');
    }
  };

  const tabs = [
    ...(canManageBranches ? [{ id: 'branches', label: 'Branches' }] : []),
    { id: 'receipt', label: 'Receipt' },
    { id: 'printers', label: 'Printers' },
    { id: 'security', label: 'Password' }
  ];

  const activeBranchId = localStorage.getItem(ACTIVE_BRANCH_KEY) || '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage branches, receipt details, printers, and account security."
        right={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setMessage('');
                  setError('');
                }}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      {message ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
          {error}
        </div>
      ) : null}

      {activeTab === 'branches' && canManageBranches ? (
        <Panel
          title="Branches"
          subtitle="Each branch operates independently. Switch branches anytime from the top bar."
          right={
            <Button
              size="sm"
              onClick={() => {
                setEditingBranchId('');
                setBranchForm(defaultBranchForm);
                setShowBranchForm((prev) => !prev);
              }}
            >
              {showBranchForm ? 'Close' : '+ Add Branch'}
            </Button>
          }
        >
          {showBranchForm ? (
            <form onSubmit={saveBranch} className="mb-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Branch Name"
                  placeholder="e.g. Lakeside Branch"
                  value={branchForm.name}
                  onChange={(e) => setBranchForm((p) => ({ ...p, name: e.target.value }))}
                  required
                />
                <Input
                  label="Code (optional)"
                  placeholder="e.g. LKS"
                  value={branchForm.code}
                  onChange={(e) => setBranchForm((p) => ({ ...p, code: e.target.value }))}
                />
                <Input
                  label="Phone (optional)"
                  placeholder="01-4000000"
                  value={branchForm.phone}
                  onChange={(e) => setBranchForm((p) => ({ ...p, phone: e.target.value }))}
                />
                <Input
                  label="Address (optional)"
                  placeholder="Street, City"
                  value={branchForm.address}
                  onChange={(e) => setBranchForm((p) => ({ ...p, address: e.target.value }))}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={branchForm.isMainBranch}
                    onChange={(e) => setBranchForm((p) => ({ ...p, isMainBranch: e.target.checked }))}
                  />
                  Set as main branch
                </label>
                <div className="flex gap-2">
                  <Button type="submit" size="sm">
                    {editingBranchId ? 'Update Branch' : 'Create Branch'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="neutral"
                    onClick={() => {
                      setShowBranchForm(false);
                      setEditingBranchId('');
                      setBranchForm(defaultBranchForm);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </form>
          ) : null}

          {branches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No branches yet</p>
              <p className="mt-1 text-xs text-slate-500">Add your first branch to separate tables, orders, stock, and reports by location.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {branches.map((branch) => {
                const isCurrent = activeBranchId === String(branch._id);
                return (
                  <div
                    key={branch._id}
                    className={`rounded-xl border p-4 transition ${
                      isCurrent ? 'border-brand-400 bg-brand-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900">{branch.name}</h3>
                          {branch.isMainBranch ? (
                            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                              Main
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {branch.code ? `Code: ${branch.code}` : 'No code'}
                          {branch.phone ? ` · ${branch.phone}` : ''}
                        </p>
                        {branch.address ? <p className="mt-1 text-xs text-slate-500">{branch.address}</p> : null}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant={isCurrent ? 'secondary' : 'primary'}
                        onClick={() => {
                          broadcastBranchUpdate(isCurrent ? '' : String(branch._id));
                          setMessage(isCurrent ? 'Switched to All Branches' : `Switched to ${branch.name}`);
                        }}
                      >
                        {isCurrent ? 'Viewing Now (Show All)' : 'Open Branch'}
                      </Button>
                      <Button size="sm" variant="neutral" onClick={() => editBranch(branch)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => removeBranch(branch)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      ) : null}

      {activeTab === 'receipt' ? (
        <Panel title="Receipt Content" subtitle="Edit the business details printed on bills and kitchen tickets">
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              label="Vendor / Restaurant Name"
              value={receiptForm.businessName}
              onChange={(e) => updateReceiptField('businessName', e.target.value)}
            />
            <Input
              label="Phone"
              value={receiptForm.phone}
              onChange={(e) => updateReceiptField('phone', e.target.value)}
            />
            <Input
              label="Address"
              value={receiptForm.address}
              onChange={(e) => updateReceiptField('address', e.target.value)}
            />
            <Input
              label="Email"
              value={receiptForm.email}
              onChange={(e) => updateReceiptField('email', e.target.value)}
            />
            <div className="md:col-span-2">
              <Input
                label="Receipt Footer"
                value={receiptForm.footerText}
                onChange={(e) => updateReceiptField('footerText', e.target.value)}
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={saveReceiptForm}>Save Receipt Content</Button>
            <Button variant="secondary" onClick={useVendorReceiptDetails}>Use Vendor Name & Address</Button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            These details are saved on this device and will be used when printing customer bills and kitchen tickets.
          </p>
        </Panel>
      ) : null}

      {activeTab === 'printers' ? (
        <Panel title="Printer Settings" subtitle="Assign a separate system printer to Kitchen, Bar, Hookah, and Reception">
          <div className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
            <div className="rounded-2xl border border-brand-100 bg-white/80 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Printer Name" value={printerForm.name} onChange={(e) => setPrinterForm((p) => ({ ...p, name: e.target.value }))} />
                <Select label="Purpose" value={printerForm.purpose} onChange={(e) => setPrinterForm((p) => ({ ...p, purpose: e.target.value }))} options={printerPurposes} />
                <Input label="System Printer Name" value={printerForm.printerSystemName} onChange={(e) => setPrinterForm((p) => ({ ...p, printerSystemName: e.target.value }))} helperText="Must match QZ Tray / OS printer name" />
                <Select
                  label="Connection Type"
                  value={printerForm.connectionType}
                  onChange={(e) => setPrinterForm((p) => ({ ...p, connectionType: e.target.value }))}
                  options={[
                    { value: 'SYSTEM', label: 'System / QZ printer' },
                    { value: 'NETWORK', label: 'Network printer' },
                    { value: 'QZ_TRAY', label: 'QZ Tray' },
                    { value: 'BROWSER', label: 'Browser fallback' }
                  ]}
                />
                <Input label="IP Address" value={printerForm.ipAddress} onChange={(e) => setPrinterForm((p) => ({ ...p, ipAddress: e.target.value }))} />
                <Input label="Port" value={printerForm.port} onChange={(e) => setPrinterForm((p) => ({ ...p, port: e.target.value }))} />
                <Input label="Paper Width (mm)" type="number" value={printerForm.paperWidthMm} onChange={(e) => setPrinterForm((p) => ({ ...p, paperWidthMm: e.target.value }))} />
                <Input label="Copies" type="number" value={printerForm.copies} onChange={(e) => setPrinterForm((p) => ({ ...p, copies: e.target.value }))} />
              </div>
              <label className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={printerForm.isActive} onChange={(e) => setPrinterForm((p) => ({ ...p, isActive: e.target.checked }))} />
                Active printer route
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={savePrinter}>{editingPrinterId ? 'Update Printer' : 'Save Printer'}</Button>
                {editingPrinterId ? <Button variant="secondary" onClick={() => { setEditingPrinterId(''); setPrinterForm(defaultPrinterForm); }}>Cancel Edit</Button> : null}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {printerPurposes.map((purpose) => {
                const printer = printers.find((row) => row.purpose === purpose.value);
                const configured = Boolean(printer);
                return (
                  <div key={purpose.value} className="rounded-2xl border border-brand-100 bg-white/85 p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{purpose.label}</p>
                        <p className="text-xs text-slate-500">{printer?.printerSystemName || 'No system printer selected'}</p>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-xs font-bold ${configured && printer.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                        {configured ? (printer.isActive ? 'Connected' : 'Disconnected') : 'Not configured'}
                      </span>
                    </div>
                    {printer?.lastError ? <p className="mt-2 text-xs text-rose-600">{printer.lastError}</p> : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {printer ? <Button size="sm" variant="secondary" onClick={() => editPrinter(printer)}>Edit</Button> : null}
                      {printer ? <Button size="sm" onClick={() => testPrinter(printer)}>Test Print</Button> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Panel>
      ) : null}

      {activeTab === 'security' ? (
        <Panel title="Password" subtitle="Update your account password">
          <form className="max-w-lg space-y-3" onSubmit={handleSubmit(onSubmit)}>
            <Input label="Old Password" type="password" {...register('oldPassword')} error={errors.oldPassword?.message} />
            <Input label="New Password" type="password" {...register('newPassword')} error={errors.newPassword?.message} />
            <Input label="Confirm New Password" type="password" {...register('confirmPassword')} error={errors.confirmPassword?.message} />

            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Updating...' : 'Change Password'}</Button>
          </form>
        </Panel>
      ) : null}
    </div>
  );
};

export default SettingsPage;
