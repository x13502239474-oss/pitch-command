import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { apiFetch } from '../services/api';

interface StandingRow {
  id: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: string[];
  gameClub: { id: string; nameZh: string; tla: string; primaryColor: string; isUserControlled: boolean };
}

interface LeaderRow {
  playerId: string;
  name: string;
  nameZh: string | null;
  primaryPos: string;
  clubNameZh: string;
  clubColor: string;
  appearances: number;
  goals: number;
  assists: number;
  xg: number;
  avgRating: number;
}

export function StandingsPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'TABLE' | 'SCORERS' | 'ASSISTS' | 'RATINGS'>('TABLE');

  const { data, isLoading } = useQuery({
    queryKey: ['standings', saveId],
    queryFn: () => apiFetch<{ seasonLabel: string; standings: StandingRow[] }>(`/api/saves/${saveId}/standings`),
    enabled: Boolean(saveId),
  });

  const leaders = useQuery({
    queryKey: ['leaderboards', saveId],
    queryFn: () =>
      apiFetch<{ topScorers: LeaderRow[]; topAssists: LeaderRow[]; topRatings: LeaderRow[] }>(
        `/api/saves/${saveId}/leaderboards`
      ),
    enabled: Boolean(saveId) && tab !== 'TABLE',
  });

  const rolloverMut = useMutation({
    mutationFn: () =>
      apiFetch<{ completedSeason: string; nextSeason: string; champion: string; youthGenerated: number }>(
        `/api/saves/${saveId}/season/rollover`,
        { method: 'POST' }
      ),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['standings', saveId] });
      qc.invalidateQueries({ queryKey: ['portal', saveId] });
      alert(`${res.completedSeason} 赛季结算完成！冠军：${res.champion}。已开启 ${res.nextSeason} 新赛季并生成 ${res.youthGenerated} 名青训新星！`);
    },
    onError: (err) => alert(err instanceof Error ? err.message : '赛季结算失败'),
  });

  if (isLoading || !data) {
    return <div className="py-12 text-center text-sm text-muted">加载英超积分榜...</div>;
  }

  const all38Done = data.standings.length > 0 && data.standings.every((s) => s.played >= 38);
  const activeLeaderList =
    tab === 'SCORERS'
      ? leaders.data?.topScorers ?? []
      : tab === 'ASSISTS'
      ? leaders.data?.topAssists ?? []
      : leaders.data?.topRatings ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold">英超联赛中心 ({data.seasonLabel})</h1>
        {all38Done && (
          <button
            onClick={() => rolloverMut.mutate()}
            disabled={rolloverMut.isPending}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950"
          >
            <Sparkles className="h-4 w-4" />
            <span>{rolloverMut.isPending ? '结算中...' : '赛季结算 · 开启下赛季'}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['TABLE', '积分榜'],
            ['SCORERS', '射手榜'],
            ['ASSISTS', '助攻榜'],
            ['RATINGS', '场均评分'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold ${
              tab === k ? 'bg-emerald-600 text-white' : 'panel text-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'TABLE' ? (
        <div className="panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-muted">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">俱乐部</th>
                  <th className="px-2 py-2.5 text-center">赛</th>
                  <th className="px-2 py-2.5 text-center">胜</th>
                  <th className="px-2 py-2.5 text-center">平</th>
                  <th className="px-2 py-2.5 text-center">负</th>
                  <th className="hidden px-2 py-2.5 text-center sm:table-cell">进/失</th>
                  <th className="px-2 py-2.5 text-center">净胜</th>
                  <th className="px-3 py-2.5 text-right">积分</th>
                  <th className="hidden px-3 py-2.5 text-right md:table-cell">近5场</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data.standings.map((row, idx) => {
                  const rank = idx + 1;
                  const zoneColor = rank <= 4 ? 'text-emerald-400' : rank >= 18 ? 'text-red-400' : 'text-muted';
                  return (
                    <tr
                      key={row.id}
                      className={row.gameClub.isUserControlled ? 'bg-emerald-600/15 font-semibold' : ''}
                    >
                      <td className={`px-3 py-2.5 font-bold ${zoneColor}`}>{rank}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: row.gameClub.primaryColor }} />
                          <span className="truncate">{row.gameClub.nameZh}</span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center">{row.played}</td>
                      <td className="px-2 py-2.5 text-center">{row.won}</td>
                      <td className="px-2 py-2.5 text-center">{row.drawn}</td>
                      <td className="px-2 py-2.5 text-center">{row.lost}</td>
                      <td className="hidden px-2 py-2.5 text-center sm:table-cell">
                        {row.goalsFor}/{row.goalsAgainst}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">{row.points}</td>
                      <td className="hidden px-3 py-2.5 text-right md:table-cell">
                        <div className="inline-flex gap-1">
                          {row.form.map((f, i) => (
                            <span
                              key={i}
                              className={`flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-white ${
                                f === 'W' ? 'bg-emerald-600' : f === 'D' ? 'bg-slate-500' : 'bg-red-600'
                              }`}
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="panel space-y-1.5 rounded-2xl p-3">
          {activeLeaderList.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted">完成首轮联赛后将自动生成真实赛事榜单。</div>
          ) : (
            activeLeaderList.map((r, i) => (
              <div key={r.playerId} className="panel-elevated flex items-center justify-between rounded-xl px-3 py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 font-mono font-bold text-muted">{i + 1}</span>
                  <div>
                    <div className="font-semibold">{r.nameZh || r.name}</div>
                    <div className="text-[11px] text-muted">{r.clubNameZh} · {r.primaryPos} · {r.appearances}场</div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  {tab === 'SCORERS' && <span className="font-bold text-emerald-400">{r.goals} 球 (xG {r.xg})</span>}
                  {tab === 'ASSISTS' && <span className="font-bold text-sky-400">{r.assists} 助攻</span>}
                  {tab === 'RATINGS' && <span className="font-bold text-amber-400">{r.avgRating.toFixed(2)} 分</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
