import { useState } from 'react';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { IMAGES } from '../data/mockData';
import { BrandLogo } from '../components/BrandLogo';
import { SmartImage } from '../components/SmartImage';
import { loginCustomer, signupCustomer, type EmailNotificationResult } from '../utils/adminApi';
import { isStrictTenDigitPhone, sanitizePhoneInput } from '../utils/phone';
import type { UserAccount } from '../types';

interface AuthPageProps {
  onSuccessAuth: (
    user: UserAccount,
    mode: 'login' | 'signup',
    emailNotification?: EmailNotificationResult
  ) => void;
}

export function AuthPage({ onSuccessAuth }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your full name to create an account.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'signup' && phone.trim() && !isStrictTenDigitPhone(phone)) {
      setError('Phone number must be strictly 10 digits (10 digits only).');
      return;
    }
    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const payload =
        mode === 'signup'
          ? await signupCustomer({
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password: password.trim(),
            })
          : await loginCustomer({
              email: email.trim(),
              password: password.trim(),
            });
      if (!payload.authenticated || !payload.user) {
        setError('Unable to complete authentication.');
        return;
      }
      onSuccessAuth(payload.user, mode, payload.emailNotification);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FAF8F5] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Split: Luxury Event Imagery */}
      <div className="lg:col-span-6 relative min-h-[320px] lg:min-h-full overflow-hidden flex items-end">
        <SmartImage
          src={IMAGES.heroGala}
          alt="Luxury MM EventNest evening gala"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/95 via-[#1E1B4B]/60 to-[#4C1D95]/45" />

        <div className="relative z-10 p-8 sm:p-12 lg:p-16 text-white space-y-5 max-w-xl">
          <BrandLogo variant="light" size="lg" />
          <h1 className="font-serif text-3xl sm:text-4xl font-bold leading-tight">
            Celebrate Every Moment with Effortless Grace
          </h1>
          <p className="text-sm sm:text-base text-white/80 leading-relaxed">
            Access your wedding proposals, curated travel itineraries, and instant QR concert passes
            from a single luxury client lounge.
          </p>
          <p className="text-xs text-[#F5B841] font-medium pt-2">
            Personal event reservations, curated travel itineraries &amp; instant digital QR passes
          </p>
        </div>
      </div>

      {/* Right Split: Auth Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-3xl p-7 sm:p-9 luxury-shadow border border-[#1E1B4B]/8 space-y-6">
          {/* Mode Switcher */}
          <div
            className="grid grid-cols-2 p-1 rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                mode === 'login' ? 'bg-[#1E1B4B] text-[#F5B841]' : 'text-[#64748B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                mode === 'signup' ? 'bg-[#1E1B4B] text-[#F5B841]' : 'text-[#64748B]'
              }`}
            >
              Create Account
            </button>
          </div>

          <div>
            <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
              {mode === 'login' ? 'Welcome Back' : 'Join MM EventNest'}
            </h2>
            <p className="text-sm text-[#64748B] mt-1">
              {mode === 'login'
                ? 'Sign in to view your reservations and concert passes.'
                : 'Create your guest profile for instant booking & ticketing.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    placeholder="Meera Sundaram"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-phone" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                    Phone Number (10 digits)
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                placeholder="meera@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
              />
            </div>

            <div>
              <label htmlFor="auth-pass" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-pass"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#1E1B4B]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-[#DC2626] bg-[#DC2626]/8 px-3 py-2 rounded-xl">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full btn-gold py-3.5 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In to EventNest'
                : 'Create My Account'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
