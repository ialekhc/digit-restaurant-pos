import { Router } from 'express';
import { authModule, registerUserModel, registerVendorLookup } from './auth/index.js';
import { usersModule, User } from './users/index.js';
import { vendorsModule, Vendor } from './vendors/index.js';

registerUserModel(User);
registerVendorLookup(async (userId) => {
  const vendor = await Vendor.findOne({ loginUser: userId }).select('_id');
  return vendor?._id || null;
});
import { menuModule } from './menu/index.js';
import { tablesModule } from './tables/index.js';
import { ordersModule } from './orders/index.js';
import { paymentsModule } from './payments/index.js';
import { inventoryModule } from './inventory/index.js';
import { customersModule } from './customers/index.js';
import { reportsModule } from './reports/index.js';
import { printingModule } from './printing/index.js';
import { mobileModule } from './mobile/index.js';

export const registeredModules = [
  authModule,
  usersModule,
  vendorsModule,
  menuModule,
  tablesModule,
  ordersModule,
  paymentsModule,
  inventoryModule,
  customersModule,
  reportsModule,
  printingModule,
  mobileModule
];

export const createModulesRouter = () => {
  const router = Router();
  for (const mod of registeredModules) {
    for (const mount of mod.mounts) {
      router.use(mount.path, mount.router);
    }
  }
  return router;
};

export default createModulesRouter();
