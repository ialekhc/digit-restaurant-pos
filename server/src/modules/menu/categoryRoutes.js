import { Router } from 'express';
import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory
} from './categoryController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.CATEGORY_MANAGEMENT));

router.route('/').get(requirePermission(PERMISSIONS.MENU_VIEW), getCategories).post(requirePermission(PERMISSIONS.MENU_CREATE), createCategory);

router
  .route('/:id')
  .put(requirePermission(PERMISSIONS.MENU_UPDATE), updateCategory)
  .delete(requirePermission(PERMISSIONS.MENU_DELETE), deleteCategory);

export default router;
