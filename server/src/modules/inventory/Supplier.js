import { createPostgresModel } from '../../shared/index.js';

export const Supplier = createPostgresModel('Supplier', {
  collection: 'suppliers',
  defaults: {
    email: '',
    address: '',
    companyName: ''
  }
});
