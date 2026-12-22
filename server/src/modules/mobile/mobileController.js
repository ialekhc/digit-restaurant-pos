import {
  ACTIVE_ORDER_STATUSES,
  ApiError,
  asyncHandler,
  buildPublicUser,
  generateToken
} from '../../shared/index.js';
import { buildTenantScopedQuery, resolveTenantScope } from '../auth/index.js';
import { Category, MenuItem } from '../menu/index.js';
import { Order } from '../orders/index.js';
import { Table } from '../tables/index.js';
import { User } from '../users/index.js';
import { Vendor } from '../vendors/index.js';
import { MobileDevice } from './MobileDevice.js';

const resolveVisibleBranches = async (user, scope) => {
  if (!scope?.restaurantId) return [];
  const vendor = await Vendor.findById(scope.restaurantId);
  if (!vendor) return [];

  const allBranches = Array.isArray(vendor.branches) ? vendor.branches : [];
  if (scope.isBranchRestricted) {
    return allBranches.filter((b) => scope.assignedBranchIds.includes(String(b._id)));
  }
  return allBranches;
};

const buildVendorSummary = async (scope) => {
  if (!scope?.restaurantId) return null;
  const vendor = await Vendor.findById(scope.restaurantId);
  if (!vendor) return null;
  return {
    _id: vendor._id,
    name: vendor.name || vendor.restaurantName || '',
    phone: vendor.phone || '',
    address: vendor.address || '',
    email: vendor.email || '',
    currency: vendor.currency || 'NPR'
  };
};

const upsertDeviceRecord = async ({ user, scope, body = {} }) => {
  const deviceId = String(body.deviceId || '').trim();
  if (!deviceId) return null;

  const now = new Date().toISOString();
  const payload = {
    userId: String(user._id),
    restaurantId: scope?.restaurantId ? String(scope.restaurantId) : null,
    branchId: scope?.activeBranchId ? String(scope.activeBranchId) : null,
    deviceId,
    platform: String(body.platform || 'unknown').trim().toLowerCase(),
    deviceName: String(body.deviceName || '').trim(),
    appVersion: String(body.appVersion || '').trim(),
    pushToken: String(body.pushToken || '').trim(),
    lastSeenAt: now,
    isActive: true
  };

  const existing = await MobileDevice.findOne({ userId: String(user._id), deviceId });
  if (existing) {
    Object.assign(existing, payload);
    await existing.save();
    return existing;
  }

  return MobileDevice.create(payload);
};

export const getMobileConfig = asyncHandler(async (_req, res) => {
  res.json({
    data: {
      apiVersion: 'v1',
      serverTime: new Date().toISOString(),
      authScheme: 'Bearer',
      branchHeader: 'x-branch-id',
      capabilities: {
        multiBranch: true,
        bootstrap: true,
        sync: true,
        deviceRegistration: true
      }
    }
  });
});

export const mobileLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid credentials');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'User account is inactive');
  }

  const requestedBranchId = req.get('x-branch-id')?.trim() || req.body?.branchId || null;
  if (requestedBranchId) {
    user._requestedBranchId = String(requestedBranchId);
  }

  const scope = await resolveTenantScope(user);
  const branches = await resolveVisibleBranches(user, scope);
  const vendor = await buildVendorSummary(scope);
  const device = await upsertDeviceRecord({ user, scope, body: req.body });
  const token = generateToken({ id: user._id, role: user.role });

  res.json({
    message: 'Login successful',
    token,
    user: buildPublicUser(user),
    vendor,
    branches,
    activeBranchId: scope.activeBranchId,
    isBranchRestricted: scope.isBranchRestricted,
    device
  });
});

export const getMobileBootstrap = asyncHandler(async (req, res) => {
  const scope = await resolveTenantScope(req.user);
  const [vendor, branches, tableQuery, categoryQuery, menuQuery, orderQuery] = await Promise.all([
    buildVendorSummary(scope),
    resolveVisibleBranches(req.user, scope),
    buildTenantScopedQuery(req.user, {}, { userFields: ['ownerUser'] }),
    buildTenantScopedQuery(req.user, {}, { branchMode: 'none' }),
    buildTenantScopedQuery(req.user, {}, { branchMode: 'none' }),
    buildTenantScopedQuery(
      req.user,
      { status: { $in: ACTIVE_ORDER_STATUSES } },
      { userFields: ['createdBy', 'waiter'] }
    )
  ]);

  const [tables, categories, menuItems, activeOrders] = await Promise.all([
    Table.find(tableQuery).sort({ number: 1 }),
    Category.find(categoryQuery).sort({ name: 1 }),
    MenuItem.find(menuQuery).sort({ name: 1 }),
    Order.find(orderQuery).sort({ createdAt: -1 })
  ]);

  res.json({
    data: {
      serverTime: new Date().toISOString(),
      user: buildPublicUser(req.user),
      vendor,
      branches,
      activeBranchId: scope.activeBranchId,
      isBranchRestricted: scope.isBranchRestricted,
      tables,
      categories,
      menuItems,
      activeOrders
    }
  });
});

export const getMobileSync = asyncHandler(async (req, res) => {
  const scope = await resolveTenantScope(req.user);
  const [tableQuery, orderQuery] = await Promise.all([
    buildTenantScopedQuery(req.user, {}, { userFields: ['ownerUser'] }),
    buildTenantScopedQuery(
      req.user,
      { status: { $in: ACTIVE_ORDER_STATUSES } },
      { userFields: ['createdBy', 'waiter'] }
    )
  ]);

  const [tables, activeOrders] = await Promise.all([
    Table.find(tableQuery).sort({ number: 1 }),
    Order.find(orderQuery).sort({ createdAt: -1 })
  ]);

  const summary = {
    totalTables: tables.length,
    availableTables: tables.filter((t) => t.status === 'AVAILABLE').length,
    occupiedTables: tables.filter((t) => t.status === 'OCCUPIED').length,
    reservedTables: tables.filter((t) => t.status === 'RESERVED').length,
    unavailableTables: tables.filter((t) => t.status === 'UNAVAILABLE').length,
    activeOrdersCount: activeOrders.length
  };

  res.json({
    data: {
      serverTime: new Date().toISOString(),
      activeBranchId: scope.activeBranchId,
      isBranchRestricted: scope.isBranchRestricted,
      summary,
      tables,
      activeOrders
    }
  });
});

export const listMobileDevices = asyncHandler(async (req, res) => {
  const devices = await MobileDevice.find({ userId: String(req.user._id), isActive: true }).sort({
    lastSeenAt: -1
  });
  res.json({ data: devices });
});

export const registerMobileDevice = asyncHandler(async (req, res) => {
  const deviceId = String(req.body?.deviceId || '').trim();
  if (!deviceId) {
    throw new ApiError(400, 'deviceId is required');
  }

  const scope = await resolveTenantScope(req.user);
  const device = await upsertDeviceRecord({ user: req.user, scope, body: req.body });
  res.status(201).json({ data: device });
});

export const unregisterMobileDevice = asyncHandler(async (req, res) => {
  const deviceId = String(req.params.deviceId || '').trim();
  if (!deviceId) {
    throw new ApiError(400, 'deviceId is required');
  }

  const existing = await MobileDevice.findOne({ userId: String(req.user._id), deviceId });
  if (!existing) {
    throw new ApiError(404, 'Registered device not found');
  }

  existing.isActive = false;
  existing.pushToken = '';
  await existing.save();
  res.json({ message: 'Device unregistered' });
});
