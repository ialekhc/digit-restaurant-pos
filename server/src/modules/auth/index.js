import authRoutes from './authRoutes.js';
import meRoutes from './meRoutes.js';
import permissionRoutes from './permissionRoutes.js';
import roleRoutes from './roleRoutes.js';

export * from './auth.js';
export * from './permissions.js';
export { registerUserModel, registerVendorLookup } from './authContext.js';
export {
  isPlatformScopeUser,
  resolveTenantScope,
  buildTenantScopedQuery,
  withTenantFields
} from './tenantScopeService.js';

export { authRoutes, meRoutes, permissionRoutes, roleRoutes };

export const authModule = {
  name: 'auth',
  mounts: [
    { path: '/auth', router: authRoutes },
    { path: '/me', router: meRoutes },
    { path: '/permissions', router: permissionRoutes },
    { path: '/roles', router: roleRoutes }
  ]
};
