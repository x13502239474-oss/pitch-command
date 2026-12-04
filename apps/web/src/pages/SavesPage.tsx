import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Play, LogOut, Database } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAppStore } from '../stores/appStore';

interface RealClubItem {
  id: string;
  name: string;
  nameZh: string;
  tla: string;
  primaryColor: string;
  secondaryColor: string;
  reputation: number;
  budgetTier: string;
  stadiumName: string;
  provider: { code: string; isLive: boolean };
  _count: { memberships: number };
}

interface SaveItem {
  id: string;
  name: string;
  currentDate: string;
  seasonLabel: string;
  currentMatchday: number;
  realDataProvider: string;
  clubs: Array<{ id: string; nameZh: string; tla: string; primaryColor: string }>;
  managers: Array<{ name: string }>;
}

export function SavesPage() {
  const { user, logout, setActiveSaveId } = useAppStore();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [creating, setCreating] = useState(false);
  const [selectedClubId, setSelectedClubId] = useState<string>('');
  const [saveName, setSaveName] = useState('');
  const [managerName, setManagerName] = useState(user?.username || '主教练');

  const savesQuery = useQuery({
    queryKey: ['saves'],
    queryFn: () => apiFetch<{ saves: SaveItem[] }>('/api/saves'),
  });

  const clubsQuery = useQuery({
    queryKey: ['real-clubs'],
    queryFn: () => apiFetch<{ clubs: RealClubItem[] }>('/api/real/clubs'),
    enabled: creating,
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch<{ save: { id: string } }>('/api/saves', {
        method: 'POST',
        body: JSON.stringify({
          saveName: saveName.trim() || '英超执教存档',
          managerName: managerName.trim() || '主教练',
          realClubId: selectedClubId,
        }),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['saves'] });
      setActiveSaveId(res.save.id);
      navigate(`/save/${res.save.id}/portal`);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/saves/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saves'] }),
  });

  function openSave(saveId: string) {
    setActiveSaveId(saveId);
    navigate(`/save/${saveId}/portal`);
  }

  return (
    <div className="safe-all mx-auto max-w-5xl p-4 lg:p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">存档管理</h1>
          <p className="text-xs text-muted">
            教练：{user?.username} · 每个存档拥有独立游戏时间、球员状态、赛程与财务
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCreating((v) => !v)}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" />
            <span>{creating ? '返回存档列表' : '新建英超存档'}</span>
          </button>
          <button
            onClick={() => {
              logout();
              navigate('/auth', { replace: true });
            }}
            className="touch-target flex items-center justify-center rounded-xl border border-[var(--border-subtle)] px-3 text-muted hover:bg-[var(--bg-elevated)]"
            title="退出登录"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {creating ? (
        <div className="panel space-y-5 rounded-2xl p-4 lg:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">选择英超 20 队开启新档</h2>
            <span className="flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-muted">
              <Database className="h-3 w-3 text-emerald-400" />
              {clubsQuery.data?.clubs[0]?.provider.isLive ? 'Live 真实数据' : '本地英超开发快照 (非Live)'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-muted">存档名称</label>
              <input
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="例如：阿森纳争冠之路"
                className="min-h-[44px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted">主教练姓名</label>
              <input
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {clubsQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-muted">正在加载英超 20 队真实数据库...</div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {clubsQuery.data?.clubs.map((club) => {
                const selected = selectedClubId === club.id;
                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => {
                      setSelectedClubId(club.id);
                      if (!saveName) setSaveName(`${club.nameZh} 2025/26`);
                    }}
                    className={`flex min-h-[76px] items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-slate-500'
                    }`}
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                      style={{ backgroundColor: club.primaryColor, color: club.secondaryColor }}
                    >
                      {club.tla}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{club.nameZh}</div>
                      <div className="truncate text-[11px] text-muted">
                        声望 {club.reputation} · {club._count.memberships}人
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {createMut.isError && (
            <div className="rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-300">
              {createMut.error instanceof Error ? createMut.error.message : '创建存档失败'}
            </div>
          )}

          <div className="flex justify-end">
            <button
              disabled={!selectedClubId || createMut.isPending}
              onClick={() => createMut.mutate()}
              className="min-h-[46px] w-full rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 sm:w-auto"
            >
              {createMut.isPending ? '正在克隆 440 名球员与 380 场赛程...' : '确认建档并开始执教'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {savesQuery.isLoading && (
            <div className="panel rounded-2xl p-8 text-center text-sm text-muted">正在加载存档...</div>
          )}
          {!savesQuery.isLoading && (savesQuery.data?.saves.length ?? 0) === 0 && (
            <div className="panel rounded-2xl p-10 text-center">
              <div className="mb-2 text-base font-semibold">尚无执教存档</div>
              <p className="mb-5 text-xs text-muted">
                点击「新建英超存档」，从英超 20 支真实俱乐部中选择你的球队。
              </p>
              <button
                onClick={() => setCreating(true)}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white"
              >
                立即新建存档
              </button>
            </div>
          )}

          {savesQuery.data?.saves.map((s) => {
            const club = s.clubs[0];
            return (
              <div
                key={s.id}
                className="panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: club?.primaryColor || '#10b981' }}
                  >
                    {club?.tla || 'EPL'}
                  </div>
                  <div>
                    <div className="text-base font-bold">{s.name}</div>
                    <div className="text-xs text-muted">
                      {club?.nameZh} · {s.seasonLabel} 第 {s.currentMatchday} 轮 ·{' '}
                      {new Date(s.currentDate).toLocaleDateString('zh-CN')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openSave(s.id)}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white sm:flex-initial"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>载入</span>
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`确定永久删除存档「${s.name}」吗？`)) deleteMut.mutate(s.id);
                    }}
                    className="touch-target flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-red-400 hover:bg-red-500/10"
                    aria-label="删除存档"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
