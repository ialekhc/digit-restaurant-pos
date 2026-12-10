import { Router } from 'express';
import { getPermissions, getPermissionRegistrySummary } from './accessController.js';
import { authenticate } from './auth.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission } from './permissions.js';

const router = Router();

router.use(authenticate);
router.get('/', requireAnyPermission([PERMISSIONS.USER_VIEW, PERMISSIONS.PLATFORM_VIEW, PERMISSIONS.SETTINGS_VIEW]), getPermissions);
router.get('/summary', requireAnyPermission([PERMISSIONS.USER_VIEW, PERMISSIONS.PLATFORM_VIEW]), getPermissionRegistrySummary);

export default router;
