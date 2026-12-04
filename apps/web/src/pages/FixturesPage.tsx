import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { apiFetch } from '../services/api';

interface FixtureItem {
  id: string;
  matchday: number;
  kickoffAt: string;
  status: string;
  homeGoals: number | null;
  awayGoals: number | null;
  homeClub: { id: string; nameZh: string; tla: string; primaryColor: string; isUserControlled: boolean };
  awayClub: { id: string; nameZh: string; tla: string; primaryColor: string; isUserControlled: boolean };
  match: { id: string; status: string; homeXg: number; awayXg: number } | null;
}

export function FixturesPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const navigate = useNavigate();
  const [matchday, setMatchday] = useState<number>(1);

  const { data, isLoading } = useQuery({
    queryKey: ['fixtures', saveId, matchday],
    queryFn: () =>
      apiFetch<{ currentMatchday: number; fixtures: FixtureItem[] }>(
        `/api/saves/${saveId}/fixtures?matchday=${matchday}`
      ),
    enabled: Boolean(saveId),
  });

  async function enterMatch(fixtureId: string) {
    if (!saveId) return;
    const res = await apiFetch<{ matchId: string }>(
      `/api/saves/${saveId}/fixtures/${fixtureId}/start`,
      { method: 'POST' }
    );
    navigate(`/save/${saveId}/match/${res.matchId}`);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">英超 38 轮赛程中心</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMatchday((m) => Math.max(1, m - 1))}
            className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] px-3 text-xs"
          >
            上一轮
          </button>
          <select
            value={matchday}
            onChange={(e) => setMatchday(Number(e.target.value))}
            className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
          >
            {Array.from({ length: 38 }, (_, i) => i + 1).map((md) => (
              <option key={md} value={md}>
                第 {md} 轮
              </option>
            ))}
          </select>
          <button
            onClick={() => setMatchday((m) => Math.min(38, m + 1))}
            className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] px-3 text-xs"
          >
            下一轮
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="panel rounded-2xl p-8 text-center text-sm text-muted">加载赛程中...</div>
      ) : (
        <div className="space-y-2">
          {data?.fixtures.map((f) => {
            const isUserMatch = f.homeClub.isUserControlled || f.awayClub.isUserControlled;
            return (
              <div
                key={f.id}
                className={`panel flex flex-col justify-between gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center ${
                  isUserMatch ? 'ring-1 ring-emerald-500/60' : ''
                }`}
              >
                <div className="flex flex-1 items-center justify-between gap-2 sm:justify-start sm:gap-4">
                  <span className="text-[11px] text-muted">
                    {new Date(f.kickoffAt).toLocaleDateString('zh-CN')}
                  </span>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <span>{f.homeClub.nameZh}</span>
                    <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-xs">
                      {f.status === 'FINISHED' ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                    </span>
                    <span>{f.awayClub.nameZh}</span>
                  </div>
                </div>

                {isUserMatch && f.status !== 'FINISHED' && (
                  <button
                    onClick={() => enterMatch(f.id)}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>进入 2D 比赛</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
