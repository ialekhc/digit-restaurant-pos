import { createPostgresModel } from '../../shared/index.js';

export const CATEGORY_MENU_TYPES = ['FOOD', 'DRINK', 'SMOKE', 'COMBO_PLATTER'];

export const Category = createPostgresModel('Category', {
  collection: 'categories',
  defaults: {
    description: '',
    menuType: 'FOOD',
    isActive: true
  },
  unique: [['restaurantId', 'name', 'menuType']]
});
