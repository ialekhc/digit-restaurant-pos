import { Router } from 'express';
import {
  getActivePlanController,
  getPlanCatalogController,
  updateActivePlanController,
  updatePlanCatalogController
} from './planController.js';
import { authenticate } from '../auth/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission, requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate);

router.get('/catalog', requireAnyPermission([PERMISSIONS.SUBSCRIPTION_VIEW, PERMISSIONS.PLATFORM_VIEW, PERMISSIONS.SETTINGS_VIEW]), getPlanCatalogController);
router.put('/catalog', requirePermission(PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE), updatePlanCatalogController);
router.get('/active', getActivePlanController);
router.put('/active', requireAnyPermission([PERMISSIONS.SUBSCRIPTION_MANAGE, PERMISSIONS.PLATFORM_SUBSCRIPTIONS_MANAGE]), updateActivePlanController);

export default router;
