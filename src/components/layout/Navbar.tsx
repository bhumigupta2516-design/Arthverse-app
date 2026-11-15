import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { formatPhoneForDisplay } from '../../lib/phone';
import { LogoutConfirmModal } from '../auth/LogoutConfirmModal';
import { LogOut, Database, ArrowRight, ShieldCheck } from 'lucide-react';

interface NavbarProps {
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onOpenRunwayDemo?: () => void;
  onOpenSupabaseConfig?: () => void;
  onNavigateLandingSection?: (sectionId: string) => void;
  onRequestSignOut?: () => void;
  currentView?: string;
  onSelectView?: (view: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAuth,
  onOpenSupabaseConfig,
  onNavigateLandingSection,
  onRequestSignOut,
}) => {
  const { user, profile, isConfigured, isSandboxAuth, signOut } = useAuth();
  const [showLocalLogoutModal, setShowLocalLogoutModal] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-white/90 backdrop-blur-md border-b border-gray-200/80 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              if (onNavigateLandingSection) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="flex items-center gap-2.5 group cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-[#164E37] text-white flex items-center justify-center font-bold text-sm shadow-sm group-hover:bg-[#113E2C] transition-colors">
              AV
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-gray-900 group-hover:text-[#164E37] transition-colors">
                ARTHVERSE
              </span>
              <span className="text-[10px] text-gray-500 font-medium tracking-wide -mt-0.5">
                Financial Runway & Intelligence
              </span>
            </div>
          </a>
        </div>

        {/* Zone 2: Clean 4 Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-gray-600">
          <button
            onClick={() => onNavigateLandingSection?.('runway-preview')}
            className="hover:text-gray-900 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Money Runway
          </button>
          <button
            onClick={() => onNavigateLandingSection?.('methodology')}
            className="hover:text-gray-900 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            How It Works
          </button>
          <button
            onClick={() => onNavigateLandingSection?.('features')}
            className="hover:text-gray-900 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Features
          </button>
          <button
            onClick={() => onNavigateLandingSection?.('security')}
            className="hover:text-gray-900 transition-colors whitespace-nowrap shrink-0 py-1"
          >
            Security & Privacy
          </button>
        </nav>

        {/* Zone 3: Primary Action & Database Status */}
        <div className="flex items-center gap-3 shrink-0">
          {onOpenSupabaseConfig && (
            <button
              onClick={onOpenSupabaseConfig}
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 ${
                isConfigured
                  ? 'bg-emerald-50 border-emerald-200 text-[#164E37] hover:bg-emerald-100/60'
                  : 'bg-gray-50 border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
              title={isConfigured ? 'Connected to Supabase PostgreSQL' : 'Click to connect your Supabase database'}
            >
              <Database className="w-3.5 h-3.5 text-[#164E37]" />
              <span>{isConfigured ? 'Supabase Live' : 'Sandbox DB'}</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-3">
              <div className="hidden lg:flex flex-col text-right">
                <span className="text-xs font-semibold text-gray-900">
                  {profile?.display_name ||
                    (user.user_metadata?.full_name as string) ||
                    (user.user_metadata?.name as string) ||
                    user.email?.split('@')[0] ||
                    (user.phone ? formatPhoneForDisplay(user.phone) : 'Arthverse User')}
                </span>
                <span className="text-[10px] text-gray-500 font-mono">
                  {isSandboxAuth ? 'Sandbox Mode' : 'Cloud Synchronized'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onRequestSignOut) {
                    onRequestSignOut();
                  } else {
                    setShowLocalLogoutModal(true);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onOpenAuth('signin')}
                className="px-3.5 py-2 text-xs font-semibold text-gray-700 hover:text-gray-900 hover:bg-gray-50 rounded-lg transition-colors cursor-pointer"
              >
                Sign In
              </button>
              <button
                onClick={() => onOpenAuth('signup')}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#164E37] hover:bg-[#113E2C] rounded-lg shadow-sm transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {!onRequestSignOut && (
        <LogoutConfirmModal
          isOpen={showLocalLogoutModal}
          onCancel={() => setShowLocalLogoutModal(false)}
          onConfirmLogout={signOut}
          onSuccess={() => setShowLocalLogoutModal(false)}
        />
      )}
    </header>
  );
};
