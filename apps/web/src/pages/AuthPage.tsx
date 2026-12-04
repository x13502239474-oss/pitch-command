import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAppStore, type UserInfo } from '../stores/appStore';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setAuth = useAppStore((s) => s.setAuth);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { identifier, password }
          : { email, username, password };
      const res = await apiFetch<{ token: string; user: UserInfo }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setAuth(res.token, res.user);
      navigate('/saves', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="safe-all flex min-h-[100dvh] items-center justify-center p-4">
      <div className="panel w-full max-w-md rounded-2xl p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">绿茵统帅 · PitchCommand</h1>
            <p className="text-xs text-muted">真实职业足球经理模拟系统 · 英超 20 队</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-elevated)] p-1">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
              mode === 'login' ? 'bg-emerald-600 text-white' : 'text-muted'
            }`}
          >
            登录
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
              mode === 'register' ? 'bg-emerald-600 text-white' : 'text-muted'
            }`}
          >
            注册新教练
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="mb-1 block text-xs text-muted">用户名或邮箱</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="输入用户名或邮箱"
                className="min-h-[44px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs text-muted">教练用户名</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="例如：CoachLi"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">邮箱</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="coach@example.com"
                  className="min-h-[44px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs text-muted">密码</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 6 位密码"
              className="min-h-[44px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-300">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[46px] w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {loading ? '请稍候...' : mode === 'login' ? '进入教练办公室' : '创建教练账号'}
          </button>
        </form>
      </div>
    </div>
  );
}
