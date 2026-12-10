import { Router } from 'express';
import { getRolePermissions, getRoles } from './accessController.js';
import { authenticate } from './auth.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requireAnyPermission } from './permissions.js';

const router = Router();

router.use(authenticate, requireAnyPermission([PERMISSIONS.USER_VIEW, PERMISSIONS.USER_ASSIGN_ROLE, PERMISSIONS.PLATFORM_VIEW]));
router.get('/', getRoles);
router.get('/:role/permissions', getRolePermissions);

export default router;
