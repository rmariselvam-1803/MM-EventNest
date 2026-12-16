import React, { useState } from 'react';
import { Lock, Mail, Phone, Sparkles, User, X } from 'lucide-react';
import { loginCustomer, signupCustomer, type EmailNotificationResult } from '../utils/adminApi';
import { isStrictTenDigitPhone, sanitizePhoneInput } from '../utils/phone';
import type { UserAccount } from '../types';

interface CustomerAuthModalProps {
  isOpen: boolean;
  contextLabel?: string;
  initialMode?: 'login' | 'signup';
  onClose: () => void;
  onAuthenticated: (
    user: UserAccount,
    emailNotification?: EmailNotificationResult
  ) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  contextLabel,
  initialMode = 'signup',
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'signup' && phone.trim() && !isStrictTenDigitPhone(phone)) {
      setError('Phone number must be strictly 10 digits (10 digits only).');
      return;
    }
    setSubmitting(true);
    try {
      const payload =
        mode === 'signup'
          ? await signupCustomer({ name: name.trim(), email: email.trim(), phone: phone.trim(), password })
          : await loginCustomer({ email: email.trim(), password });

      if (!payload.authenticated || !payload.user) {
        setError('Unable to complete authentication.');
        return;
      }
      onAuthenticated(payload.user, payload.emailNotification);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B4B]/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl border border-[#EDE9FE] overflow-hidden">
        <div className="bg-gradient-to-r from-[#1E1B4B] via-[#311B73] to-[#4C1D95] px-6 py-5 text-white flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#F5B841]">
              <Sparkles className="w-3.5 h-3.5" /> EventNest Account
            </span>
            <h2 className="text-xl font-bold mt-1">
              {mode === 'signup' ? 'Create Account to Continue' : 'Sign In to Continue'}
            </h2>
            {contextLabel && (
              <p className="text-xs text-white/80 mt-1">
                {contextLabel} — your selection is safely preserved.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            aria-label="Close authentication modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 gap-1.5 bg-[#FAF8F5] p-1 rounded-xl border border-[#EDE9FE] mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                mode === 'signup' ? 'bg-[#1E1B4B] text-white shadow' : 'text-[#6B6682] hover:text-[#1E1B4B]'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                mode === 'login' ? 'bg-[#1E1B4B] text-white shadow' : 'text-[#6B6682] hover:text-[#1E1B4B]'
              }`}
            >
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6B6682] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya Krishnan"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE9FE] bg-[#FAF8F5] text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B6682] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE9FE] bg-[#FAF8F5] text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
                />
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  Phone Number (10 digits)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#6B6682] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    placeholder="9876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE9FE] bg-[#FAF8F5] text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B6682] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#EDE9FE] bg-[#FAF8F5] text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#1E1B4B] text-white text-sm font-semibold shadow-lg shadow-purple-900/20 hover:opacity-95 disabled:opacity-60 transition-all"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'signup'
                ? 'Create Account & Continue'
                : 'Sign In & Continue'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
