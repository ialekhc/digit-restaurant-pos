import { Router } from 'express';
import {
  claimPrintJob,
  completePrintJob,
  failPrintJob,
  getPendingPrintJobs,
  retryPrintJobController
} from './printJobController.js';
import { authenticate } from '../auth/index.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission } from '../auth/index.js';

const router = Router();
const printStationPermissions = [
  PERMISSIONS.PLATFORM_MANAGE,
  PERMISSIONS.SETTINGS_VIEW,
  PERMISSIONS.KITCHEN_VIEW_ORDERS,
  PERMISSIONS.PAYMENT_VIEW,
  PERMISSIONS.ORDER_VIEW,
  PERMISSIONS.ORDER_CREATE
];

router.use(authenticate, requireAnyPermission(printStationPermissions));

router.get('/pending', getPendingPrintJobs);
router.post('/:jobId/claim', claimPrintJob);
router.post('/:jobId/complete', completePrintJob);
router.post('/:jobId/fail', failPrintJob);
router.post('/:jobId/retry', retryPrintJobController);

export default router;
