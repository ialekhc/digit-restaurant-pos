import { Router } from 'express';
import {
  addMyVendorBranch,
  addVendorBranch,
  addVendorSubscriptionPayment,
  createVendor,
  deleteMyVendorBranch,
  deleteVendor,
  deleteVendorBranch,
  deleteVendorSubscriptionPayment,
  getMyVendorBranches,
  getMyVendorSubscription,
  getVendorBranches,
  getVendorById,
  getVendors,
  updateMyVendorBranch,
  updateVendor,
  updateVendorBranch,
  updateVendorSubscription,
  updateVendorSubscriptionStatus,
  updateVendorSubscriptionPayment,
  vendorSubscriptionOverview
} from './vendorController.js';
import { authenticate } from '../auth/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission, requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate);

const requirePlatformVendorAccess = requireAnyPermission([
  PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE,
  PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE
]);

const requireBranchManageAccess = requireAnyPermission([
  PERMISSIONS.SETTINGS_MANAGE,
  PERMISSIONS.USER_ASSIGN_BRANCH
]);

router.get('/my-subscription', requirePermission(PERMISSIONS.SUBSCRIPTION_VIEW), getMyVendorSubscription);
router
  .route('/my-branches')
  .get(getMyVendorBranches)
  .post(requireBranchManageAccess, addMyVendorBranch);
router
  .route('/my-branches/:branchId')
  .put(requireBranchManageAccess, updateMyVendorBranch)
  .delete(requireBranchManageAccess, deleteMyVendorBranch);
router.get('/overview', requirePlatformVendorAccess, vendorSubscriptionOverview);

router
  .route('/')
  .get(requirePlatformVendorAccess, getVendors)
  .post(requirePermission(PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE), createVendor);
router
  .route('/:id')
  .get(requirePlatformVendorAccess, getVendorById)
  .put(requirePermission(PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE), updateVendor)
  .delete(requirePermission(PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE), deleteVendor);

router.put('/:id/subscription', requirePermission(PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE), updateVendorSubscription);
router.post('/:id/subscription/:action', requirePermission(PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE), updateVendorSubscriptionStatus);
router.post('/:id/subscription/payments', requirePermission(PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE), addVendorSubscriptionPayment);
router.put('/:id/subscription/payments/:paymentId', requirePermission(PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE), updateVendorSubscriptionPayment);
router.delete('/:id/subscription/payments/:paymentId', requirePermission(PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE), deleteVendorSubscriptionPayment);

router
  .route('/:id/branches')
  .get(requirePlatformVendorAccess, getVendorBranches)
  .post(requirePermission(PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE), addVendorBranch);

router
  .route('/:id/branches/:branchId')
  .put(requirePermission(PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE), updateVendorBranch)
  .delete(requirePermission(PERMISSIONS.PLATFORM_RESTAURANTS_MANAGE), deleteVendorBranch);

export default router;
