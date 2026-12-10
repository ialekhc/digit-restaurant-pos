import { generateScopedSerial } from '../../shared/index.js';
import { Payment } from './Payment.js';
import paymentRoutes from './paymentRoutes.js';

export const generateBillNumber = (user) =>
  generateScopedSerial({ model: Payment, field: 'billNumber', prefix: 'BILL', user });

export { Payment };
export * as paymentRepository from './paymentRepository.js';
export { paymentRoutes };

export const paymentsModule = {
  name: 'payments',
  mounts: [{ path: '/payments', router: paymentRoutes }]
};
