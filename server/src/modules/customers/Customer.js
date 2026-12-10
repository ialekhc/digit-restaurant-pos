import { createPostgresModel } from '../../shared/index.js';

export const Customer = createPostgresModel('Customer', {
  collection: 'customers',
  defaults: {
    email: '',
    address: '',
    loyaltyPoints: 0
  },
  unique: [['restaurantId', 'phone']]
});
