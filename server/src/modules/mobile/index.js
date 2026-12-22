import mobileRoutes from './mobileRoutes.js';

export { MobileDevice } from './MobileDevice.js';
export { mobileRoutes };

export const mobileModule = {
  name: 'mobile',
  mounts: [{ path: '/mobile', router: mobileRoutes }]
};
