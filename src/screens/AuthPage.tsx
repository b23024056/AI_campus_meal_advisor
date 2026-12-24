import { useState, FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Utensils, Mail, Lock, Loader2 } from 'lucide-react';

export default function AuthPage() {
  const { signIn, signUp, configError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [registrationSubmitted, setRegistrationSubmitted] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [loading, setLoading] = useState(false);

  function changeMode(next: typeof mode) {
    setMode(next);
    setPassword('');
    setErrorMsg('');
    setResetSent(false);
    setRegistrationSubmitted(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setRegistrationSubmitted(false);
    setErrorMsg('');
    setLoading(true);
    try {
      if (mode === 'reset') {
        if (!supabase) return;
        setResetSent(false);
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: new URL('/reset-password', window.location.origin).href,
        });
        if (error) {
          setErrorMsg('再設定メールの送信に失敗しました。少し時間をおいてお試しください。');
        } else {
          setResetSent(true);
        }
        return;
      }
      const fn = mode === 'login' ? signIn : signUp;
      const { error } = await fn(email, password);
      if (error) setErrorMsg(error.message);
      else if (mode === 'register') setRegistrationSubmitted(true);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : '予期しないエラーが発生しました');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-teal-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-emerald-600 rounded-2xl shadow-lg mb-4">
            <Utensils className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900">CampusFuel</h1>
          <p className="text-gray-500 mt-1 text-sm">学食 × AI栄養アドバイス</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* Tab */}
          <div className="flex rounded-xl bg-gray-100 p-1 mb-6">
            {(['login', 'register'] as const).map((m) => (
              <button
                type="button"
                key={m}
                disabled={loading}
                onClick={() => changeMode(m)}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${
                  mode === m ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {m === 'login' ? 'ログイン' : '新規登録'}
              </button>
            ))}
          </div>

          {mode === 'reset' && <h2 className="mb-3 text-base font-semibold text-gray-900">パスワードの再設定</h2>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-gray-700 mb-1">メールアドレス</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 text-sm"
                  placeholder="you@example.com"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-gray-700 mb-1">パスワード</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 text-sm"
                    placeholder="••••••••"
                  />
                </div>
              </div>
            )}

            {mode === 'login' && (
              <button type="button" disabled={loading} onClick={() => changeMode('reset')} className="text-sm font-medium text-emerald-800 underline">
                パスワードを忘れた場合
              </button>
            )}

            {registrationSubmitted && (
              <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                確認メールのリンクを開いて、登録を完了してください。メールが見当たらない場合は、迷惑メールフォルダもご確認ください。
              </p>
            )}

            {resetSent && <p role="status" className="text-sm text-emerald-800">登録済みのアドレスであれば、再設定メールが届きます。</p>}

            {errorMsg && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{errorMsg}</p>
            )}

            {configError && (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {configError}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !!configError}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-semibold py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'reset' ? '再設定メールを送る' : mode === 'login' ? 'ログイン' : 'アカウント作成'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
