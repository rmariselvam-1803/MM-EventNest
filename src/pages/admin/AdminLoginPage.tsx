import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';

interface AdminLoginPageProps {
  onLoginSuccess: (username: string) => Promise<void> | void;
  onSubmitCredentials: (username: string, password: string) => Promise<{ username?: string }>;
  onBackToSite: () => void;
  initialError?: string;
}

export function AdminLoginPage({
  onLoginSuccess,
  onSubmitCredentials,
  onBackToSite,
  initialError = '',
}: AdminLoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(initialError);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError('Please enter both your admin username and password.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const result = await onSubmitCredentials(trimmedUsername, password);
      setPassword('');
      await onLoginSuccess(result.username || trimmedUsername);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Invalid username or password.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-center items-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md space-y-6">
        <div className="bg-white rounded-3xl overflow-hidden luxury-shadow border border-[#1E1B4B]/10">
          {/* Executive Header */}
          <div className="hero-gradient px-7 py-8 text-white space-y-4">
            <div className="flex items-center justify-between gap-3">
              <BrandLogo variant="light" size="md" />
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#F5B841]/40 text-[#F5B841] text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Protected
              </span>
            </div>
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white">
                Admin Login
              </h1>
              <p className="text-xs sm:text-sm text-white/80 mt-1.5 leading-relaxed">
                Authorized personnel only. Sign in to access the MM EventNest management console.
              </p>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} noValidate className="p-7 sm:p-8 space-y-5">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
              >
                Username
              </label>
              <input
                id="admin-username"
                name="username"
                type="text"
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter admin username"
                disabled={isSubmitting}
                className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] bg-white focus:outline-none focus:ring-2 focus:ring-[#4C1D95] disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  disabled={isSubmitting}
                  className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] bg-white focus:outline-none focus:ring-2 focus:ring-[#4C1D95] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#1E1B4B]"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="text-xs sm:text-sm text-[#DC2626] bg-[#DC2626]/8 border border-[#DC2626]/20 px-4 py-3 rounded-xl font-medium"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full btn-gold py-3.5 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-70"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              {isSubmitting ? 'Verifying Credentials…' : 'Login'}
            </button>
          </form>
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#64748B] hover:text-[#1E1B4B] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Return to Public Website
          </button>
        </div>
      </div>
    </div>
  );
}
