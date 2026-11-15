import React, { useState, useMemo } from 'react';
import { Transaction, Category } from '../../types/database';
import {
  Search,
  Filter,
  Download,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Trash2,
  Edit2,
  Calendar,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface TransactionListProps {
  transactions: Transaction[];
  categories: Category[];
  currencySymbol: string;
  onAddTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => Promise<boolean>;
}

export const TransactionList: React.FC<TransactionListProps> = ({
  transactions,
  categories,
  currencySymbol,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');
  const [dateRange, setDateRange] = useState<'all' | '7d' | '30d' | 'month'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Filtered & Sorted Transactions
  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((t) => {
        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesTitle = t.title.toLowerCase().includes(q);
          const matchesCategory = t.category.toLowerCase().includes(q);
          const matchesDesc = t.description?.toLowerCase().includes(q);
          const matchesTag = t.tags?.some((tag) => tag.toLowerCase().includes(q));
          if (!matchesTitle && !matchesCategory && !matchesDesc && !matchesTag) {
            return false;
          }
        }

        // Type filter
        if (typeFilter !== 'all' && t.type !== typeFilter) {
          return false;
        }

        // Category filter
        if (categoryFilter !== 'all' && t.category !== categoryFilter) {
          return false;
        }

        // Payment method filter
        if (paymentFilter !== 'all' && t.payment_method !== paymentFilter) {
          return false;
        }

        // Date range filter
        if (dateRange !== 'all') {
          const txDate = new Date(t.date);
          const now = new Date();
          now.setHours(0, 0, 0, 0);

          if (dateRange === '7d') {
            const sevenDaysAgo = new Date(now);
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            if (txDate < sevenDaysAgo) return false;
          } else if (dateRange === '30d') {
            const thirtyDaysAgo = new Date(now);
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            if (txDate < thirtyDaysAgo) return false;
          } else if (dateRange === 'month') {
            const currentMonthStr = now.toISOString().substring(0, 7);
            if (!t.date.startsWith(currentMonthStr)) return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date-desc') {
          return new Date(b.date).getTime() - new Date(a.date).getTime();
        } else if (sortBy === 'date-asc') {
          return new Date(a.date).getTime() - new Date(b.date).getTime();
        } else if (sortBy === 'amount-desc') {
          return Number(b.amount) - Number(a.amount);
        } else if (sortBy === 'amount-asc') {
          return Number(a.amount) - Number(b.amount);
        }
        return 0;
      });
  }, [transactions, searchQuery, typeFilter, categoryFilter, paymentFilter, sortBy, dateRange]);

  // Export CSV Handler
  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) return;

    const headers = ['ID', 'Date', 'Title', 'Type', 'Category', 'Amount', 'Payment Method', 'Description', 'Tags'];
    const rows = filteredTransactions.map((t) => [
      t.id,
      t.date,
      `"${t.title.replace(/"/g, '""')}"`,
      t.type,
      `"${t.category.replace(/"/g, '""')}"`,
      t.amount,
      t.payment_method,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      `"${(t.tags || []).join(';')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `arthverse_ledger_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await onDeleteTransaction(id);
    setDeletingId(null);
    setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Transactions
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Complete record of your income, daily living expenses, and transfers ({transactions.length} entries).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportCsv}
            disabled={filteredTransactions.length === 0}
            className="px-3.5 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            title="Download CSV report"
          >
            <Download className="w-3.5 h-3.5 text-gray-500" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={onAddTransaction}
            className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white border border-gray-200/90 rounded-xl space-y-3 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-5 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, category, notes, or tags..."
              className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#164E37] focus:bg-white transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Type Segmented Filter */}
          <div className="md:col-span-4 flex p-1 bg-gray-100 border border-gray-200 rounded-lg text-xs font-medium">
            {(['all', 'expense', 'income'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`flex-1 py-1 text-xs capitalize transition-all rounded-md cursor-pointer ${
                  typeFilter === t
                    ? 'bg-white text-gray-900 font-bold shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t === 'all' ? 'All Types' : t}
              </button>
            ))}
          </div>

          {/* Date Range Filter */}
          <div className="md:col-span-3">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as any)}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:border-[#164E37]"
            >
              <option value="all">All Dates</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="month">Current Month</option>
            </select>
          </div>
        </div>

        {/* Secondary Category / Payment / Sort Row */}
        <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-2 text-gray-600">
            <Filter className="w-3.5 h-3.5 text-gray-400" />
            <span className="font-medium text-gray-500">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1 bg-gray-50 border border-gray-200 rounded-md text-gray-800 focus:outline-none focus:border-[#164E37]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 text-gray-600">
            <span className="font-medium text-gray-500">Method:</span>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-2.5 py-1 bg-gray-50 border border-gray-200 rounded-md text-gray-800 focus:outline-none focus:border-[#164E37]"
            >
              <option value="all">All Methods</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Debit Card">Debit Card</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="flex items-center gap-2 text-gray-600 ml-auto">
            <SlidersHorizontal className="w-3.5 h-3.5 text-gray-400" />
            <span className="font-medium text-gray-500">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-2.5 py-1 bg-gray-50 border border-gray-200 rounded-md text-gray-800 focus:outline-none focus:border-[#164E37]"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="amount-desc">Highest Amount</option>
              <option value="amount-asc">Lowest Amount</option>
            </select>
          </div>
        </div>
      </div>

      {/* Transaction Table */}
      <div className="bg-white border border-gray-200/90 rounded-xl overflow-hidden shadow-xs">
        {filteredTransactions.length === 0 ? (
          <div className="py-20 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
              <Calendar className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-gray-900">No Transactions Found</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              {transactions.length === 0
                ? 'Your transaction ledger is empty. Add your first expense or income to begin.'
                : 'No transactions match the selected filters.'}
            </p>
            <button
              onClick={onAddTransaction}
              className="px-4 py-2 bg-[#164E37] text-white text-xs font-semibold rounded-lg shadow-xs inline-flex items-center gap-1.5 mt-2 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Transaction</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50/75 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                  <th className="py-3 px-5">Description</th>
                  <th className="py-3 px-5">Category</th>
                  <th className="py-3 px-5">Payment Method</th>
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {filteredTransactions.map((tx) => {
                  const isIncome = tx.type === 'income';
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-gray-50/70 transition-colors group"
                    >
                      {/* Title & Description */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              isIncome
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {isIncome ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 text-gray-600" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900">{tx.title}</div>
                            {tx.description && (
                              <div className="text-[11px] text-gray-500 line-clamp-1">
                                {tx.description}
                              </div>
                            )}
                            {tx.tags && tx.tags.length > 0 && (
                              <div className="flex gap-1 mt-0.5 text-[10px] text-gray-400 font-mono">
                                {tx.tags.map((t) => (
                                  <span key={t}>#{t}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-5 text-gray-700">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-800">
                          {tx.category}
                        </span>
                      </td>

                      {/* Payment Method */}
                      <td className="py-3.5 px-5 text-gray-600 font-mono text-[11px]">
                        {tx.payment_method}
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-5 text-gray-600 font-mono text-[11px]">
                        {tx.date}
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-5 text-right font-mono font-bold text-sm tabular-nums">
                        <span className={isIncome ? 'text-emerald-700' : 'text-gray-900'}>
                          {isIncome ? '+' : '-'}{currencySymbol}
                          {Number(tx.amount).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1 opacity-70 group-hover:opacity-100">
                          {confirmDeleteId === tx.id ? (
                            <>
                              <button
                                onClick={() => handleDelete(tx.id)}
                                disabled={deletingId === tx.id}
                                className="px-2 py-1 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 transition-colors cursor-pointer"
                              >
                                {deletingId === tx.id ? '...' : 'Confirm'}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] font-medium text-gray-600 hover:text-gray-900 rounded hover:bg-gray-100 transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => onEditTransaction(tx)}
                                className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
                                title="Edit"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(tx.id)}
                                disabled={deletingId === tx.id}
                                className="p-1.5 text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
