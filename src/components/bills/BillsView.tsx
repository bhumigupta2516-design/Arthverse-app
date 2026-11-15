import React, { useState } from 'react';
import { Bill, Category, RecurrencePattern, BillStatus } from '../../types/database';
import {
  Calendar,
  Plus,
  CheckCircle2,
  Trash2,
  Edit2,
  Repeat,
  Check,
  AlertCircle,
} from 'lucide-react';

interface BillsViewProps {
  bills: Bill[];
  categories: Category[];
  currencySymbol: string;
  onSaveBill: (b: Omit<Bill, 'id' | 'user_id' | 'created_at'>, id?: string) => Promise<boolean>;
  onDeleteBill: (id: string) => Promise<boolean>;
  onMarkPaid: (bill: Bill, recordAsExpense: boolean) => Promise<boolean>;
}

export const BillsView: React.FC<BillsViewProps> = ({
  bills,
  categories,
  currencySymbol,
  onSaveBill,
  onDeleteBill,
  onMarkPaid,
}) => {
  const [tab, setTab] = useState<'upcoming' | 'overdue' | 'paid'>('upcoming');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [category, setCategory] = useState('Rent & Accommodation');
  const [recurrence, setRecurrence] = useState<RecurrencePattern>('monthly');
  const [notes, setNotes] = useState('');

  // Mark Paid Modal
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [recordExpenseOnPay, setRecordExpenseOnPay] = useState(true);
  const [paying, setPaying] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];

  // Classify bills
  const classifiedBills = bills.map((b) => {
    if (b.status === 'paid') return b;
    if (b.due_date < todayStr) {
      return { ...b, status: 'overdue' as BillStatus };
    }
    return b;
  });

  const filteredBills = classifiedBills.filter((b) => {
    if (tab === 'paid') return b.status === 'paid';
    if (tab === 'overdue') return b.status === 'overdue';
    return b.status === 'upcoming';
  });

  const openNewBillModal = () => {
    setEditingBill(null);
    setTitle('');
    setAmount('');
    setDueDate(new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]);
    setCategory('Rent & Accommodation');
    setRecurrence('monthly');
    setNotes('');
    setIsModalOpen(true);
  };

  const openEditBillModal = (b: Bill) => {
    setEditingBill(b);
    setTitle(b.title);
    setAmount(String(b.amount));
    setDueDate(b.due_date);
    setCategory(b.category);
    setRecurrence(b.recurrence);
    setNotes(b.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) return;

    await onSaveBill(
      {
        title: title.trim(),
        amount: parsedAmount,
        due_date: dueDate,
        category,
        recurrence,
        status: editingBill ? editingBill.status : 'upcoming',
        auto_remind: true,
        notes: notes.trim() || null,
      },
      editingBill ? editingBill.id : undefined
    );
    setIsModalOpen(false);
  };

  const handleConfirmPay = async () => {
    if (!payingBill) return;
    setPaying(true);
    await onMarkPaid(payingBill, recordExpenseOnPay);
    setPaying(false);
    setPayingBill(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Bills & Fixed Obligations
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Track rent, tuition, utilities, and recurring subscriptions to protect your cash runway.
          </p>
        </div>

        <button
          onClick={openNewBillModal}
          className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Bill</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex p-1 bg-white border border-gray-200 rounded-lg max-w-sm text-xs font-medium shadow-2xs">
        {(['upcoming', 'overdue', 'paid'] as const).map((t) => {
          const count = classifiedBills.filter((b) => b.status === t).length;
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-1.5 capitalize rounded-md transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === t
                  ? 'bg-[#164E37] text-white font-semibold shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>{t}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  tab === t ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Bills Cards */}
      {filteredBills.length === 0 ? (
        <div className="py-16 bg-white border border-gray-200/90 rounded-xl text-center space-y-2 shadow-xs">
          <CheckCircle2 className="w-8 h-8 text-gray-300 mx-auto" />
          <p className="text-xs text-gray-500">
            No {tab} bills registered in this section.
          </p>
          {tab === 'upcoming' && (
            <button
              onClick={openNewBillModal}
              className="text-xs font-semibold text-[#164E37] hover:underline cursor-pointer"
            >
              + Add an upcoming rent or utility obligation
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBills.map((b) => {
            const isOverdue = b.status === 'overdue';
            const isPaid = b.status === 'paid';

            return (
              <div
                key={b.id}
                className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
                      <span>{b.category}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1 capitalize">
                        <Repeat className="w-3 h-3 text-gray-400" />
                        {b.recurrence}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-gray-900 mt-1">{b.title}</h3>
                    {b.notes && (
                      <p className="text-xs text-gray-500 mt-1 line-clamp-1">{b.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditBillModal(b)}
                      className="p-1 text-gray-400 hover:text-gray-800 rounded transition-colors cursor-pointer"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteBill(b.id)}
                      className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-baseline justify-between pt-2 border-t border-gray-100">
                  <div>
                    <div className="text-[10px] text-gray-400 font-medium uppercase tracking-wide">Amount</div>
                    <div className="text-xl font-mono font-extrabold text-gray-900 tabular-nums">
                      {currencySymbol}{Number(b.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[10px] text-gray-400 font-medium uppercase tracking-wide">Due Date</div>
                    <div
                      className={`text-xs font-mono font-semibold ${
                        isOverdue
                          ? 'text-rose-600'
                          : isPaid
                          ? 'text-emerald-700'
                          : 'text-gray-700'
                      }`}
                    >
                      {b.due_date}
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  {isPaid ? (
                    <div className="text-center text-xs font-medium text-emerald-700 flex items-center justify-center gap-1.5 py-1.5 bg-emerald-50 rounded-lg">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Settled</span>
                    </div>
                  ) : (
                    <button
                      onClick={() => setPayingBill(b)}
                      className="w-full py-2 px-3 bg-gray-50 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 text-gray-700 border border-gray-200 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Paid</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bill Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white border border-gray-200 rounded-2xl p-6 sm:p-7 text-gray-900 shadow-xl">
            <h2 className="text-lg font-bold text-gray-900 mb-4">
              {editingBill ? 'Edit Bill Obligation' : 'Add Bill Obligation'}
            </h2>
            <form onSubmit={handleSaveBill} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Bill Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Hostel Rent, Mobile Recharge, Wifi"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2500"
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                  >
                    <option value="Rent & Accommodation">Rent & Accommodation</option>
                    <option value="Subscriptions">Subscriptions</option>
                    <option value="Education & Books">Education & Books</option>
                    <option value="Health & Fitness">Health & Fitness</option>
                    <option value="Utilities">Utilities</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Recurrence
                  </label>
                  <select
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as RecurrencePattern)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="one-time">One-Time</option>
                    <option value="weekly">Weekly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Due before 5th of every month"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                >
                  Save Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Paid Confirmation Modal */}
      {payingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs">
          <div className="relative w-full max-w-sm bg-white border border-gray-200 rounded-2xl p-6 text-gray-900 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-gray-900">Mark Bill as Paid</h3>
            <p className="text-xs text-gray-500">
              Settle <strong>{payingBill.title}</strong> ({currencySymbol}{Number(payingBill.amount).toLocaleString()})?
            </p>

            <label className="flex items-center gap-2.5 p-3 bg-gray-50 border border-gray-200 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={recordExpenseOnPay}
                onChange={(e) => setRecordExpenseOnPay(e.target.checked)}
                className="w-4 h-4 accent-[#164E37] rounded"
              />
              <span className="text-xs text-gray-800 font-medium">
                Record as an Expense entry in your transaction ledger
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingBill(null)}
                className="px-3.5 py-1.5 text-xs text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={paying}
                onClick={handleConfirmPay}
                className="px-4 py-1.5 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
              >
                {paying ? 'Saving...' : 'Confirm Paid'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
