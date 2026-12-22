import { Router } from 'express';
import { authenticate } from '../auth/index.js';
import {
  getMobileBootstrap,
  getMobileConfig,
  getMobileSync,
  listMobileDevices,
  mobileLogin,
  registerMobileDevice,
  unregisterMobileDevice
} from './mobileController.js';

const router = Router();

router.get('/config', getMobileConfig);
router.post('/auth/login', mobileLogin);

router.use(authenticate);

router.get('/bootstrap', getMobileBootstrap);
router.get('/sync', getMobileSync);
router.get('/devices', listMobileDevices);
router.post('/devices/register', registerMobileDevice);
router.delete('/devices/:deviceId', unregisterMobileDevice);

export default router;
