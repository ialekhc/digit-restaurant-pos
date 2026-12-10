import userRoutes from './userRoutes.js';

export { User } from './User.js';
export * as userRepository from './userRepository.js';
export {
  VENDOR_USER_LIMIT,
  isVendorCountedUserRole,
  buildVendorUserQuery,
  countVendorUsers,
  ensureVendorUserLimitAvailable
} from './vendorUserLimitService.js';
export { userRoutes };

export const usersModule = {
  name: 'users',
  mounts: [{ path: '/users', router: userRoutes }]
};
