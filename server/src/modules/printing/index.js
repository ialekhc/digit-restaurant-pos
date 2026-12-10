import printerRoutes from './printerRoutes.js';
import printJobRoutes from './printJobRoutes.js';
import qzSecurityRoutes from './qzSecurityRoutes.js';

export { Printer } from './Printer.js';
export { PrintJob } from './PrintJob.js';
export * from './printService.js';
export * as qzSecurityService from './qzSecurityService.js';
export { printerRoutes, printJobRoutes, qzSecurityRoutes };

export const printingModule = {
  name: 'printing',
  mounts: [
    { path: '/printers', router: printerRoutes },
    { path: '/print-jobs', router: printJobRoutes },
    { path: '/qz-security', router: qzSecurityRoutes }
  ]
};
