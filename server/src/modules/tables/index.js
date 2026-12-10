import tableRoutes from './tableRoutes.js';

export { Table } from './Table.js';
export { syncTableStatusFromOrders } from './tableWorkflowService.js';
export { tableRoutes };

export const tablesModule = {
  name: 'tables',
  mounts: [{ path: '/tables', router: tableRoutes }]
};
