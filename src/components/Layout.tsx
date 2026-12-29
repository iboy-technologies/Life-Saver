import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  Calculator,
  HeartPulse,
  Home,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { NotificationBell } from './NotificationBell';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const dashboardPath = profile ? `/${profile.role}` : '/auth';

  const navItems = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/team-partners', label: 'Team', icon: Users },
    ...(user && profile
      ? [
          {
            to: dashboardPath,
            label:
              profile.role === 'hospital'
                ? 'Hospital'
                : profile.role === 'admin'
                  ? 'Admin'
                  : profile.role === 'donor'
                    ? 'Donor'
                    : 'Patient',
            icon:
              profile.role === 'hospital'
                ? Building2
                : profile.role === 'admin'
                  ? ShieldCheck
                  : profile.role === 'donor'
                    ? UserCheck
                    : Activity,
          },
          { to: '/facilitations', label: 'Facilitations', icon: Calculator },
        ]
      : [{ to: '/auth', label: 'Sign In', icon: UserCheck }]),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 pb-20 md:pb-0">
      {!isSupabaseConfigured && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 text-center">
          Supabase is not configured yet. Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
          <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to <code className="font-mono">.env</code> to
          enable live auth and database persistence.
        </div>
      )}

      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 text-brand-700 font-bold text-lg group">
            <span className="relative p-2 rounded-xl bg-brand-50 text-brand-700 transition-transform duration-200 group-hover:scale-105">
              <HeartPulse className="w-5 h-5" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 animate-ping opacity-75" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500" />
            </span>
            <span>Life-Saver</span>
          </Link>

          <div className="flex items-center gap-2">
            <nav className="hidden md:flex items-center gap-2">
              {navItems.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <NotificationBell />

            {user && (
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs md:text-sm font-medium text-slate-600 hover:bg-slate-100"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">{children}</main>

      {/* Mobile bottom navigation bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex justify-around items-center h-16 px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium ${
                active ? 'text-brand-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
