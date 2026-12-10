import { Router } from 'express';
import {
  createCustomer,
  deleteCustomer,
  getCustomerOrderHistory,
  getCustomers,
  updateCustomer
} from './customerController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.CUSTOMER_MANAGEMENT));

router.route('/').get(requirePermission(PERMISSIONS.CUSTOMER_VIEW), getCustomers).post(requirePermission(PERMISSIONS.CUSTOMER_CREATE), createCustomer);

router
  .route('/:id')
  .put(requirePermission(PERMISSIONS.CUSTOMER_UPDATE), updateCustomer)
  .delete(requirePermission(PERMISSIONS.CUSTOMER_DELETE), deleteCustomer);

router.get('/:id/order-history', requirePermission(PERMISSIONS.CUSTOMER_VIEW), getCustomerOrderHistory);

export default router;
