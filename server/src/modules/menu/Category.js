import { createPostgresModel } from '../../shared/index.js';

export const Category = createPostgresModel('Category', {
  collection: 'categories',
  defaults: {
    description: '',
    menuType: 'FOOD',
    isActive: true
  },
  unique: [['restaurantId', 'name', 'menuType']]
});
