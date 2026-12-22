import { MenuItem, MENU_TYPES, activeMenuTypeFilter, isRetiredMenuType } from './MenuItem.js';
import { Category } from './Category.js';
import { KITCHEN_SECTIONS } from '../../shared/index.js';
import { asyncHandler } from '../../shared/index.js';
import { ApiError } from '../../shared/index.js';
import { buildTenantScopedQuery, withTenantFields } from '../auth/index.js';
import { normalizeStation, stationToKitchenSection } from '../printing/index.js';

const CATEGORY_KEYS = ['category', 'Category', 'CATEGORY'];
const ITEM_KEYS = ['item', 'Item', 'ITEM', 'name', 'Name', 'NAME'];
const PRICE_KEYS = ['price', 'Price', 'PRICE', 'Price (Rs.)', 'Price (Rs)', 'Price Rs', 'Price(Rs.)'];
const DESCRIPTION_KEYS = ['description', 'Description', 'DESCRIPTION'];
const PREPARATION_TIME_KEYS = ['preparationTime', 'Preparation Time', 'Prep Time', 'prepTime'];
const AVAILABILITY_KEYS = ['isAvailable', 'Is Available', 'Available', 'Status'];
const KITCHEN_SECTION_KEYS = ['kitchenSection', 'Kitchen Section', 'Section'];
const PREPARATION_STATION_KEYS = ['preparationStation', 'Preparation Station', 'Station', 'Printer Station'];
const MENU_TYPE_KEYS = ['menuType', 'Menu Type', 'Type', 'type'];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getFirstValue = (row, keys) => {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== null && typeof row[key] !== 'undefined') {
      return row[key];
    }
  }
  return '';
};

const getTrimmedString = (row, keys) => {
  const value = getFirstValue(row, keys);
  return String(value ?? '').trim();
};

const parsePriceValue = (value) => {
  if (typeof value === 'number') return value;
  const cleaned = String(value ?? '').replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
};

const parsePreparationTime = (value) => {
  if (value === '' || value === null || typeof value === 'undefined') return 10;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 10;
  return parsed;
};

const parseAvailability = (value, defaultValue = true) => {
  if (value === '' || value === null || typeof value === 'undefined') return defaultValue;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'available', 'active'].includes(normalized)) return true;
  if (['false', 'no', 'n', '0', 'unavailable', 'inactive'].includes(normalized)) return false;
  return defaultValue;
};

const normalizeKitchenSection = (value) => {
  const normalized = String(value ?? '').trim().toUpperCase();
  if (KITCHEN_SECTIONS.includes(normalized)) return normalized;
  return 'FOOD';
};

const inferKitchenSection = ({ menuType }) => {
  if (menuType === 'DRINK') return 'BAR';


  return 'FOOD';
};

const normalizeMenuType = (value, fallback = 'FOOD') => {
  const normalized = String(value ?? fallback).trim().toUpperCase();
  if (isRetiredMenuType(normalized)) throw new ApiError(400, 'Only food and drink menus are supported');
  if (MENU_TYPES.includes(normalized)) return normalized;
  return fallback;
};

const resolveMenuType = (value, kitchenSection, fallback = 'FOOD') => {
  if (value !== '' && value !== null && typeof value !== 'undefined') {
    return normalizeMenuType(value, fallback);
  }
  if (String(kitchenSection ?? '').trim().toUpperCase() === 'BAR') {
    return 'DRINK';
  }
  return fallback;
};

const resolveKitchenSection = (value, menuType, categoryName = '', itemName = '') => {
  if (value !== '' && value !== null && typeof value !== 'undefined') {
    return normalizeKitchenSection(value);
  }
  return inferKitchenSection({ menuType, categoryName, itemName });
};

const resolvePreparationStation = (value, kitchenSection, menuType) => {
  if (value !== '' && value !== null && typeof value !== 'undefined') {
    return normalizeStation(value);
  }
  if (menuType === 'DRINK') return 'BAR';
  return normalizeStation(kitchenSection, 'KITCHEN');
};

const buildMenuTypeFilter = (menuType) => {
  if (menuType === 'DRINK') {
    return {
      $or: [
        { menuType: 'DRINK' },
        { menuType: { $exists: false }, kitchenSection: 'BAR' },
        { menuType: null, kitchenSection: 'BAR' }
      ]
    };
  }

  return {
    $or: [
      { menuType: 'FOOD' },
      { menuType: { $exists: false }, kitchenSection: { $ne: 'BAR' } },
      { menuType: null, kitchenSection: { $ne: 'BAR' } }
    ]
  };
};

export const getMenuItems = asyncHandler(async (req, res) => {
  const { search = '', category = '', available, menuType = '' } = req.query;

  const andConditions = [activeMenuTypeFilter];
  if (search) {
    andConditions.push({
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ]
    });
  }
  if (category) andConditions.push({ category });
  if (typeof available !== 'undefined') andConditions.push({ isAvailable: available === 'true' });
  if (menuType) andConditions.push(buildMenuTypeFilter(normalizeMenuType(menuType)));

  const query = await buildTenantScopedQuery(req.user, { $and: andConditions }, {
    includeCustomerTenant: true
  });

  const data = await MenuItem.find(query).populate('category').sort({ createdAt: -1 });
  res.json({ data });
});

export const createMenuItem = asyncHandler(async (req, res) => {
  const { name, category, description, price, preparationTime, isAvailable, kitchenSection, menuType, preparationStation } = req.body;

  if (!name || !category || typeof price === 'undefined') {
    throw new ApiError(400, 'Name, category and price are required');
  }

  const categoryExists = await Category.findById(category);
  if (!categoryExists || isRetiredMenuType(categoryExists.menuType)) throw new ApiError(404, 'Category not found');

  const image = req.file ? `/uploads/${req.file.filename}` : '';
  const resolvedMenuType = resolveMenuType(menuType, kitchenSection, 'FOOD');
  const resolvedKitchenSection = resolveKitchenSection(
    kitchenSection,
    resolvedMenuType,
    categoryExists.name,
    name
  );
  const resolvedPreparationStation = resolvePreparationStation(preparationStation, resolvedKitchenSection, resolvedMenuType);

  const data = await MenuItem.create(await withTenantFields(req.user, {
    name,
    category,
    description,
    price,
    preparationTime,
    isAvailable: typeof isAvailable === 'string' ? isAvailable === 'true' : isAvailable,
    menuType: resolvedMenuType,
    kitchenSection: stationToKitchenSection(resolvedPreparationStation) || resolvedKitchenSection,
    preparationStation: resolvedPreparationStation,
    image
  }));

  const populated = await MenuItem.findById(data._id).populate('category');
  res.status(201).json({ data: populated });
});

export const importMenuItems = asyncHandler(async (req, res) => {
  const { rows, upsert = true, replace = false, menuType: requestedMenuTypeRaw } = req.body;

  if (!Array.isArray(rows) || !rows.length) {
    throw new ApiError(400, 'Rows array is required for menu import');
  }

  if (rows.length > 2000) {
    throw new ApiError(400, 'Maximum 2000 rows can be imported at once');
  }

  const shouldReplace = replace === true;
  const requestedMenuType = String(requestedMenuTypeRaw || '').trim().toUpperCase();
  if (isRetiredMenuType(requestedMenuType)) throw new ApiError(400, 'Only food and drink menus are supported');
  if (shouldReplace && !MENU_TYPES.includes(requestedMenuType)) {
    throw new ApiError(400, 'A valid menuType is required when replacing a menu');
  }

  const summary = {
    totalRows: rows.length,
    created: 0,
    updated: 0,
    deleted: 0,
    skipped: 0,
    categoriesCreated: 0,
    replaceApplied: false,
    aborted: false,
    errors: []
  };

  const preparedRows = [];
  const spreadsheetKeys = new Set();

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] || {};
    const rowNumber = Number(row.rowNumber) || index + 2;

    try {
      const categoryName = getTrimmedString(row, CATEGORY_KEYS);
      const itemName = getTrimmedString(row, ITEM_KEYS);
      const priceRaw = getFirstValue(row, PRICE_KEYS);

      const rowIsEmpty = !categoryName && !itemName && String(priceRaw ?? '').trim() === '';
      if (rowIsEmpty) {
        summary.skipped += 1;
        continue;
      }

      if (!categoryName || !itemName) throw new Error('Category and Item are required');

      const price = parsePriceValue(priceRaw);
      if (!Number.isFinite(price) || price < 0) throw new Error('Valid Price is required');

      const rawKitchenSection = getFirstValue(row, KITCHEN_SECTION_KEYS);
      const menuType = shouldReplace
        ? requestedMenuType
        : resolveMenuType(getFirstValue(row, MENU_TYPE_KEYS), rawKitchenSection, 'FOOD');
      const spreadsheetKey = `${menuType}:${categoryName.toLowerCase()}:${itemName.toLowerCase()}`;
      if (spreadsheetKeys.has(spreadsheetKey)) {
        throw new Error('Duplicate Category and Item in spreadsheet');
      }
      spreadsheetKeys.add(spreadsheetKey);

      const kitchenSection = resolveKitchenSection(rawKitchenSection, menuType, categoryName, itemName);
      const preparationStation = resolvePreparationStation(
        getFirstValue(row, PREPARATION_STATION_KEYS),
        kitchenSection,
        menuType
      );

      preparedRows.push({
        rowNumber,
        categoryName,
        itemName,
        price,
        preparationTime: parsePreparationTime(getFirstValue(row, PREPARATION_TIME_KEYS)),
        isAvailable: parseAvailability(getFirstValue(row, AVAILABILITY_KEYS), true),
        menuType,
        kitchenSection,
        preparationStation,
        description: getTrimmedString(row, DESCRIPTION_KEYS)
      });
    } catch (error) {
      if (summary.errors.length < 100) {
        summary.errors.push({ row: rowNumber, message: error?.message || 'Failed to validate row' });
      }
    }
  }

  if (shouldReplace && summary.errors.length) {
    summary.aborted = true;
    res.status(422).json({
      message: 'Menu replacement was not applied. Fix the spreadsheet row errors and try again.',
      data: summary
    });
    return;
  }

  const categoryCache = new Map();
  const importedItemIds = [];

  for (const preparedRow of preparedRows) {
    try {
      const {
        rowNumber,
        categoryName,
        itemName,
        price,
        preparationTime,
        isAvailable,
        menuType,
        kitchenSection,
        preparationStation,
        description
      } = preparedRow;

      const categoryKey = `${menuType}:${categoryName.toLowerCase()}`;
      let categoryDoc = categoryCache.get(categoryKey);

      if (!categoryDoc) {
        categoryDoc = await Category.findOne(
          await buildTenantScopedQuery(req.user, {
            name: new RegExp(`^${escapeRegex(categoryName)}$`, 'i'),
            menuType
          })
        );
        if (!categoryDoc) {
          categoryDoc = await Category.create(await withTenantFields(req.user, { name: categoryName, menuType }));
          summary.categoriesCreated += 1;
        }
        categoryCache.set(categoryKey, categoryDoc);
      }

      const existing = await MenuItem.findOne(
        await buildTenantScopedQuery(req.user, {
          category: categoryDoc._id,
          name: new RegExp(`^${escapeRegex(itemName)}$`, 'i'),
          ...buildMenuTypeFilter(menuType)
        })
      );

      const payload = await withTenantFields(req.user, {
        name: itemName,
        category: categoryDoc._id,
        description,
        price,
        preparationTime,
        isAvailable,
        menuType,
        kitchenSection: stationToKitchenSection(preparationStation) || kitchenSection,
        preparationStation
      });

      if (existing) {
        if (!upsert) {
          summary.skipped += 1;
          continue;
        }
        Object.assign(existing, payload);
        await existing.save();
        importedItemIds.push(existing._id);
        summary.updated += 1;
      } else {
        const created = await MenuItem.create(payload);
        importedItemIds.push(created._id);
        summary.created += 1;
      }
    } catch (error) {
      if (summary.errors.length < 100) {
        summary.errors.push({
          row: preparedRow.rowNumber,
          message: error?.message || 'Failed to import row'
        });
      }
    }
  }

  if (shouldReplace) {
    if (summary.errors.length) {
      summary.aborted = true;
      res.status(422).json({
        message: 'The new rows could not all be saved, so old menu items were not removed.',
        data: summary
      });
      return;
    }

    const staleItemsQuery = await buildTenantScopedQuery(req.user, {
      $and: [
        buildMenuTypeFilter(requestedMenuType),
        { _id: { $nin: importedItemIds } }
      ]
    });
    const deleteResult = await MenuItem.deleteMany(staleItemsQuery);
    summary.deleted = deleteResult.deletedCount;
    summary.replaceApplied = true;
  }

  res.json({ data: summary });
});

export const getMenuItemById = asyncHandler(async (req, res) => {
  const data = await MenuItem.findById(req.params.id).populate('category');
  if (!data || isRetiredMenuType(data.menuType)) throw new ApiError(404, 'Menu item not found');
  res.json({ data });
});

export const updateMenuItem = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  const existingItem = await MenuItem.findById(req.params.id).populate('category');
  if (!existingItem || isRetiredMenuType(existingItem.menuType)) throw new ApiError(404, 'Menu item not found');

  if (typeof payload.isAvailable === 'string') {
    payload.isAvailable = payload.isAvailable === 'true';
  }

  if (req.file) {
    payload.image = `/uploads/${req.file.filename}`;
  }

  const resolvedMenuType = resolveMenuType(payload.menuType, payload.kitchenSection, undefined);
  if (resolvedMenuType) {
    let categoryName = existingItem.category?.name || '';
    if (payload.category) {
      const categoryDoc = await Category.findById(payload.category);
      if (!categoryDoc || isRetiredMenuType(categoryDoc.menuType)) throw new ApiError(404, 'Category not found');
      categoryName = categoryDoc.name;
    }
    const itemName = payload.name || existingItem.name;
    payload.menuType = resolvedMenuType;
    payload.kitchenSection = resolveKitchenSection(
      payload.kitchenSection,
      resolvedMenuType,
      categoryName,
      itemName
    );
  }

  if (typeof payload.preparationStation !== 'undefined' || payload.kitchenSection || payload.menuType) {
    const nextMenuType = payload.menuType || existingItem.menuType || 'FOOD';
    const nextKitchenSection = payload.kitchenSection || existingItem.kitchenSection || 'FOOD';
    const nextStation = resolvePreparationStation(payload.preparationStation, nextKitchenSection, nextMenuType);
    payload.preparationStation = nextStation;
    payload.kitchenSection = stationToKitchenSection(nextStation) || nextKitchenSection;
  }

  const data = await MenuItem.findByIdAndUpdate(req.params.id, payload, {
    new: true,
    runValidators: true
  }).populate('category');

  if (!data) throw new ApiError(404, 'Menu item not found');
  res.json({ data });
});

export const deleteMenuItem = asyncHandler(async (req, res) => {
  const data = await MenuItem.findById(req.params.id);
  if (!data) throw new ApiError(404, 'Menu item not found');

  await data.deleteOne();
  res.json({ message: 'Menu item deleted' });
});
