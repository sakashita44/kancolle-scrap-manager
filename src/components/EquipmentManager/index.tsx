import { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, ChevronDown } from 'lucide-react';
import {
    equipmentFormSchema,
    categoryFormSchema,
    type Category,
    type Equipment,
    type EquipmentFormValues,
    type CategoryFormValues,
} from '../../schema';
import { cn } from '../../utils';
import {
    useStore,
    selectAllCategories,
    selectAllEquipments,
} from '../../store';
import EquipmentForm from './EquipmentForm';
import CategoryForm from './CategoryForm';
import EquipmentList from './EquipmentList';

interface EquipmentManagerProps {
    onDeleteEquipment: (id: string) => void;
    onDeleteCategory: (categoryId: string) => void;
}

function EquipmentAddForm({
    categories,
    equipments,
    onAdd,
}: {
    categories: Category[];
    equipments: Equipment[];
    onAdd: (name: string, categoryId: string) => void;
}) {
    const {
        register,
        handleSubmit,
        watch,
        reset,
        formState: { errors },
    } = useForm<EquipmentFormValues>({
        resolver: zodResolver(equipmentFormSchema),
        mode: 'onChange',
        defaultValues: { name: '', categoryId: categories[0]?.id || '' },
    });

    const watchedName = watch('name') || '';

    const nameDuplicateError = useMemo(() => {
        const trimmed = watchedName.trim();
        if (!trimmed) return null;
        return equipments.some((e) => e.name === trimmed)
            ? '同じ名前の装備が既に存在します'
            : null;
    }, [watchedName, equipments]);

    const isFormValid =
        Object.keys(errors).length === 0 &&
        !nameDuplicateError &&
        watchedName.trim() !== '';

    const onSubmit = (data: EquipmentFormValues) => {
        if (nameDuplicateError) return;
        onAdd(data.name, data.categoryId);
        reset({ name: '', categoryId: data.categoryId });
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <EquipmentForm
                register={register}
                watchedName={watchedName}
                nameError={errors.name?.message || nameDuplicateError}
                categoryError={errors.categoryId?.message}
                categories={categories}
            />
            <button
                type="submit"
                disabled={!isFormValid}
                className={cn(
                    'w-full py-2 rounded-lg font-bold text-sm transition-colors',
                    isFormValid
                        ? 'bg-teal-600 text-white hover:bg-teal-700'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed',
                )}
            >
                リストに追加
            </button>
        </form>
    );
}

function CategoryAddForm({
    categories,
    onAdd,
}: {
    categories: Category[];
    onAdd: (name: string) => void;
}) {
    const {
        register,
        handleSubmit,
        watch,
        reset,
        formState: { errors },
    } = useForm<CategoryFormValues>({
        resolver: zodResolver(categoryFormSchema),
        mode: 'onChange',
        defaultValues: { name: '' },
    });

    const watchedName = watch('name') || '';

    const nameDuplicateError = useMemo(() => {
        const trimmed = watchedName.trim();
        if (!trimmed) return null;
        return categories.some((c) => c.name === trimmed)
            ? '同じ名前のカテゴリが既に存在します'
            : null;
    }, [watchedName, categories]);

    const isFormValid =
        Object.keys(errors).length === 0 &&
        !nameDuplicateError &&
        watchedName.trim() !== '';

    const onSubmit = (data: CategoryFormValues) => {
        if (nameDuplicateError) return;
        onAdd(data.name);
        reset({ name: '' });
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <CategoryForm
                register={register}
                watchedName={watchedName}
                nameError={errors.name?.message || nameDuplicateError}
            />
            <button
                type="submit"
                disabled={!isFormValid}
                className={cn(
                    'w-full py-2 rounded-lg font-bold text-sm transition-colors',
                    isFormValid
                        ? 'bg-teal-600 text-white hover:bg-teal-700'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed',
                )}
            >
                カテゴリを追加
            </button>
        </form>
    );
}

export default function EquipmentManager({
    onDeleteEquipment,
    onDeleteCategory,
}: EquipmentManagerProps) {
    const categories = useStore(selectAllCategories);
    const equipments = useStore(selectAllEquipments);
    const addUserCategory = useStore((s) => s.addUserCategory);
    const addUserEquipment = useStore((s) => s.addUserEquipment);
    const swapUserEquipmentOrder = useStore((s) => s.swapUserEquipmentOrder);
    const swapUserCategoryOrder = useStore((s) => s.swapUserCategoryOrder);

    const [mode, setMode] = useState<'equipment' | 'category'>('equipment');
    const [isAddFormExpanded, setIsAddFormExpanded] = useState(true);

    const isEquipmentMode = mode === 'equipment';

    return (
        <div className="space-y-6">
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <button
                    type="button"
                    onClick={() => setIsAddFormExpanded(!isAddFormExpanded)}
                    className="w-full text-left mb-3 flex items-center justify-between hover:text-blue-600 transition-colors"
                >
                    <h4 className="text-sm font-bold text-slate-700 flex items-center">
                        <Plus className="w-4 h-4 mr-1" /> 新規登録
                    </h4>
                    <ChevronDown
                        className={cn(
                            'w-4 h-4 text-slate-500 transition-transform',
                            !isAddFormExpanded && '-rotate-90',
                        )}
                    />
                </button>
                {isAddFormExpanded && (
                    <div className="space-y-4">
                        <fieldset>
                            <legend className="block text-xs font-medium text-slate-500 mb-2">
                                追加モード
                            </legend>
                            <div className="flex gap-4">
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="radio"
                                        name="mode"
                                        value="equipment"
                                        checked={isEquipmentMode}
                                        onChange={() => setMode('equipment')}
                                        className="mr-2"
                                    />
                                    <span className="text-sm">装備を追加</span>
                                </label>
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="radio"
                                        name="mode"
                                        value="category"
                                        checked={!isEquipmentMode}
                                        onChange={() => setMode('category')}
                                        className="mr-2"
                                    />
                                    <span className="text-sm">
                                        カテゴリを追加
                                    </span>
                                </label>
                            </div>
                        </fieldset>

                        {isEquipmentMode ? (
                            <EquipmentAddForm
                                categories={categories}
                                equipments={equipments}
                                onAdd={addUserEquipment}
                            />
                        ) : (
                            <CategoryAddForm
                                categories={categories}
                                onAdd={addUserCategory}
                            />
                        )}
                    </div>
                )}
            </div>

            <EquipmentList
                equipments={equipments}
                categories={categories}
                isAddFormExpanded={isAddFormExpanded}
                onSwapOrder={swapUserEquipmentOrder}
                onSwapCategoryOrder={swapUserCategoryOrder}
                onDelete={onDeleteEquipment}
                onDeleteCategory={onDeleteCategory}
            />
        </div>
    );
}
