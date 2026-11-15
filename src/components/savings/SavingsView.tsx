import React, { useState } from 'react';
import { SavingsGoal, EmergencyFund } from '../../types/database';
import { ShieldCheck, Plus, Check, Edit2, Trash2, Calendar, Target, PlusCircle, PiggyBank } from 'lucide-react';

interface SavingsViewProps {
  goals: SavingsGoal[];
  emergencyFund: EmergencyFund | null;
  currencySymbol: string;
  onSaveGoal: (g: Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>, id?: string) => Promise<boolean>;
  onDeleteGoal: (id: string) => Promise<boolean>;
  onContributeGoal: (id: string, addition: number) => Promise<boolean>;
  onUpdateEmergencyFund: (target: number, current: number, months: number) => Promise<boolean>;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  goals,
  emergencyFund,
  currencySymbol,
  onSaveGoal,
  onDeleteGoal,
  onContributeGoal,
  onUpdateEmergencyFund,
}) => {
  // Goal Modal state
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTargetAmount, setGoalTargetAmount] = useState('');
  const [goalCurrentAmount, setGoalCurrentAmount] = useState('0');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalCategory, setGoalCategory] = useState('General');
  const [goalNotes, setGoalNotes] = useState('');

  // Emergency Fund Edit State
  const [isEditingEmergency, setIsEditingEmergency] = useState(false);
  const [emergencyTarget, setEmergencyTarget] = useState(String(emergencyFund?.target_amount || '25000'));
  const [emergencyCurrent, setEmergencyCurrent] = useState(String(emergencyFund?.current_amount || '10000'));
  const [emergencyMonths, setEmergencyMonths] = useState(String(emergencyFund?.months_coverage || '3'));

  // Quick Deposit modal state
  const [contributeGoalId, setContributeGoalId] = useState<string | null>(null);
  const [contributeAmount, setContributeAmount] = useState('');

  const openNewGoalModal = () => {
    setEditingGoal(null);
    setGoalTitle('');
    setGoalTargetAmount('');
    setGoalCurrentAmount('0');
    setGoalTargetDate(new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0]);
    setGoalCategory('General');
    setGoalNotes('');
    setIsGoalModalOpen(true);
  };

  const openEditGoalModal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setGoalTitle(g.title);
    setGoalTargetAmount(String(g.target_amount));
    setGoalCurrentAmount(String(g.current_amount));
    setGoalTargetDate(g.target_date || '');
    setGoalCategory(g.category || 'General');
    setGoalNotes(g.notes || '');
    setIsGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = parseFloat(goalTargetAmount);
    const currentNum = parseFloat(goalCurrentAmount) || 0;
    if (isNaN(targetNum) || targetNum <= 0) return;

    await onSaveGoal(
      {
        title: goalTitle.trim(),
        target_amount: targetNum,
        current_amount: currentNum,
        target_date: goalTargetDate || null,
        category: goalCategory,
        notes: goalNotes.trim() || null,
      },
      editingGoal ? editingGoal.id : undefined
    );
    setIsGoalModalOpen(false);
  };

  const handleSaveEmergencyFund = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(emergencyTarget) || 0;
    const current = parseFloat(emergencyCurrent) || 0;
    const months = parseFloat(emergencyMonths) || 3;
    await onUpdateEmergencyFund(target, current, months);
    setIsEditingEmergency(false);
  };

  const handleDoContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeGoalId) return;
    const amt = parseFloat(contributeAmount);
    if (isNaN(amt) || amt <= 0) return;
    await onContributeGoal(contributeGoalId, amt);
    setContributeGoalId(null);
    setContributeAmount('');
  };

  // Emergency progress
  const emTarget = emergencyFund?.target_amount || 25000;
  const emCurrent = emergencyFund?.current_amount || 0;
  const emPct = Math.min(100, Math.round((emCurrent / emTarget) * 100));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Savings & Emergency Reserves
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Build liquid buffers and save toward campus needs, tech gear, or personal milestones.
          </p>
        </div>

        <button
          onClick={openNewGoalModal}
          className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Savings Goal</span>
        </button>
      </div>

      {/* Emergency Fund Hero Card */}
      <div className="p-6 bg-white border border-gray-200/90 rounded-xl shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-100 pb-4 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Emergency Living Buffer
              </h2>
              <p className="text-xs text-gray-500">
                Targeting {emergencyFund?.months_coverage || 3} months of essential living expenses shielded from daily spending.
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsEditingEmergency(!isEditingEmergency)}
            className="px-3 py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5 text-gray-400" />
            <span>{isEditingEmergency ? 'Cancel' : 'Edit Buffer'}</span>
          </button>
        </div>

        {isEditingEmergency ? (
          <form onSubmit={handleSaveEmergencyFund} className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Target Buffer ({currencySymbol})
              </label>
              <input
                type="number"
                value={emergencyTarget}
                onChange={(e) => setEmergencyTarget(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Currently Saved ({currencySymbol})
              </label>
              <input
                type="number"
                value={emergencyCurrent}
                onChange={(e) => setEmergencyCurrent(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Coverage Target (Months)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={emergencyMonths}
                  onChange={(e) => setEmergencyMonths(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between text-xs">
              <div>
                <span className="text-gray-500">Saved Balance: </span>
                <span className="text-xl font-bold font-mono text-gray-900 tabular-nums">
                  {currencySymbol}{emCurrent.toLocaleString()}
                </span>
                <span className="text-gray-400 font-mono"> / {currencySymbol}{emTarget.toLocaleString()}</span>
              </div>
              <div className="font-semibold text-emerald-700">
                {emPct}% Funded ({currencySymbol}{(emTarget - emCurrent).toLocaleString()} to target)
              </div>
            </div>

            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${emPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Goal Cards Grid */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-gray-900">Savings Goals</h2>

        {goals.length === 0 ? (
          <div className="py-14 bg-white border border-gray-200/90 rounded-xl text-center space-y-2 shadow-xs">
            <PiggyBank className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="text-xs text-gray-500">No active savings goals yet.</p>
            <button
              onClick={openNewGoalModal}
              className="text-xs font-semibold text-[#164E37] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Goal (e.g. Laptop, Trip, Semester Fees)</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {goals.map((g) => {
              const target = Number(g.target_amount);
              const current = Number(g.current_amount);
              const pct = Math.min(100, Math.round((current / target) * 100));
              const remaining = target - current;

              return (
                <div
                  key={g.id}
                  className="p-5 bg-white border border-gray-200/90 rounded-xl shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400">
                        {g.category || 'Savings Goal'}
                      </span>
                      <h3 className="text-base font-bold text-gray-900 mt-0.5">{g.title}</h3>
                      {g.notes && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{g.notes}</p>}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditGoalModal(g)}
                        className="p-1 text-gray-400 hover:text-gray-800 rounded transition-colors cursor-pointer"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteGoal(g.id)}
                        className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between text-xs font-mono">
                      <span className="font-bold text-gray-900">
                        {currencySymbol}{current.toLocaleString()}
                      </span>
                      <span className="text-gray-400">/ {currencySymbol}{target.toLocaleString()}</span>
                    </div>

                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#164E37] rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-gray-500 font-medium">
                      <span>{pct}% Achieved</span>
                      <span>{currencySymbol}{remaining.toLocaleString()} left</span>
                    </div>
                  </div>

                  {g.target_date && (
                    <div className="flex items-center gap-1.5 text-[11px] text-gray-400 font-mono">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      <span>Target: {g.target_date}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-gray-100">
                    <button
                      onClick={() => {
                        setContributeGoalId(g.id);
                        setContributeAmount('');
                      }}
                      className="w-full py-1.5 px-3 bg-gray-50 hover:bg-gray-100 text-gray-800 text-xs font-medium rounded-lg border border-gray-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-[#164E37]" />
                      <span>Deposit Money</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Goal Add/Edit Modal */}
      {isGoalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs">
          <div className="relative w-full max-w-md bg-white border border-gray-200 rounded-2xl p-6 sm:p-7 text-gray-900 shadow-xl">
            <h2 className="text-lg font-bold text-gray-900 mb-4">
              {editingGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}
            </h2>
            <form onSubmit={handleSaveGoal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Goal Title
                </label>
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="e.g. New Laptop, Goa Trip, Exam Certification"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Target Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    required
                    min="100"
                    value={goalTargetAmount}
                    onChange={(e) => setGoalTargetAmount(e.target.value)}
                    placeholder="25000"
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Current Saved ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={goalCurrentAmount}
                    onChange={(e) => setGoalCurrentAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Target Date
                </label>
                <input
                  type="date"
                  value={goalTargetDate}
                  onChange={(e) => setGoalTargetDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={goalNotes}
                  onChange={(e) => setGoalNotes(e.target.value)}
                  placeholder="e.g. Save ₹1,000 every time freelance invoice is paid"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:border-[#164E37]"
                />
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                >
                  Save Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Contribution Modal */}
      {contributeGoalId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs">
          <div className="relative w-full max-w-sm bg-white border border-gray-200 rounded-2xl p-6 text-gray-900 shadow-xl">
            <h3 className="text-base font-bold text-gray-900 mb-1">Deposit toward Goal</h3>
            <p className="text-xs text-gray-500 mb-4">
              Enter the amount set aside towards this milestone.
            </p>
            <form onSubmit={handleDoContribute} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Deposit Amount ({currencySymbol})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="10"
                  value={contributeAmount}
                  onChange={(e) => setContributeAmount(e.target.value)}
                  placeholder="1000"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-mono font-bold text-gray-900 focus:outline-none focus:border-[#164E37]"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setContributeGoalId(null)}
                  className="px-3 py-1.5 text-xs text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#164E37] hover:bg-[#113E2C] text-white text-xs font-semibold rounded-lg shadow-xs cursor-pointer"
                >
                  Deposit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
