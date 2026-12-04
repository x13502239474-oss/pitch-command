import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Swords,
  Search,
  Dumbbell,
  Building2,
  Calendar,
  Trophy,
  FolderKanban,
  Sun,
  Moon,
  ChevronLeft,
  Play,
  WifiOff,
  MessageSquareHeart,
} from 'lucide-react';
import { useAppStore } from '../stores/appStore';
import { apiFetch } from '../services/api';

const PRIMARY_NAV = [
  { to: 'portal', label: '主页', icon: LayoutDashboard },
  { to: 'squad', label: '球队', icon: Users },
  { to: 'tactics', label: '战术', icon: Swords },
  { to: 'recruitment', label: '招募', icon: Search },
  { to: 'training', label: '训练', icon: Dumbbell },
  { to: 'club', label: '俱乐部', icon: Building2 },
];

const SECONDARY_NAV = [
  { to: 'social', label: '社媒与采访', icon: MessageSquareHeart },
  { to: 'fixtures', label: '赛程中心', icon: Calendar },
  { to: 'standings', label: '英超积分榜', icon: Trophy },
];

export function AppLayout() {
  const { activeSaveId, theme, toggleTheme } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [online, setOnline] = useState(navigator.onLine);
  const [continuing, setContinuing] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!activeSaveId) {
    return null;
  }

  const base = `/save/${activeSaveId}`;
  const isPrimaryRoot = PRIMARY_NAV.some((item) => location.pathname === `${base}/${item.to}`);

  async function handleContinue() {
    if (!activeSaveId || continuing) return;
    setContinuing(true);
    try {
      const res = await apiFetch<{ action: string; fixtureId?: string }>(`/api/saves/${activeSaveId}/continue`, {
        method: 'POST',
      });
      if (res.action === 'MATCH_READY' && res.fixtureId) {
        const startRes = await apiFetch<{ matchId: string }>(
          `/api/saves/${activeSaveId}/fixtures/${res.fixtureId}/start`,
          { method: 'POST' }
        );
        navigate(`${base}/match/${startRes.matchId}`);
      } else {
        navigate(`${base}/standings`);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : '无法推进日程');
    } finally {
      setContinuing(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="panel hidden w-60 shrink-0 flex-col border-r lg:flex">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-4">
          <div>
            <div className="text-base font-bold tracking-tight text-emerald-400">绿茵统帅</div>
            <div className="text-[11px] text-muted">PitchCommand · 英超</div>
          </div>
          <button
            onClick={toggleTheme}
            className="touch-target flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
            title="切换明暗主题"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">核心管理</div>
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={`${base}/${item.to}`}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-emerald-600/20 text-emerald-400'
                      : 'text-muted hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <div className="px-2 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">联赛与赛程</div>
          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={`${base}/${item.to}`}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-emerald-600/20 text-emerald-400'
                      : 'text-muted hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[var(--border-subtle)] p-3">
          <button
            onClick={handleContinue}
            disabled={continuing || !online}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{continuing ? '进入比赛日...' : '继续游戏 / 比赛日'}</span>
          </button>
          <button
            onClick={() => navigate('/saves')}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] text-xs text-muted hover:bg-[var(--bg-elevated)]"
          >
            <FolderKanban className="h-3.5 w-3.5" />
            <span>切换存档</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (Safe Area Top aware) */}
        <header className="panel safe-top safe-x sticky top-0 z-30 flex items-center justify-between border-b px-3 py-2 lg:hidden">
          <div className="flex items-center gap-1">
            {!isPrimaryRoot ? (
              <button
                onClick={() => navigate(-1)}
                className="touch-target flex items-center justify-center rounded-lg active:bg-[var(--bg-elevated)]"
                aria-label="返回"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            ) : (
              <button
                onClick={() => navigate('/saves')}
                className="touch-target flex items-center justify-center rounded-lg text-muted active:bg-[var(--bg-elevated)]"
                aria-label="存档管理"
              >
                <FolderKanban className="h-5 w-5" />
              </button>
            )}
            <span className="text-sm font-bold tracking-tight text-emerald-400">绿茵统帅</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => navigate(`${base}/social`)}
              className="touch-target flex items-center justify-center rounded-lg text-amber-400"
              aria-label="社媒与采访"
            >
              <MessageSquareHeart className="h-4 w-4" />
            </button>
            <button
              onClick={() => navigate(`${base}/standings`)}
              className="touch-target flex items-center justify-center rounded-lg text-muted"
              aria-label="积分榜"
            >
              <Trophy className="h-4 w-4" />
            </button>
            <button
              onClick={() => navigate(`${base}/fixtures`)}
              className="touch-target flex items-center justify-center rounded-lg text-muted"
              aria-label="赛程"
            >
              <Calendar className="h-4 w-4" />
            </button>
            <button
              onClick={toggleTheme}
              className="touch-target flex items-center justify-center rounded-lg text-muted"
              aria-label="主题"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={handleContinue}
              disabled={continuing || !online}
              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white active:bg-emerald-500 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{continuing ? '准备中' : '继续'}</span>
            </button>
          </div>
        </header>

        {!online && (
          <div className="flex items-center justify-center gap-2 bg-amber-600/20 px-3 py-1.5 text-xs text-amber-300">
            <WifiOff className="h-3.5 w-3.5" />
            <span>离线模式：仅可浏览已缓存数据，比赛结算与数据修改将在恢复网络后开放。</span>
          </div>
        )}

        <main className="safe-x flex-1 overflow-y-auto px-3 pt-3 pb-24 lg:px-6 lg:py-5 lg:pb-6">
          <Outlet />
        </main>

        {/* Mobile Bottom 6-Tab Navigation (Safe Area Bottom aware) */}
        <nav className="panel safe-bottom safe-x fixed right-0 bottom-0 left-0 z-30 grid grid-cols-6 border-t lg:hidden">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={`${base}/${item.to}`}
                className={({ isActive }) =>
                  `flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                    isActive ? 'text-emerald-400' : 'text-muted'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
