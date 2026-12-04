import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { apiFetch } from '../services/api';

interface RecruitPlayer {
  id: string;
  name: string;
  nameZh: string | null;
  age: number;
  nationality: string;
  primaryPos: string;
  marketValueEur: number;
  gameClub: { nameZh: string; tla: string; primaryColor: string } | null;
  contracts: Array<{ wageWeeklyEur: number }>;
}

export function RecruitmentPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState('ALL');
  const [maxAge, setMaxAge] = useState('35');

  const { data, isLoading } = useQuery({
    queryKey: ['recruitment', saveId, pos, maxAge, query],
    queryFn: () => {
      const p = new URLSearchParams({ pos, maxAge, ...(query ? { query } : {}) });
      return apiFetch<{ players: RecruitPlayer[] }>(`/api/saves/${saveId}/recruitment/search?${p}`);
    },
    enabled: Boolean(saveId),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-lg font-bold">球探与转会招募中心</h1>
        <p className="text-xs text-muted">跨英超 20 队 440 名真实球员数据库检索（隐藏潜力受球探评估保护，不直接透视）</p>
      </div>

      <div className="panel grid grid-cols-1 gap-2.5 rounded-2xl p-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索全球/英超球员姓名..."
            className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pr-3 pl-9 text-xs"
          />
        </div>
        <select
          value={pos}
          onChange={(e) => setPos(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
        >
          {['ALL', 'GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'].map((x) => (
            <option key={x} value={x}>{x === 'ALL' ? '全部位置' : x}</option>
          ))}
        </select>
        <select
          value={maxAge}
          onChange={(e) => setMaxAge(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
        >
          <option value="21">21岁以下新星</option>
          <option value="25">25岁以下</option>
          <option value="29">29岁以下</option>
          <option value="35">不限年龄</option>
        </select>
      </div>

      {isLoading ? (
        <div className="panel rounded-2xl p-8 text-center text-sm text-muted">检索球员库...</div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data?.players.map((p) => (
            <button
              key={p.id}
              onClick={() => navigate(`/save/${saveId}/player/${p.id}`)}
              className="panel flex min-h-[72px] items-center justify-between rounded-xl p-3 text-left hover:bg-[var(--bg-elevated)]/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-emerald-600/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                    {p.primaryPos}
                  </span>
                  <span className="truncate text-sm font-semibold">{p.nameZh || p.name}</span>
                </div>
                <div className="mt-1 text-[11px] text-muted">
                  {p.gameClub?.nameZh ?? '自由球员'} · {p.age}岁 · {p.nationality}
                </div>
              </div>
              <div className="shrink-0 text-right text-xs tabular-nums">
                <div className="font-bold text-emerald-400">€{(p.marketValueEur / 1_000_000).toFixed(1)}M</div>
                <div className="text-[10px] text-muted">€{Math.round((p.contracts[0]?.wageWeeklyEur ?? 0) / 1000)}k/周</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
