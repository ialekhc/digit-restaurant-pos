import { generateScopedSerial } from '../../shared/index.js';
import { Order } from './Order.js';
import orderRoutes from './orderRoutes.js';
import publicRoutes from './publicRoutes.js';

export const generateOrderNumber = (user) =>
  generateScopedSerial({ model: Order, field: 'orderNumber', prefix: 'ORD', user });

export { Order };
export * as orderRepository from './orderRepository.js';
export { orderRoutes, publicRoutes };

export const ordersModule = {
  name: 'orders',
  mounts: [
    { path: '/orders', router: orderRoutes },
    { path: '/public', router: publicRoutes }
  ]
};
