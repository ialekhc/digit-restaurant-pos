import { createPostgresModel } from '../../shared/index.js';

export const MobileDevice = createPostgresModel('MobileDevice', 'mobile_devices', {
  userId: { type: 'String', default: null },
  restaurantId: { type: 'String', default: null },
  branchId: { type: 'String', default: null },
  deviceId: { type: 'String', default: '' },
  platform: { type: 'String', default: 'unknown' },
  deviceName: { type: 'String', default: '' },
  appVersion: { type: 'String', default: '' },
  pushToken: { type: 'String', default: '' },
  lastSeenAt: { type: 'Date', default: null },
  isActive: { type: 'Boolean', default: true }
});
