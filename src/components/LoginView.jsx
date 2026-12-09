'use client';

import { useState } from 'react';

export default function LoginView({ onSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('hanshen@digistock.com');
  const [password, setPassword] = useState('admin123');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    if (nextMode === 'register') {
      setFullName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
    } else {
      setEmail('hanshen@digistock.com');
      setPassword('admin123');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { full_name: fullName, email, password, confirm_password: confirmPassword }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(
          json.error ||
            (mode === 'register'
              ? 'Registrasi gagal. Periksa data Anda.'
              : 'Login gagal. Periksa email dan password.')
        );
        return;
      }
      onSuccess(json.data.user);
    } catch {
      setError('Gagal menghubungi server autentikasi.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F4F6]">
      {/* Top Utility Bar */}
      <div className="bg-[#262626] text-gray-300 text-xs px-6 py-2.5 flex items-center justify-between border-b border-black">
        <span>DigiStock Operations / Autentikasi</span>
        <span className="font-medium text-gray-200">
          Role: Admin Operasional &amp; Inventaris
        </span>
      </div>

      {/* Main Header */}
      <header className="bg-white border-b border-gray-300 px-6 py-3 flex items-center justify-between">
        <div className="font-digi-heading text-2xl font-extrabold tracking-tight text-black">
          DigiStock
        </div>
        <span className="text-xs text-gray-600 font-medium">
          Internal Operations &amp; Inventory Control
        </span>
      </header>

      {/* Centered Auth Card */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-gray-700 rounded-xl shadow-sm p-8">
          <div className="flex flex-col items-center mb-6">
            <div className="bg-[#76B947] text-black font-digi-heading text-2xl font-extrabold px-7 py-2 rounded-2xl shadow-xs mb-4">
              DigiStock
            </div>
            <h1 className="font-digi-heading text-2xl font-bold text-gray-900">
              {mode === 'register' ? 'Register Akun Admin' : 'Login'}
            </h1>
            <p className="text-sm font-semibold text-gray-600 mt-1 text-center">
              Admin Operasional &amp; Inventaris
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  className="block text-sm font-semibold text-gray-800 mb-1.5"
                  htmlFor="reg-fullname"
                >
                  Nama Lengkap
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full px-3.5 py-2.5 border border-gray-400 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#76B947] focus:border-[#76B947]"
                />
              </div>
            )}

            <div>
              <label
                className="block text-sm font-semibold text-gray-800 mb-1.5"
                htmlFor="auth-email"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@digistock.com"
                className="w-full px-3.5 py-2.5 border border-gray-400 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#76B947] focus:border-[#76B947]"
              />
            </div>

            <div>
              <label
                className="block text-sm font-semibold text-gray-800 mb-1.5"
                htmlFor="auth-password"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full px-3.5 py-2.5 border border-gray-400 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#76B947] focus:border-[#76B947]"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label
                  className="block text-sm font-semibold text-gray-800 mb-1.5"
                  htmlFor="reg-confirm-password"
                >
                  Konfirmasi Password
                </label>
                <input
                  id="reg-confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password"
                  className="w-full px-3.5 py-2.5 border border-gray-400 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#76B947] focus:border-[#76B947]"
                />
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-[#D9534F] text-[#b52b27] text-xs font-medium px-3 py-2 rounded-md">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-digi-primary py-2.5 px-4 rounded-md text-sm cursor-pointer"
            >
              {loading
                ? 'Memproses...'
                : mode === 'register'
                ? 'Register'
                : 'Login'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-gray-200 text-center text-xs text-gray-600">
            {mode === 'login' ? (
              <p>
                Belum punya akun?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-bold text-[#4d7c2b] hover:underline cursor-pointer"
                >
                  Register
                </button>
              </p>
            ) : (
              <p>
                Sudah punya akun?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-[#4d7c2b] hover:underline cursor-pointer"
                >
                  Login
                </button>
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
