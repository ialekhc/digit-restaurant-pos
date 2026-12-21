import crypto from 'node:crypto';
import { Vendor } from './Vendor.js';
import { User } from '../users/index.js';
import { ROLES } from '../../shared/index.js';
import { asyncHandler } from '../../shared/index.js';
import { ApiError } from '../../shared/index.js';
import { ensureVendorUserLimitAvailable } from '../users/index.js';
import { getPlanCatalog } from './planService.js';

const BILLING_CYCLES = ['monthly', 'semiAnnual', 'annual'];
const SUBSCRIPTION_STATUSES = ['ACTIVE', 'PAUSED', 'EXPIRED', 'CANCELLED'];
const PAYMENT_METHODS = ['CASH', 'CARD', 'QR', 'ONLINE', 'BANK_TRANSFER'];

const VENDOR_LOGIN_ROLE = ROLES.RESTAURANT_OWNER;
const VENDOR_LOGIN_MIN_PASSWORD = 6;
const vendorUserProjection = '-password -additionalPermissions -deniedPermissions -permissions -branchIds';

const toPlain = (doc) => (doc?.toJSON ? doc.toJSON() : doc);

const getVendorLoginUserId = (vendor) => {
  const plain = toPlain(vendor);
  return plain?.loginUser?._id || plain?.loginUser || null;
};

const findUsersForVendor = async (vendor) => {
  const plain = toPlain(vendor);
  const branches = [{ restaurantId: plain._id }];
  const loginUserId = getVendorLoginUserId(vendor);
  if (loginUserId) {
    branches.push({ ownerUser: loginUserId }, { _id: loginUserId });
  }

  return User.find({ $or: branches }).select(vendorUserProjection).sort({ createdAt: -1 });
};

const attachUsersToVendors = async (vendors = []) => {
  return Promise.all(
    vendors.map(async (vendor) => {
      const users = await findUsersForVendor(vendor);
      return {
        ...toPlain(vendor),
        users: users.map(toPlain),
        userCount: users.length
      };
    })
  );
};

const parseLoginPayload = (loginAccess) => {
  if (typeof loginAccess === 'undefined') return null;

  if (!loginAccess || typeof loginAccess !== 'object' || Array.isArray(loginAccess)) {
    throw new ApiError(400, 'loginAccess must be an object');
  }

  const name = typeof loginAccess.name === 'string' ? loginAccess.name.trim() : '';
  const email = typeof loginAccess.email === 'string' ? loginAccess.email.trim().toLowerCase() : '';
  const password = typeof loginAccess.password === 'string' ? loginAccess.password : '';
  const isActive = typeof loginAccess.isActive === 'boolean' ? loginAccess.isActive : undefined;

  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    throw new ApiError(400, 'Invalid vendor login email');
  }

  if (password && password.length < VENDOR_LOGIN_MIN_PASSWORD) {
    throw new ApiError(400, `Vendor login password must be at least ${VENDOR_LOGIN_MIN_PASSWORD} characters`);
  }

  if (!name && !email && !password && typeof isActive === 'undefined') {
    return null;
  }

  return { name, email, password, isActive };
};

const findVendorByIdWithPopulate = (id) =>
  Vendor.findById(id).populate('createdBy', 'name role').populate('loginUser', 'name email role isActive');

const buildVendorLoginName = ({ vendorName, loginName }) => {
  if (loginName) return loginName;
  return `${vendorName} Owner`;
};

const createVendorLoginAccount = async ({ vendorName, loginAccess }) => {
  if (!loginAccess) return null;
  if (!loginAccess.email || !loginAccess.password) {
    throw new ApiError(400, 'Vendor login email and password are required');
  }

  const existing = await User.findOne({ email: loginAccess.email });
  if (existing) {
    throw new ApiError(409, 'Vendor login email already exists');
  }

  return User.create({
    name: buildVendorLoginName({ vendorName, loginName: loginAccess.name }),
    email: loginAccess.email,
    password: loginAccess.password,
    phone: '',
    role: VENDOR_LOGIN_ROLE,
    isActive: typeof loginAccess.isActive === 'boolean' ? loginAccess.isActive : true
  });
};

const attachVendorScopeToLoginUser = async ({ vendor, user }) => {
  if (!vendor?._id || !user?._id) return user;
  await ensureVendorUserLimitAvailable({
    restaurantId: vendor._id,
    ownerUserId: user._id,
    ignoreUserId: String(user._id)
  });
  user.restaurantId = vendor._id;
  user.ownerUser = user._id;
  if (user.role !== VENDOR_LOGIN_ROLE) user.role = VENDOR_LOGIN_ROLE;
  await user.save();
  return user;
};

const syncVendorLoginAccount = async ({ vendor, loginAccess, vendorName }) => {
  if (!loginAccess) return;

  const hasExistingLogin = Boolean(vendor.loginUser);
  const shouldCreateNew = !hasExistingLogin && loginAccess.email && loginAccess.password;
  if (shouldCreateNew) {
    const user = await createVendorLoginAccount({ vendorName, loginAccess });
    await attachVendorScopeToLoginUser({ vendor, user });
    vendor.loginUser = user._id;
    vendor.loginEmail = user.email;
    vendor.loginEnabled = user.isActive;
    return;
  }

  if (!hasExistingLogin) {
    if (loginAccess.email || loginAccess.password || loginAccess.name || typeof loginAccess.isActive === 'boolean') {
      throw new ApiError(400, 'Provide both vendor login email and password to create vendor access');
    }
    return;
  }

  const user = await User.findById(vendor.loginUser);
  if (!user) {
    vendor.loginUser = null;
    vendor.loginEmail = '';
    vendor.loginEnabled = false;
    if (loginAccess.email && loginAccess.password) {
      const newUser = await createVendorLoginAccount({ vendorName, loginAccess });
      await attachVendorScopeToLoginUser({ vendor, user: newUser });
      vendor.loginUser = newUser._id;
      vendor.loginEmail = newUser.email;
      vendor.loginEnabled = newUser.isActive;
    }
    return;
  }

  if (loginAccess.email && loginAccess.email !== user.email) {
    const existing = await User.findOne({ email: loginAccess.email, _id: { $ne: user._id } });
    if (existing) throw new ApiError(409, 'Vendor login email already exists');
    user.email = loginAccess.email;
  }
  if (loginAccess.password) user.password = loginAccess.password;
  if (loginAccess.name) user.name = loginAccess.name;
  if (typeof loginAccess.isActive === 'boolean') user.isActive = loginAccess.isActive;

  if (user.role !== VENDOR_LOGIN_ROLE) user.role = VENDOR_LOGIN_ROLE;

  await attachVendorScopeToLoginUser({ vendor, user });
  vendor.loginUser = user._id;
  vendor.loginEmail = user.email;
  vendor.loginEnabled = user.isActive;
};

const parseDateValue = (value, fieldName) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, `Invalid date for ${fieldName}`);
  }
  return parsed;
};

const getPlanByIdFromCatalog = (catalog, planId) => catalog.plans.find((plan) => plan.id === planId);

const validateAddons = (catalog, addons = []) => {
  if (!Array.isArray(addons)) throw new ApiError(400, 'addons must be an array');
  const allowed = new Set(catalog.addons.map((addon) => addon.name));
  const invalid = addons.filter((addon) => !allowed.has(addon));
  if (invalid.length) {
    throw new ApiError(400, `Invalid addons: ${invalid.join(', ')}`);
  }
  return addons;
};

const billingMultiplier = (cycle) => {
  if (cycle === 'semiAnnual') return 6;
  if (cycle === 'annual') return 12;
  return 1;
};

const resolveSubscriptionAmount = ({ catalog, planId, billingCycle, addons = [], amount }) => {
  const amountNum = Number(amount);
  if (!Number.isNaN(amountNum) && amountNum >= 0) return amountNum;

  const plan = getPlanByIdFromCatalog(catalog, planId);
  if (!plan) throw new ApiError(404, 'Plan not found');

  const planPrice = Number(plan.pricing?.[billingCycle] || 0);
  const addonMonthlyTotal = addons.reduce((sum, addonName) => {
    const addon = catalog.addons.find((row) => row.name === addonName);
    return sum + Number(addon?.monthlyPrice || 0);
  }, 0);

  return planPrice + addonMonthlyTotal * billingMultiplier(billingCycle);
};

const recalculateVendorPayments = (vendor) => {
  const history = Array.isArray(vendor.paymentHistory) ? vendor.paymentHistory : [];
  vendor.totalPaid = history.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  if (!history.length) {
    vendor.lastPaymentDate = undefined;
    return;
  }

  const latest = history
    .map((payment) => new Date(payment.paymentDate || payment.createdAt || 0))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  vendor.lastPaymentDate = Number.isNaN(latest.getTime()) ? undefined : latest;
};

const buildSubscriptionPayload = async (body, existing = {}) => {
  const catalog = await getPlanCatalog();
  const planId = body.planId || existing.planId || 'STARTER';
  const billingCycle = body.billingCycle || existing.billingCycle || 'monthly';
  const status = body.status || existing.status || 'ACTIVE';
  const addons = validateAddons(catalog, body.addons || existing.addons || []);

  if (!getPlanByIdFromCatalog(catalog, planId)) {
    throw new ApiError(404, 'Plan not found');
  }
  if (!BILLING_CYCLES.includes(billingCycle)) {
    throw new ApiError(400, `billingCycle must be one of: ${BILLING_CYCLES.join(', ')}`);
  }
  if (!SUBSCRIPTION_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${SUBSCRIPTION_STATUSES.join(', ')}`);
  }

  const startsOn = parseDateValue(body.startsOn, 'startsOn') || existing.startsOn || new Date();
  const endsOn = parseDateValue(body.endsOn, 'endsOn') || existing.endsOn;
  const nextBillingDate =
    parseDateValue(body.nextBillingDate, 'nextBillingDate') || existing.nextBillingDate || undefined;

  if (endsOn && new Date(endsOn).getTime() <= new Date(startsOn).getTime()) {
    throw new ApiError(400, 'endsOn must be after startsOn');
  }
  if (nextBillingDate && new Date(nextBillingDate).getTime() < new Date(startsOn).getTime()) {
    throw new ApiError(400, 'nextBillingDate cannot be before startsOn');
  }

  const amount = resolveSubscriptionAmount({
    catalog,
    planId,
    billingCycle,
    addons,
    amount: body.amount ?? existing.amount
  });

  return {
    planId,
    billingCycle,
    amount,
    addons,
    status,
    startsOn,
    endsOn,
    nextBillingDate
  };
};

const pushSubscriptionHistory = (vendor, action, actorId) => {
  const current = vendor.subscription ? toPlain(vendor.subscription) : null;
  if (!current) return;
  vendor.subscriptionHistory = Array.isArray(vendor.subscriptionHistory) ? vendor.subscriptionHistory : [];
  vendor.subscriptionHistory.push({
    ...current,
    action,
    changedBy: actorId || null,
    changedAt: new Date().toISOString()
  });
};

const findVendorForAuthenticatedTenant = async (user) => {
  if (!user) return null;
  if (user.restaurantId) return Vendor.findById(user.restaurantId).populate('loginUser', 'name email role isActive');
  if (user.role === ROLES.RESTAURANT_OWNER) {
    return Vendor.findOne({ loginUser: user._id }).populate('loginUser', 'name email role isActive');
  }
  if (user.ownerUser) {
    return Vendor.findOne({ loginUser: user.ownerUser }).populate('loginUser', 'name email role isActive');
  }
  return null;
};

export const getVendors = asyncHandler(async (req, res) => {
  const { search = '', status = '', planId = '', isActive = '' } = req.query;

  const query = {};
  if (status) query['subscription.status'] = status;
  if (planId) query['subscription.planId'] = planId;
  if (isActive === 'true') query.isActive = true;
  if (isActive === 'false') query.isActive = false;

  if (search) {
    query.$or = [
      { vendorName: { $regex: search, $options: 'i' } },
      { contactPerson: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  const vendors = await Vendor.find(query)
    .populate('createdBy', 'name role')
    .populate('loginUser', 'name email role isActive')
    .sort({ createdAt: -1 });
  const data = await attachUsersToVendors(vendors);
  res.json({ data });
});

export const getVendorById = asyncHandler(async (req, res) => {
  const vendor = await findVendorByIdWithPopulate(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');
  const [data] = await attachUsersToVendors([vendor]);
  res.json({ data });
});

export const createVendor = asyncHandler(async (req, res) => {
  const { vendorName, contactPerson, email, phone, address, isActive, notes = '', subscription = {}, loginAccess } = req.body;

  if (!vendorName) throw new ApiError(400, 'vendorName is required');
  const parsedLoginAccess = parseLoginPayload(loginAccess);

  const subscriptionPayload = await buildSubscriptionPayload(subscription, {});

  let vendor;
  let createdLoginUser = null;
  try {
    vendor = await Vendor.create({
      vendorName,
      contactPerson: contactPerson || '',
      email: email || '',
      phone: phone || '',
      address: address || '',
      isActive: typeof isActive === 'boolean' ? isActive : true,
      notes: notes || '',
      subscription: subscriptionPayload,
      createdBy: req.user?._id
    });

    if (parsedLoginAccess) {
      createdLoginUser = await createVendorLoginAccount({ vendorName, loginAccess: parsedLoginAccess });
      await attachVendorScopeToLoginUser({ vendor, user: createdLoginUser });
      vendor.loginUser = createdLoginUser._id;
      vendor.loginEmail = createdLoginUser.email;
      vendor.loginEnabled = createdLoginUser.isActive;
      await vendor.save();
    }
  } catch (error) {
    if (vendor?._id) {
      await Vendor.findByIdAndDelete(vendor._id);
    }
    if (createdLoginUser?._id) {
      await User.findByIdAndDelete(createdLoginUser._id);
    }
    throw error;
  }

  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.status(201).json({ data });
});

export const updateVendor = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  const parsedLoginAccess = parseLoginPayload(req.body.loginAccess);

  const fields = ['vendorName', 'contactPerson', 'email', 'phone', 'address', 'notes'];
  fields.forEach((field) => {
    if (typeof req.body[field] !== 'undefined') vendor[field] = req.body[field];
  });

  if (typeof req.body.isActive !== 'undefined') {
    vendor.isActive = Boolean(req.body.isActive);
  }

  await syncVendorLoginAccount({
    vendor,
    loginAccess: parsedLoginAccess,
    vendorName: vendor.vendorName
  });

  await vendor.save();
  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ data });
});

export const deleteVendor = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');
  if (vendor.loginUser) {
    await User.findByIdAndDelete(vendor.loginUser);
  }
  await vendor.deleteOne();
  res.json({ message: 'Vendor deleted' });
});

export const updateVendorSubscription = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  pushSubscriptionHistory(vendor, 'UPDATED', req.user?._id);
  vendor.subscription = await buildSubscriptionPayload(req.body, vendor.subscription || {});
  await vendor.save();

  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ data });
});

export const updateVendorSubscriptionStatus = asyncHandler(async (req, res) => {
  const { action } = req.params;
  const normalizedAction = String(action || '').toUpperCase();
  const nextStatusByAction = {
    ACTIVATE: 'ACTIVE',
    REACTIVATE: 'ACTIVE',
    SUSPEND: 'PAUSED',
    CANCEL: 'CANCELLED'
  };
  const nextStatus = nextStatusByAction[normalizedAction];
  if (!nextStatus) throw new ApiError(400, 'Unsupported subscription action');

  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');
  if (vendor.subscription?.status === nextStatus) {
    throw new ApiError(409, `Subscription is already ${nextStatus}`);
  }

  pushSubscriptionHistory(vendor, normalizedAction, req.user?._id);
  vendor.subscription = await buildSubscriptionPayload({ ...vendor.subscription, status: nextStatus }, vendor.subscription || {});
  await vendor.save();

  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ data });
});

export const getMyVendorSubscription = asyncHandler(async (req, res) => {
  const vendor = await findVendorForAuthenticatedTenant(req.user);
  if (!vendor) throw new ApiError(404, 'Subscription not found');

  const plain = toPlain(vendor);
  res.json({
    data: {
      vendor: {
        _id: plain._id,
        vendorName: plain.vendorName,
        address: plain.address || '',
        phone: plain.phone || '',
        email: plain.email || '',
        isActive: plain.isActive
      },
      subscription: plain.subscription || null,
      subscriptionHistory: plain.subscriptionHistory || [],
      paymentHistory: plain.paymentHistory || [],
      totalPaid: plain.totalPaid || 0
    }
  });
});

export const addVendorSubscriptionPayment = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  const amount = Number(req.body.amount);
  if (Number.isNaN(amount) || amount <= 0) {
    throw new ApiError(400, 'amount must be greater than 0');
  }

  const paymentMethod = req.body.paymentMethod || 'ONLINE';
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    throw new ApiError(400, `paymentMethod must be one of: ${PAYMENT_METHODS.join(', ')}`);
  }

  const paymentDate = parseDateValue(req.body.paymentDate, 'paymentDate') || new Date();

  vendor.paymentHistory.push({
    amount,
    paymentMethod,
    paymentDate,
    reference: req.body.reference || '',
    note: req.body.note || ''
  });

  recalculateVendorPayments(vendor);
  await vendor.save();

  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.status(201).json({ data });
});

export const updateVendorSubscriptionPayment = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  const payment = vendor.paymentHistory.id(req.params.paymentId);
  if (!payment) throw new ApiError(404, 'Subscription payment record not found');

  if (typeof req.body.amount !== 'undefined') {
    const amount = Number(req.body.amount);
    if (Number.isNaN(amount) || amount <= 0) throw new ApiError(400, 'amount must be greater than 0');
    payment.amount = amount;
  }

  if (typeof req.body.paymentMethod !== 'undefined') {
    if (!PAYMENT_METHODS.includes(req.body.paymentMethod)) {
      throw new ApiError(400, `paymentMethod must be one of: ${PAYMENT_METHODS.join(', ')}`);
    }
    payment.paymentMethod = req.body.paymentMethod;
  }

  if (typeof req.body.paymentDate !== 'undefined') {
    payment.paymentDate = parseDateValue(req.body.paymentDate, 'paymentDate');
  }

  if (typeof req.body.reference !== 'undefined') payment.reference = req.body.reference;
  if (typeof req.body.note !== 'undefined') payment.note = req.body.note;

  recalculateVendorPayments(vendor);
  await vendor.save();

  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ data });
});

export const deleteVendorSubscriptionPayment = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  const payment = vendor.paymentHistory.id(req.params.paymentId);
  if (!payment) throw new ApiError(404, 'Subscription payment record not found');

  payment.deleteOne();
  recalculateVendorPayments(vendor);
  await vendor.save();

  const [data] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ data });
});

export const vendorSubscriptionOverview = asyncHandler(async (_req, res) => {
  const vendors = await Vendor.find({}).sort({ createdAt: -1 });

  const summary = vendors.reduce(
    (acc, vendor) => {
      acc.totalVendors += 1;
      if (vendor.isActive) acc.activeVendors += 1;
      if (vendor.subscription?.status === 'ACTIVE') acc.activeSubscriptions += 1;

      const cycle = vendor.subscription?.billingCycle || 'monthly';
      const amount = Number(vendor.subscription?.amount || 0);
      if (vendor.subscription?.status === 'ACTIVE') {
        if (cycle === 'monthly') acc.monthlyRecurringRevenue += amount;
        if (cycle === 'semiAnnual') acc.monthlyRecurringRevenue += amount / 6;
        if (cycle === 'annual') acc.monthlyRecurringRevenue += amount / 12;
      }

      acc.totalSubscriptionIncome += Number(vendor.totalPaid || 0);
      return acc;
    },
    {
      totalVendors: 0,
      activeVendors: 0,
      activeSubscriptions: 0,
      monthlyRecurringRevenue: 0,
      totalSubscriptionIncome: 0
    }
  );

  const byPlan = vendors.reduce((acc, vendor) => {
    const key = vendor.subscription?.planId || 'UNKNOWN';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const byStatus = vendors.reduce((acc, vendor) => {
    const key = vendor.subscription?.status || 'UNKNOWN';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  res.json({
    data: {
      summary,
      distributions: {
        byPlan: Object.entries(byPlan).map(([planId, count]) => ({ planId, count })),
        byStatus: Object.entries(byStatus).map(([status, count]) => ({ status, count }))
      }
    }
  });
});

const normalizeBranchCode = (code, name, existingBranches = []) => {
  const raw = String(code || name || 'BR')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 12) || 'BR';

  let candidate = raw;
  let suffix = 2;
  const taken = new Set(existingBranches.map((b) => String(b.code || '').toUpperCase()));
  while (taken.has(candidate)) {
    candidate = `${raw}-${suffix}`;
    suffix += 1;
  }
  return candidate;
};

export const getVendorBranches = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');
  res.json({ data: Array.isArray(vendor.branches) ? vendor.branches : [] });
});

const addBranchToVendor = async (vendor, payload = {}) => {
  const name = String(payload.name || '').trim();
  if (!name) throw new ApiError(400, 'Branch name is required');

  const branches = Array.isArray(vendor.branches) ? [...vendor.branches] : [];
  const duplicate = branches.some((b) => String(b.name || '').trim().toLowerCase() === name.toLowerCase());
  if (duplicate) throw new ApiError(409, 'Branch name already exists for this vendor');

  const isMainBranch = branches.length === 0 ? true : Boolean(payload.isMainBranch);
  const nextBranches = isMainBranch
    ? branches.map((b) => ({ ...b, isMainBranch: false }))
    : branches;

  const now = new Date().toISOString();
  const branch = {
    _id: crypto.randomUUID().replace(/-/g, '').slice(0, 24),
    name,
    code: normalizeBranchCode(payload.code, name, nextBranches),
    phone: String(payload.phone || '').trim(),
    address: String(payload.address || '').trim(),
    isMainBranch,
    isActive: payload.isActive !== false && payload.isActive !== 'false',
    createdAt: now,
    updatedAt: now
  };

  nextBranches.push(branch);
  vendor.branches = nextBranches;
  await vendor.save();
  return branch;
};

const updateBranchOnVendor = async (vendor, branchId, payload = {}) => {
  const branches = Array.isArray(vendor.branches) ? [...vendor.branches] : [];
  const index = branches.findIndex((b) => String(b._id) === String(branchId));
  if (index < 0) throw new ApiError(404, 'Branch not found');

  const current = branches[index];
  const nextName = payload.name !== undefined ? String(payload.name || '').trim() : current.name;
  if (!nextName) throw new ApiError(400, 'Branch name is required');

  const duplicate = branches.some(
    (b, i) => i !== index && String(b.name || '').trim().toLowerCase() === nextName.toLowerCase()
  );
  if (duplicate) throw new ApiError(409, 'Branch name already exists for this vendor');

  const isMainBranch =
    payload.isMainBranch !== undefined ? Boolean(payload.isMainBranch) : Boolean(current.isMainBranch);

  const otherBranches = branches.filter((_, i) => i !== index);
  const nextCode =
    payload.code !== undefined && String(payload.code).trim()
      ? normalizeBranchCode(payload.code, nextName, otherBranches)
      : current.code;

  const updated = {
    ...current,
    name: nextName,
    code: nextCode,
    phone: payload.phone !== undefined ? String(payload.phone || '').trim() : current.phone,
    address: payload.address !== undefined ? String(payload.address || '').trim() : current.address,
    isMainBranch,
    isActive:
      payload.isActive !== undefined
        ? payload.isActive !== false && payload.isActive !== 'false'
        : current.isActive !== false,
    updatedAt: new Date().toISOString()
  };

  vendor.branches = branches.map((b, i) => {
    if (i === index) return updated;
    return isMainBranch ? { ...b, isMainBranch: false } : b;
  });

  await vendor.save();
  return updated;
};

const deleteBranchFromVendor = async (vendor, branchId) => {
  const branches = Array.isArray(vendor.branches) ? [...vendor.branches] : [];
  const target = branches.find((b) => String(b._id) === String(branchId));
  if (!target) throw new ApiError(404, 'Branch not found');

  const remaining = branches.filter((b) => String(b._id) !== String(branchId));
  if (target.isMainBranch && remaining.length > 0) {
    remaining[0] = { ...remaining[0], isMainBranch: true };
  }

  vendor.branches = remaining;
  await vendor.save();
};

const assertUnrestrictedBranchManager = (user) => {
  const assignedIds = Array.isArray(user?.branchIds) ? user.branchIds.map(String).filter(Boolean) : [];
  if (assignedIds.length > 0 && user?.role !== ROLES.RESTAURANT_OWNER) {
    throw new ApiError(403, 'Branch-restricted staff cannot manage vendor branches');
  }
};

export const addVendorBranch = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  const branch = await addBranchToVendor(vendor, req.body);
  const [populatedVendor] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.status(201).json({ data: branch, vendor: populatedVendor });
});

export const updateVendorBranch = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  const updated = await updateBranchOnVendor(vendor, req.params.branchId, req.body);
  const [populatedVendor] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ data: updated, vendor: populatedVendor });
});

export const deleteVendorBranch = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.params.id);
  if (!vendor) throw new ApiError(404, 'Vendor not found');

  await deleteBranchFromVendor(vendor, req.params.branchId);
  const [populatedVendor] = await attachUsersToVendors([await findVendorByIdWithPopulate(vendor._id)]);
  res.json({ message: 'Branch deleted', vendor: populatedVendor });
});

export const getMyVendorBranches = asyncHandler(async (req, res) => {
  const vendor = await findVendorForAuthenticatedTenant(req.user);
  if (!vendor) {
    return res.json({ data: [] });
  }
  const allBranches = Array.isArray(vendor.branches) ? vendor.branches : [];
  const assignedIds = Array.isArray(req.user?.branchIds) ? req.user.branchIds.map(String).filter(Boolean) : [];
  const isRestricted = assignedIds.length > 0 && req.user?.role !== ROLES.RESTAURANT_OWNER;
  const visibleBranches = isRestricted
    ? allBranches.filter((branch) => assignedIds.includes(String(branch._id)))
    : allBranches;
  res.json({ data: visibleBranches });
});

export const addMyVendorBranch = asyncHandler(async (req, res) => {
  assertUnrestrictedBranchManager(req.user);
  const vendor = await findVendorForAuthenticatedTenant(req.user);
  if (!vendor) throw new ApiError(404, 'Vendor account not found');
  const branch = await addBranchToVendor(vendor, req.body);
  res.status(201).json({ data: branch, branches: vendor.branches });
});

export const updateMyVendorBranch = asyncHandler(async (req, res) => {
  assertUnrestrictedBranchManager(req.user);
  const vendor = await findVendorForAuthenticatedTenant(req.user);
  if (!vendor) throw new ApiError(404, 'Vendor account not found');
  const updated = await updateBranchOnVendor(vendor, req.params.branchId, req.body);
  res.json({ data: updated, branches: vendor.branches });
});

export const deleteMyVendorBranch = asyncHandler(async (req, res) => {
  assertUnrestrictedBranchManager(req.user);
  const vendor = await findVendorForAuthenticatedTenant(req.user);
  if (!vendor) throw new ApiError(404, 'Vendor account not found');
  await deleteBranchFromVendor(vendor, req.params.branchId);
  res.json({ message: 'Branch deleted', branches: vendor.branches });
});
