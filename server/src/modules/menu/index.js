import categoryRoutes from './categoryRoutes.js';
import menuItemRoutes from './menuItemRoutes.js';

export { Category } from './Category.js';
export { MenuItem } from './MenuItem.js';
export * as menuRepository from './menuRepository.js';
export { categoryRoutes, menuItemRoutes };

export const menuModule = {
  name: 'menu',
  mounts: [
    { path: '/categories', router: categoryRoutes },
    { path: '/menu-items', router: menuItemRoutes }
  ]
};
