import vendorRoutes from './vendorRoutes.js';
import planRoutes from './planRoutes.js';

export { Vendor } from './Vendor.js';
export { PlanConfig } from './PlanConfig.js';
export * as restaurantRepository from './restaurantRepository.js';
export * as branchRepository from './branchRepository.js';
export * from './featureGate.js';
export {
  getPlanCatalogForConfig,
  getPlanCatalog,
  getPlanById,
  getOrCreatePlanConfig,
  resolveEnabledFeatures,
  getActivePlanContext,
  updatePlanCatalog,
  isFeatureEnabled,
  ensureFeatureEnabled,
  getStaffAccountLimit,
  getActiveStaffCount,
  ensureStaffLimitAvailable
} from './planService.js';
export { vendorRoutes, planRoutes };

export const vendorsModule = {
  name: 'vendors',
  mounts: [
    { path: '/vendors', router: vendorRoutes },
    { path: '/plans', router: planRoutes }
  ]
};
