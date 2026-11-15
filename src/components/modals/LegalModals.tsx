import React from 'react';
import { X, ShieldCheck, Lock, FileText } from 'lucide-react';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'privacy' | 'terms';
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, onClose, type }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-2xl max-h-[85vh] bg-white border border-gray-200 rounded-2xl shadow-xl flex flex-col overflow-hidden text-gray-900">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              {type === 'privacy' ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              ) : (
                <FileText className="w-4 h-4 text-[#164E37]" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {type === 'privacy' ? 'ARTHVERSE Privacy Policy & Security' : 'ARTHVERSE Terms of Service'}
              </h2>
              <p className="text-xs text-gray-500">
                {type === 'privacy' ? 'Data sovereignty and encryption principles' : 'Usage guidelines and disclaimers'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs leading-relaxed text-gray-600">
          {type === 'privacy' ? (
            <>
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-start gap-2.5">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <p className="text-xs">
                  <strong>Core Privacy Guarantee:</strong> ARTHVERSE never requests or stores your banking credentials, netbanking passwords, or UPI PINs. Every financial record belongs solely to you and is protected by PostgreSQL Row Level Security (RLS).
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">1. User Ownership of Financial Data</h3>
                <p>
                  All records entered into ARTHVERSE (including incomes, expenses, budgets, savings goals, and runway projections) are strictly associated with your authenticated user ID. No other user or unauthorized third party has read or write access to your financial records.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">2. Information Scope</h3>
                <p>
                  We store only the figures you explicitly enter: category names, transaction descriptions, amounts, dates, payment method tags, and budget targets. We never access your device contacts, SMS, or banking credentials.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">3. AI Insights and Data Hygiene</h3>
                <p>
                  When querying optional AI-powered financial runway forecasts, only anonymized aggregate metrics (such as daily burn velocity and category totals) are evaluated in temporary memory. Your personal identity is never transmitted to external model training sets.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">4. Data Portability & Complete Deletion</h3>
                <p>
                  You retain the right to export all your recorded financial data in standard open formats (CSV and JSON) at any time. Deleting your account irrevocably purges all associated transactions, budgets, goals, and profile information from our database.
                </p>
              </div>
            </>
          ) : (
            <>
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">1. Nature of Service</h3>
                <p>
                  ARTHVERSE provides financial awareness, budgeting management, and Money Runway projection tools designed for college students, young professionals, and irregular income earners.
                </p>
              </div>

              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
                <strong>Disclaimer of Financial Advice:</strong> ARTHVERSE is a planning and analytical tool, not a registered investment advisor, broker-dealer, or chartered banking institution. Runway projections, safe daily spend estimates, and forward-looking charts are estimates based on user-entered historical data. They do not constitute guaranteed financial outcomes.
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">2. User Responsibilities</h3>
                <p>
                  You are responsible for maintaining the confidentiality of your login credentials and ensuring the accuracy of transaction figures you input for forecasting.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">3. Acceptable Use</h3>
                <p>
                  You agree not to attempt unauthorized penetration testing, database manipulation, or circumvention of Row Level Security policies.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-gray-100 bg-gray-50/50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#164E37] hover:bg-[#113E2C] rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};
