import React, { useState, useEffect } from 'react';
import { Transaction, Category, PaymentMethod, TransactionType } from '../../types/database';
import { X, Calendar, Plus, Check } from 'lucide-react';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'user_id' | 'created_at'>, id?: string) => Promise<boolean>;
  categories: Category[];
  onCreateCategory: (cat: Omit<Category, 'id' | 'user_id' | 'created_at'>) => Promise<Category | null>;
  initialTransaction?: Transaction | null;
  currencySymbol: string;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  onSave,
  categories,
  onCreateCategory,
  initialTransaction,
  currencySymbol,
}) => {
  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [description, setDescription] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [creatingCat, setCreatingCat] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isAddingNewCat, setIsAddingNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const resolveCategorySelection = (
    txType: TransactionType,
    preferredId?: string | null,
    preferredName?: string | null
  ) => {
    const typeCategories = categories.filter((c) => c.type === txType);

    if (preferredId) {
      const byId = typeCategories.find((c) => c.id === preferredId);
      if (byId) {
        return { id: byId.id, name: byId.name };
      }
    }

    if (preferredName && preferredName.trim()) {
      const normalized = preferredName.trim().toLowerCase();
      const byName = typeCategories.find((c) => c.name.trim().toLowerCase() === normalized);
      if (byName) {
        return { id: byName.id, name: byName.name };
      }
      // Preserve legacy transaction's existing category text even when unlinked (category_id = null)
      return { id: '', name: preferredName.trim() };
    }

    const fallback = typeCategories[0];
    return fallback ? { id: fallback.id, name: fallback.name } : { id: '', name: '' };
  };

  // Initialize form state only when the modal opens or target transaction changes
  useEffect(() => {
    if (!isOpen) return;

    if (initialTransaction) {
      setType(initialTransaction.type);
      setTitle(initialTransaction.title);
      setAmount(String(initialTransaction.amount));
      const resolved = resolveCategorySelection(
        initialTransaction.type,
        initialTransaction.category_id,
        initialTransaction.category
      );
      setCategoryId(resolved.id);
      setCategory(resolved.name);
      setDate(initialTransaction.date);
      setPaymentMethod(initialTransaction.payment_method);
      setDescription(initialTransaction.description || '');
      setTags(initialTransaction.tags || []);
    } else {
      setType('expense');
      setTitle('');
      setAmount('');
      const resolved = resolveCategorySelection('expense');
      setCategoryId(resolved.id);
      setCategory(resolved.name);
      setDate(new Date().toISOString().split('T')[0]);
      setPaymentMethod('UPI');
      setDescription('');
      setTags([]);
    }
    setErrorMsg(null);
    setIsAddingNewCat(false);
    setNewCatName('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTransaction, isOpen]);

  // If categories arrive or update while modal is open, fill missing categoryId without resetting user inputs
  useEffect(() => {
    if (!isOpen || categoryId) return;
    const typeCategories = categories.filter((c) => c.type === type);
    if (typeCategories.length === 0) return;

    if (category.trim()) {
      const normalized = category.trim().toLowerCase();
      const matched = typeCategories.find((c) => c.name.trim().toLowerCase() === normalized);
      if (matched) {
        setCategoryId(matched.id);
        setCategory(matched.name);
      }
    } else if (!initialTransaction) {
      setCategoryId(typeCategories[0].id);
      setCategory(typeCategories[0].name);
    }
  }, [categories, isOpen, type, categoryId, category, initialTransaction]);

  if (!isOpen) return null;

  const filteredCategories = categories.filter((c) => c.type === type);
  const selectedCategory = filteredCategories.find((c) => c.id === categoryId) || null;

  const handleTypeSwitch = (nextType: TransactionType) => {
    if (nextType === type) return;
    setType(nextType);
    if (initialTransaction && initialTransaction.type === nextType) {
      const resolved = resolveCategorySelection(
        nextType,
        initialTransaction.category_id,
        initialTransaction.category
      );
      setCategoryId(resolved.id);
      setCategory(resolved.name);
    } else {
      const resolved = resolveCategorySelection(nextType);
      setCategoryId(resolved.id);
      setCategory(resolved.name);
    }
  };

  const handleAddTag = () => {
    if (!tagInput.trim()) return;
    const cleanTag = tagInput.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (cleanTag && !tags.includes(cleanTag)) {
      setTags([...tags, cleanTag]);
    }
    setTagInput('');
  };

  const handleRemoveTag = (tToRemove: string) => {
    setTags(tags.filter((t) => t !== tToRemove));
  };

  const handleCreateNewCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed || creatingCat) return;

    setErrorMsg(null);
    const existing = filteredCategories.find(
      (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      setCategoryId(existing.id);
      setCategory(existing.name);
      setIsAddingNewCat(false);
      setNewCatName('');
      return;
    }

    setCreatingCat(true);
    try {
      const created = await onCreateCategory({
        name: trimmed,
        type,
        color: type === 'expense' ? '#DC2626' : '#16A34A',
        icon: 'Tag',
        is_default: false,
      });
      if (created) {
        setCategoryId(created.id);
        setCategory(created.name);
        setIsAddingNewCat(false);
        setNewCatName('');
      } else {
        setErrorMsg('Failed to create category. Please try again.');
      }
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please specify a positive monetary amount.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Transaction description is required.');
      return;
    }

    const resolvedName = selectedCategory ? selectedCategory.name : category.trim();
    const resolvedId = selectedCategory ? selectedCategory.id : null;

    if (!resolvedName) {
      setErrorMsg('Category is required.');
      return;
    }

    setSaving(true);
    const success = await onSave(
      {
        title: title.trim(),
        amount: parsedAmount,
        type,
        category: resolvedName,
        category_id: resolvedId,
        date,
        payment_method: paymentMethod,
        description: description.trim() || null,
        tags,
      },
      initialTransaction ? initialTransaction.id : undefined
    );

    setSaving(false);
    if (success) {
      onClose();
    } else {
      setErrorMsg('Failed to save transaction to database.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg bg-white border border-gray-200 rounded-2xl shadow-xl p-6 sm:p-7 text-gray-900 max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <div className="mb-5">
          <h2 className="text-lg font-bold text-gray-900">
            {initialTransaction ? 'Edit Transaction' : 'Add Transaction'}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Record an expense or income to keep your Money Runway accurate.
          </p>
        </div>

        {/* Type Segmented Control */}
        <div className="flex p-1 mb-5 bg-gray-100 border border-gray-200 rounded-lg text-xs font-medium">
          <button
            type="button"
            onClick={() => handleTypeSwitch('expense')}
            className={`flex-1 py-1.5 font-semibold rounded-md transition-all cursor-pointer ${
              type === 'expense'
                ? 'bg-white text-gray-900 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Expense (Outflow)
          </button>
          <button
            type="button"
            onClick={() => handleTypeSwitch('income')}
            className={`flex-1 py-1.5 font-semibold rounded-md transition-all cursor-pointer ${
              type === 'income'
                ? 'bg-white text-[#164E37] font-bold shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Income (Inflow)
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount and Title */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Amount ({currencySymbol})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-gray-400">
                  {currencySymbol}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
                />
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Description / Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Metro recharge, Canteen lunch, Freelance"
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:ring-1 focus:ring-[#164E37]"
              />
            </div>
          </div>

          {/* Category & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-gray-700">Category</label>
                <button
                  type="button"
                  onClick={() => setIsAddingNewCat(!isAddingNewCat)}
                  className="text-[11px] text-[#164E37] hover:underline flex items-center gap-0.5 cursor-pointer font-medium"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isAddingNewCat ? 'Select' : 'New'}</span>
                </button>
              </div>

              {isAddingNewCat ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category name"
                    className="flex-1 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateNewCategory}
                    disabled={creatingCat || !newCatName.trim()}
                    className="px-3 py-1.5 bg-[#164E37] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {creatingCat ? '...' : 'Add'}
                  </button>
                </div>
              ) : (
                <select
                  value={categoryId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    if (!nextId) {
                      setCategoryId('');
                      if (initialTransaction && initialTransaction.type === type) {
                        setCategory(initialTransaction.category);
                      }
                      return;
                    }
                    const chosen = filteredCategories.find((c) => c.id === nextId);
                    if (chosen) {
                      setCategoryId(chosen.id);
                      setCategory(chosen.name);
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                >
                  {!selectedCategory && category.trim() && (
                    <option value="">{category.trim()}</option>
                  )}
                  {filteredCategories.length === 0 && !category.trim() && (
                    <option value="" disabled>
                      No {type} categories available
                    </option>
                  )}
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
              >
                <option value="UPI">UPI (GPay, PhonePe, Paytm)</option>
                <option value="Cash">Cash in Hand</option>
                <option value="Debit Card">Debit Card</option>
                <option value="Credit Card">Credit Card</option>
                <option value="Bank Transfer">Bank Transfer / NetBanking</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          {/* Date */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Date</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Shared with roommates, project reimbursement"
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37]"
            />
          </div>

          {/* Tags */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Tags (Optional)
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Type tag and press Add"
                className="flex-1 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-medium rounded-lg border border-gray-200 transition-colors cursor-pointer"
              >
                Add
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-[11px] font-mono"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(t)}
                      className="text-gray-400 hover:text-gray-700 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-gray-600 hover:text-gray-900 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white font-semibold text-xs rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : initialTransaction ? 'Update' : 'Save Transaction'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
