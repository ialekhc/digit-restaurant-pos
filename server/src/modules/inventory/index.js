import { generateScopedSerial } from '../../shared/index.js';
import { PurchaseEntry } from './PurchaseEntry.js';
import inventoryRoutes from './inventoryRoutes.js';
import purchaseRoutes from './purchaseRoutes.js';
import supplierRoutes from './supplierRoutes.js';

export const generatePurchaseNumber = (user) =>
  generateScopedSerial({ model: PurchaseEntry, field: 'purchaseNumber', prefix: 'PUR', user });

export { InventoryItem } from './InventoryItem.js';
export { PurchaseEntry };
export { Supplier } from './Supplier.js';
export * as inventoryRepository from './inventoryRepository.js';
export * as supplierRepository from './supplierRepository.js';
export { inventoryRoutes, purchaseRoutes, supplierRoutes };

export const inventoryModule = {
  name: 'inventory',
  mounts: [
    { path: '/inventory', router: inventoryRoutes },
    { path: '/purchases', router: purchaseRoutes },
    { path: '/suppliers', router: supplierRoutes }
  ]
};
