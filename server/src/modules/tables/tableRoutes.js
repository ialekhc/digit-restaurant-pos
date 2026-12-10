import { Router } from 'express';
import {
  createTable,
  deleteTable,
  getTables,
  transferTable,
  updateTable,
  updateTableStatus
} from './tableController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission, requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.TABLE_MANAGEMENT));

router
  .route('/')
  .get(requireAnyPermission([PERMISSIONS.TABLE_VIEW, PERMISSIONS.ORDER_CREATE]), getTables)
  .post(requirePermission(PERMISSIONS.TABLE_MANAGE), createTable);
router.patch('/transfer', requirePermission(PERMISSIONS.ORDER_TRANSFER), transferTable);

router
  .route('/:id')
  .put(requirePermission(PERMISSIONS.TABLE_MANAGE), updateTable)
  .delete(requirePermission(PERMISSIONS.TABLE_MANAGE), deleteTable);

router.patch('/:id/status', requirePermission(PERMISSIONS.TABLE_ASSIGN), updateTableStatus);

export default router;
