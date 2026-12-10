import { PERMISSIONS } from '../../shared/index.js';
import { isFeatureEnabled } from './planService.js';
import { hasPermission } from '../../shared/index.js';
import { ApiError } from '../../shared/index.js';
import { asyncHandler } from '../../shared/index.js';

export const featureGate = (featureKey, message) =>
  asyncHandler(async (req, _res, next) => {
    if (hasPermission(req.user, PERMISSIONS.PLATFORM_MANAGE)) return next();

    const enabled = await isFeatureEnabled(featureKey);
    if (!enabled) {
      throw new ApiError(403, message || `Feature not available in the active plan: ${featureKey}`);
    }
    next();
  });
