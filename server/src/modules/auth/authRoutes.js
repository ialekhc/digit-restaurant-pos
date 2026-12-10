import { Router } from 'express';
import { changePassword, getProfile, login, register } from './authController.js';
import { authenticate } from './auth.js';
import { PERMISSIONS } from '../../shared/index.js';
import { requirePermission } from './permissions.js';

const router = Router();

router.post('/register', authenticate, requirePermission(PERMISSIONS.USER_CREATE), register);
router.post('/login', login);
router.get('/profile', authenticate, getProfile);
router.put('/change-password', authenticate, changePassword);

export default router;
