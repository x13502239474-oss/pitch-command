import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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

export function StandingsPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const { data, isLoading } = useQuery({
    queryKey: ['standings', saveId],
    queryFn: () => apiFetch<{ seasonLabel: string; standings: StandingRow[] }>(`/api/saves/${saveId}/standings`),
    enabled: Boolean(saveId),
  });

  if (isLoading || !data) {
    return <div className="py-12 text-center text-sm text-muted">加载英超积分榜...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">英格兰足球超级联赛积分榜 ({data.seasonLabel})</h1>
        <span className="text-xs text-muted">前 4 欧冠 · 18-20 降级</span>
      </div>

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
                const zoneColor =
                  rank <= 4 ? 'text-emerald-400' : rank >= 18 ? 'text-red-400' : 'text-muted';
                return (
                  <tr
                    key={row.id}
                    className={row.gameClub.isUserControlled ? 'bg-emerald-600/15 font-semibold' : ''}
                  >
                    <td className={`px-3 py-2.5 font-bold ${zoneColor}`}>{rank}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: row.gameClub.primaryColor }}
                        />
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
    </div>
  );
}
