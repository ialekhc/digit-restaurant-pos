import jwt from 'jsonwebtoken';
import { asyncHandler } from '../../shared/index.js';
import { ApiError } from '../../shared/index.js';
import { getUserModel } from './authContext.js';
import { PERMISSIONS } from '../../shared/index.js';
import { hasPermission } from '../../shared/index.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw new ApiError(401, 'Unauthorized: token missing');
  }

  const token = authHeader.split(' ')[1];
  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new ApiError(401, 'Unauthorized: invalid token');
  }

  const User = getUserModel();
  const user = await User.findById(decoded.id).select('-password');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'Unauthorized: user not found or inactive');
  }

  const requestedBranchId = String(req.headers['x-branch-id'] || '').trim();
  Object.defineProperty(user, '_requestedBranchId', {
    value: requestedBranchId || null,
    enumerable: false,
    configurable: true
  });

  req.user = user;
  req.branchId = requestedBranchId || null;
  next();
});

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      throw new ApiError(401, 'Unauthorized');
    }

    if (hasPermission(req.user, PERMISSIONS.PLATFORM_MANAGE)) {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(403, 'Forbidden: insufficient permissions');
    }

    next();
  };
};
