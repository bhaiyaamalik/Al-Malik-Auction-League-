import { useState } from 'react';
import { X } from 'lucide-react';
import type { SafeUser, UserRole } from '../types';
import { apiRequest, setAuthToken } from '../lib/api';

interface AuthModalProps {
  initialRole?: UserRole;
  developerClaimed: boolean;
  developerEnvConfigured: boolean;
  onClose: () => void;
  onAuthenticated: (user: SafeUser) => void;
}

export function AuthModal({
  initialRole = 'owner',
  developerClaimed,
  developerEnvConfigured,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [mode, setMode] = useState<'login' | 'register'>(
    initialRole === 'developer' ? 'login' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [city, setCity] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needsDevClaim =
    role === 'developer' && !developerClaimed && !developerEnvConfigured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (needsDevClaim) {
        const res = await apiRequest<{ token: string; user: SafeUser }>(
          '/api/auth/claim-developer',
          {
            method: 'POST',
            body: JSON.stringify({
              name: name || 'A. Malik Bagwan',
              email,
              password,
            }),
          }
        );
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
        return;
      }

      if (mode === 'register' && role !== 'developer') {
        const res = await apiRequest<{ token: string; user: SafeUser }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({
              role,
              name,
              email,
              password,
              teamName: role === 'owner' ? teamName : undefined,
              city: role === 'owner' ? city : undefined,
            }),
          }
        );
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
        return;
      }

      const res = await apiRequest<{ token: string; user: SafeUser }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password, role }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-display text-2xl font-bold text-slate-900">
              {needsDevClaim
                ? 'First-Run Developer Setup'
                : mode === 'register'
                ? `Create ${role === 'owner' ? 'Owner' : 'Player'} Account`
                : 'Sign In to Platform'}
            </h3>
            <p className="text-xs text-slate-500">
              Role-verified access for Owners, Players, and the Lead Developer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Role selector tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['owner', 'Owner'],
                ['player', 'Player'],
                ['developer', 'Developer'],
              ] as const
            ).map(([r, label]) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRole(r);
                  setError('');
                  if (r === 'developer') setMode('login');
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  role === r ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {needsDevClaim && (
            <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
              No Developer password has been set yet. Create the Lead Developer credentials now to unlock platform name, logo, live scoreboard, and auction controls. This setup locks automatically once claimed.
            </div>
          )}

          {role === 'developer' && developerEnvConfigured && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              Sign in with the server-configured Developer passcode.
            </div>
          )}

          {error && (
            <div className="text-xs text-red-600 font-medium bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {(needsDevClaim || mode === 'register') && (
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Full Name</span>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={role === 'developer' ? 'A. Malik Bagwan' : 'Your full name'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </label>
            )}

            {mode === 'register' && role === 'owner' && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">Franchise Name</span>
                  <input
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Royal Challengers"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">City</span>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Mumbai"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>
              </div>
            )}

            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Email Address</span>
              <input
                required={!(role === 'developer' && developerEnvConfigured)}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-slate-700">
                {role === 'developer' && developerEnvConfigured ? 'Developer Passcode' : 'Password'}
              </span>
              <input
                required
                type="password"
                minLength={role === 'developer' && developerEnvConfigured ? 1 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : needsDevClaim
                ? 'Claim Developer Account'
                : mode === 'register'
                ? `Register ${role === 'owner' ? '(& Get ₹100 Cr Purse)' : 'as Player'}`
                : `Sign In as ${role.charAt(0).toUpperCase() + role.slice(1)}`}
            </button>
          </form>

          {role !== 'developer' && (
            <div className="text-center text-xs text-slate-500 pt-1">
              {mode === 'login' ? (
                <>
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className="font-semibold text-teal-700 underline cursor-pointer"
                  >
                    Create a {role} account
                  </button>
                </>
              ) : (
                <>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className="font-semibold text-teal-700 underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
