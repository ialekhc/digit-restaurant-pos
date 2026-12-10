import { Router } from 'express';
import {
  createMenuItem,
  deleteMenuItem,
  getMenuItemById,
  getMenuItems,
  importMenuItems,
  updateMenuItem
} from './menuItemController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { upload } from '../../shared/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission, requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.MENU_MANAGEMENT));

router
  .route('/')
  .get(requireAnyPermission([PERMISSIONS.MENU_VIEW, PERMISSIONS.ORDER_CREATE]), getMenuItems)
  .post(requirePermission(PERMISSIONS.MENU_CREATE), upload.single('image'), createMenuItem);

router.post('/import', requirePermission(PERMISSIONS.MENU_CREATE), importMenuItems);

router
  .route('/:id')
  .get(requireAnyPermission([PERMISSIONS.MENU_VIEW, PERMISSIONS.ORDER_CREATE]), getMenuItemById)
  .put(requirePermission(PERMISSIONS.MENU_UPDATE), upload.single('image'), updateMenuItem)
  .delete(requirePermission(PERMISSIONS.MENU_DELETE), deleteMenuItem);

export default router;
