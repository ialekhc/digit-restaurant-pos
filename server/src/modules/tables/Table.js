import { createPostgresModel } from '../../shared/index.js';

export const Table = createPostgresModel('Table', {
  collection: 'tables',
  defaults: {
    status: 'AVAILABLE'
  },
  unique: [['restaurantId', 'tableNumber']]
});
