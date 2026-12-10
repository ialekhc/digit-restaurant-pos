import { Router } from 'express';
import { createPurchase, getPurchases } from './purchaseController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.INVENTORY_MANAGEMENT));

router.route('/').get(requirePermission(PERMISSIONS.PURCHASE_VIEW), getPurchases).post(requirePermission(PERMISSIONS.PURCHASE_CREATE), createPurchase);

export default router;
