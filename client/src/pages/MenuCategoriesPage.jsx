import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { categoryService } from '../api/services';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import Panel from '../components/ui/Panel';
import PageHeader from '../components/PageHeader';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';

const categoryTabs = [
  { label: 'Food Categories', value: 'FOOD' },
  { label: 'Drink Categories', value: 'DRINK' },
  { label: 'Smoke Categories', value: 'SMOKE' },
  { label: 'Combo Platter Categories', value: 'COMBO_PLATTER' }
];
const drinkPresetCategories = [
  { name: 'Hot Beverages', description: 'Tea, coffee, hot chocolate and warm drink items' },
  { name: 'Cold Beverages', description: 'Juices, soft drinks, mocktails and chilled drinks' },
  { name: 'Liquors', description: 'Whiskey, vodka, rum, beer and alcoholic drinks' }
];

const schema = z.object({
  name: z.string().min(2, 'Category name is required'),
  description: z.string().optional()
});

const defaults = { name: '', description: '' };

const MenuCategoriesPage = () => {
  const [categories, setCategories] = useState([]);
  const [editingId, setEditingId] = useState('');
  const [activeMenuType, setActiveMenuType] = useState('FOOD');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: zodResolver(schema), defaultValues: defaults });

  const load = async () => {
    const data = await categoryService.list({ menuType: activeMenuType });
    setCategories(data);
  };

  useEffect(() => {
    load();
  }, [activeMenuType]);

  useAutoRefresh(load);

  const onSubmit = async (values) => {
    setError('');
    try {
      if (editingId) {
        await categoryService.update(editingId, { ...values, menuType: activeMenuType });
      } else {
        await categoryService.create({ ...values, menuType: activeMenuType });
      }
      setEditingId('');
      reset(defaults);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save category');
    }
  };

  const createDrinkPresets = async () => {
    setError('');
    try {
      await Promise.all(
        drinkPresetCategories.map((item) =>
          categoryService.create({ ...item, menuType: 'DRINK' }).catch((err) => {
            if (err.response?.data?.message?.toLowerCase().includes('duplicate')) return null;
            throw err;
          })
        )
      );
      setActiveMenuType('DRINK');
      setEditingId('');
      reset(defaults);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to create drink preset categories');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Menu Categories"
        subtitle="Organize categories for food, drinks, smoke, and combo platters."
        right={
          <>
            {activeMenuType === 'DRINK' ? (
              <Button type="button" variant="neutral" onClick={createDrinkPresets}>
                + Drink Presets
              </Button>
            ) : null}
            <Button
              type="button"
              onClick={() => {
                if (showForm && editingId) {
                  setEditingId('');
                  reset(defaults);
                }
                setShowForm((prev) => !prev);
              }}
            >
              {showForm ? 'Close Form' : '+ Add Category'}
            </Button>
          </>
        }
      />

      <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1">
        {categoryTabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setActiveMenuType(tab.value);
              setEditingId('');
              reset(defaults);
            }}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              activeMenuType === tab.value
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {showForm ? (
        <Panel title={editingId ? 'Edit Category' : 'Add Category'}>
          <form
            className="grid gap-3 md:grid-cols-2"
            onSubmit={handleSubmit(async (values) => {
              await onSubmit(values);
              setShowForm(false);
            })}
          >
            <Input label="Name" {...register('name')} error={errors.name?.message} />
            <Input label="Description" {...register('description')} error={errors.description?.message} />
            <div className="flex gap-2 md:col-span-2">
              <Button type="submit" disabled={isSubmitting}>{editingId ? 'Update Category' : 'Save Category'}</Button>
              <Button
                type="button"
                variant="neutral"
                onClick={() => {
                  setEditingId('');
                  reset(defaults);
                  setShowForm(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
          {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
        </Panel>
      ) : null}

      <Panel title="Categories" subtitle={`Showing ${activeMenuType.toLowerCase().replace('_', ' ')} categories`}>
        <div className="overflow-x-auto">
          <table className="table-ui">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Type</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((item) => (
                <tr key={item._id}>
                  <td className="font-medium text-slate-900">{item.name}</td>
                  <td>{item.description || '-'}</td>
                  <td>{item.menuType || 'FOOD'}</td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="neutral"
                        size="sm"
                        onClick={() => {
                          setEditingId(item._id);
                          setShowForm(true);
                          reset({ name: item.name, description: item.description || '' });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="dangerOutline"
                        size="sm"
                        onClick={async () => {
                          if (!window.confirm('Delete this category?')) return;
                          await categoryService.remove(item._id);
                          load();
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!categories.length ? (
            <p className="py-8 text-center text-sm text-slate-400">No categories yet.</p>
          ) : null}
        </div>
      </Panel>
    </div>
  );
};

export default MenuCategoriesPage;
