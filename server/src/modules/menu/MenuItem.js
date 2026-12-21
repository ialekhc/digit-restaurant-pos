import { createPostgresModel } from '../../shared/index.js';

export const MENU_TYPES = ['FOOD', 'DRINK'];
export const activeMenuTypeFilter = { menuType: { $nin: ['SMOKE', 'COMBO_PLATTER'] } };

export const isRetiredMenuType = (value) =>
  activeMenuTypeFilter.menuType.$nin.includes(String(value ?? '').trim().toUpperCase());

export const MenuItem = createPostgresModel('MenuItem', {
  collection: 'menu_items',
  refs: {
    category: 'Category'
  },
  defaults: {
    description: '',
    image: '',
    preparationTime: 10,
    isAvailable: true,
    menuType: 'FOOD',
    kitchenSection: 'FOOD',
    preparationStation: 'KITCHEN'
  },
  unique: [['restaurantId', 'name', 'category', 'menuType']]
});
