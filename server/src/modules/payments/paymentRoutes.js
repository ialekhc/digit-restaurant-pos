import { Router } from 'express';
import { createPayment, getPaymentById, getPayments, settleCreditPayment } from './paymentController.js';
import { authenticate } from '../auth/index.js';
import { featureGate } from '../vendors/index.js';
import { FEATURE_KEYS } from '../../shared/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requirePermission } from '../auth/index.js';

const router = Router();

router.use(authenticate, featureGate(FEATURE_KEYS.BASIC_BILLING));

router.route('/').post(requirePermission(PERMISSIONS.PAYMENT_COLLECT), createPayment).get(requirePermission(PERMISSIONS.PAYMENT_VIEW), getPayments);
router.route('/:id').get(requirePermission(PERMISSIONS.PAYMENT_VIEW), getPaymentById);
router.patch('/:id/settle', requirePermission(PERMISSIONS.PAYMENT_COLLECT), settleCreditPayment);

export default router;
