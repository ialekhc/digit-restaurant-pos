import customerRoutes from './customerRoutes.js';

export { Customer } from './Customer.js';
export * as customerRepository from './customerRepository.js';
export { customerRoutes };

export const customersModule = {
  name: 'customers',
  mounts: [{ path: '/customers', router: customerRoutes }]
};
