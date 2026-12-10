import reportRoutes from './reportRoutes.js';

export * as reportService from './reportService.js';
export { reportRoutes };

export const reportsModule = {
  name: 'reports',
  mounts: [{ path: '/reports', router: reportRoutes }]
};
