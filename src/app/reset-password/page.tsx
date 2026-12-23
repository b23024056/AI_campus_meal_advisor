'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';

let recoveryUserId: string | null = null;

// Capture recovery even if Supabase finishes processing the email link before hydration.
if (typeof window !== 'undefined') {
  supabase?.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recoveryUserId = session?.user.id ?? null;
    else if (!session || session.user.id !== recoveryUserId) recoveryUserId = null;
  });
}

export default function ResetPasswordPage() {
  const [state, setState] = useState<'loading' | 'invalid' | 'ready' | 'done'>('loading');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setState('invalid');
      return;
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || event === 'PASSWORD_RECOVERY') {
        setState(session && session.user.id === recoveryUserId ? 'ready' : 'invalid');
      } else if (event === 'SIGNED_OUT') {
        setState((current) => current === 'done' ? current : 'invalid');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || saving || state !== 'ready') return;
    setError('');
    if (password !== confirmation) {
      setError('確認用のパスワードが一致していません。');
      return;
    }
    setSaving(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (!recoveryUserId || data.session?.user.id !== recoveryUserId) {
        setState('invalid');
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.code === 'same_password'
          ? '以前と異なるパスワードを入力してください。'
          : 'パスワードを更新できませんでした。パスワードの条件を確認して、もう一度お試しください。');
        return;
      }
      recoveryUserId = null;
      setPassword('');
      setConfirmation('');
      setState('done');
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      setError('通信に失敗しました。もう一度お試しください。');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-emerald-50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-gray-900">パスワードの再設定</h1>
        {state === 'loading' && <p role="status" className="mt-4 text-sm text-gray-600">再設定リンクを確認中です。</p>}
        {state === 'invalid' && (
          <p role="alert" className="mt-4 text-sm text-gray-700">再設定リンクが無効か期限切れです。ログイン画面から再設定メールを送り直してください。</p>
        )}
        {state === 'done' && <p role="status" className="mt-4 text-sm text-gray-700">パスワードを更新しました。</p>}
        {state === 'ready' && (
          <form onSubmit={save} className="mt-4 space-y-4">
            <label className="block text-sm font-medium text-gray-700">
              新しいパスワード（６文字以上）
              <input type="password" autoComplete="new-password" minLength={6} required value={password}
                onChange={(event) => setPassword(event.target.value)} className="mt-1 block w-full rounded-xl border border-gray-300 px-3 py-2" />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              新しいパスワード（確認）
              <input type="password" autoComplete="new-password" minLength={6} required value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)} className="mt-1 block w-full rounded-xl border border-gray-300 px-3 py-2" />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={saving} className="w-full rounded-xl bg-emerald-700 px-3 py-2 font-semibold text-white disabled:opacity-60">
              {saving ? '更新中…' : 'パスワードを更新'}
            </button>
          </form>
        )}
        {(state === 'invalid' || state === 'done') && (
          <Link href="/" className="mt-4 inline-block text-sm font-semibold text-emerald-800 underline">ログイン画面へ</Link>
        )}
      </div>
    </main>
  );
}
