import { Router } from 'express';
import {
  createSupplier,
  deleteSupplier,
  getSuppliers,
  updateSupplier
} from './supplierController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.SUPPLIER_MANAGEMENT));

router.route('/').get(requirePermission(PERMISSIONS.SUPPLIER_VIEW), getSuppliers).post(requirePermission(PERMISSIONS.SUPPLIER_CREATE), createSupplier);
router.route('/:id').put(requirePermission(PERMISSIONS.SUPPLIER_UPDATE), updateSupplier).delete(requirePermission(PERMISSIONS.SUPPLIER_DELETE), deleteSupplier);

export default router;
