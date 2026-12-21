import { ROLES } from '../../shared/index.js';
import { getUserModel, getVendorLookup } from './authContext.js';

const NO_MATCH_ID = '__NO_TENANT_MATCH__';

const unique = (values = []) => [...new Set(values.filter(Boolean).map(String))];

const mergeQueries = (baseQuery = {}, scopeQuery = {}) => {
  if (!scopeQuery || !Object.keys(scopeQuery).length) return baseQuery;
  if (!baseQuery || !Object.keys(baseQuery).length) return scopeQuery;
  return { $and: [baseQuery, scopeQuery] };
};

export const isPlatformScopeUser = (user) => user?.role === ROLES.SUPER_ADMIN;

export const resolveTenantScope = async (user) => {
  if (!user) {
    return {
      platform: false,
      restaurantId: null,
      ownerUserId: null,
      userIds: [],
      assignedBranchIds: [],
      isBranchRestricted: false,
      activeBranchId: null
    };
  }
  if (isPlatformScopeUser(user)) {
    return {
      platform: true,
      restaurantId: null,
      ownerUserId: null,
      userIds: [],
      assignedBranchIds: [],
      isBranchRestricted: false,
      activeBranchId: user._requestedBranchId || null
    };
  }

  let restaurantId = user.restaurantId || null;
  let ownerUserId = user.ownerUser || null;
  const assignedBranchIds = unique(Array.isArray(user.branchIds) ? user.branchIds : []);
  const isBranchRestricted =
    assignedBranchIds.length > 0 && user.role !== ROLES.RESTAURANT_OWNER;

  let activeBranchId = null;
  if (isBranchRestricted) {
    activeBranchId =
      user._requestedBranchId && assignedBranchIds.includes(user._requestedBranchId)
        ? user._requestedBranchId
        : assignedBranchIds[0];
  } else {
    activeBranchId = user._requestedBranchId || null;
  }

  if (user.role === ROLES.CUSTOMER) {
    return {
      platform: false,
      restaurantId,
      ownerUserId,
      userIds: unique([user._id]),
      customerOnly: true,
      assignedBranchIds,
      isBranchRestricted,
      activeBranchId
    };
  }

  if (user.role === ROLES.RESTAURANT_OWNER) {
    ownerUserId = user._id;
    if (!restaurantId) {
      restaurantId = await getVendorLookup()(user._id);
    }
  }

  if (!restaurantId && ownerUserId) {
    const User = getUserModel();
    const owner = await User.findById(ownerUserId).select('restaurantId');
    restaurantId = owner?.restaurantId || null;
  }

  const userQueryBranches = [];
  if (restaurantId) userQueryBranches.push({ restaurantId });
  if (ownerUserId) userQueryBranches.push({ ownerUser: ownerUserId }, { _id: ownerUserId });
  userQueryBranches.push({ _id: user._id });

  const User = getUserModel();
  const tenantUsers = await User.find({ $or: userQueryBranches }).select('_id');
  const userIds = unique([user._id, ownerUserId, ...tenantUsers.map((row) => row._id)]);

  return {
    platform: false,
    restaurantId,
    ownerUserId,
    userIds,
    assignedBranchIds,
    isBranchRestricted,
    activeBranchId
  };
};

export const buildTenantScopedQuery = async (
  user,
  baseQuery = {},
  {
    directField = 'restaurantId',
    userFields = [],
    includeCustomerTenant = false,
    branchField = 'branchId',
    branchMode = 'strict'
  } = {}
) => {
  const scope = await resolveTenantScope(user);
  if (scope.platform) {
    if (branchMode !== 'none' && branchField && scope.activeBranchId) {
      return mergeQueries(baseQuery, { [branchField]: scope.activeBranchId });
    }
    return baseQuery;
  }

  const branches = [];
  if (directField && scope.restaurantId && (!scope.customerOnly || includeCustomerTenant)) {
    branches.push({ [directField]: scope.restaurantId });
  }
  userFields.forEach((field) => {
    if (scope.userIds.length) branches.push({ [field]: { $in: scope.userIds } });
  });

  const scopeQuery = branches.length ? { $or: branches } : { _id: NO_MATCH_ID };
  let scoped = mergeQueries(baseQuery, scopeQuery);

  if (branchMode !== 'none' && branchField && scope.activeBranchId) {
    if (branchMode === 'shared') {
      scoped = mergeQueries(scoped, {
        $or: [
          { [branchField]: scope.activeBranchId },
          { [branchField]: null },
          { [branchField]: { $exists: false } }
        ]
      });
    } else {
      scoped = mergeQueries(scoped, { [branchField]: scope.activeBranchId });
    }
  }

  return scoped;
};

export const withTenantFields = async (user, payload = {}) => {
  const scope = await resolveTenantScope(user);
  const next = { ...payload };
  if (!scope.platform && scope.restaurantId && !next.restaurantId) {
    next.restaurantId = scope.restaurantId;
  }
  if (scope.activeBranchId && !next.branchId) {
    next.branchId = scope.activeBranchId;
  }
  return next;
};
