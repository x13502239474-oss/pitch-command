import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ChevronRight } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAppStore } from '../stores/appStore';
import { caToOvr, PlayerKitAvatar } from '../components/visuals/PlayerAvatar';

interface SquadPlayerItem {
  id: string;
  name: string;
  nameZh: string | null;
  age: number;
  nationality: string;
  primaryPos: string;
  secondaryPos: string[];
  squadUnit: string;
  shirtNumber: number | null;
  marketValueEur: number;
  currentAbility: number;
  condition: { fitness: number; morale: number; sharpness: number; formLast5: number[] } | null;
  contracts: Array<{ wageWeeklyEur: number; expiresAt: string }>;
}

const UNITS = [
  { key: 'FIRST_TEAM', label: '一线队' },
  { key: 'U21', label: 'U21 预备队' },
  { key: 'U18', label: 'U18 青年队' },
  { key: 'ALL', label: '全部球员' },
];

const POSITIONS = ['ALL', 'GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

export function SquadPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const navigate = useNavigate();
  const { squadFilter, setSquadFilter } = useAppStore();

  const { data, isLoading } = useQuery({
    queryKey: ['squad', saveId, squadFilter.unit, squadFilter.pos, squadFilter.q],
    queryFn: () => {
      const params = new URLSearchParams({
        unit: squadFilter.unit,
        pos: squadFilter.pos,
        ...(squadFilter.q ? { q: squadFilter.q } : {}),
      });
      return apiFetch<{ players: SquadPlayerItem[] }>(`/api/saves/${saveId}/squad?${params}`);
    },
    enabled: Boolean(saveId),
  });

  // Restore scroll position when returning from player detail
  useEffect(() => {
    if (squadFilter.scrollY > 0) {
      window.scrollTo(0, squadFilter.scrollY);
    }
  }, [squadFilter.scrollY]);

  function openPlayer(playerId: string) {
    setSquadFilter({ scrollY: window.scrollY });
    navigate(`/save/${saveId}/player/${playerId}`);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-lg font-bold">球队阵容</h1>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={squadFilter.q}
            onChange={(e) => setSquadFilter({ q: e.target.value })}
            placeholder="搜索球员中文/英文名..."
            className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Unit Tabs & Position Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {UNITS.map((u) => (
          <button
            key={u.key}
            onClick={() => setSquadFilter({ unit: u.key })}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              squadFilter.unit === u.key
                ? 'bg-emerald-600 text-white'
                : 'panel text-muted hover:text-[var(--text-primary)]'
            }`}
          >
            {u.label}
          </button>
        ))}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {POSITIONS.map((pos) => (
          <button
            key={pos}
            onClick={() => setSquadFilter({ pos })}
            className={`min-h-[34px] shrink-0 rounded-lg px-2.5 text-xs font-medium ${
              squadFilter.pos === pos
                ? 'bg-sky-600 text-white'
                : 'panel-elevated text-muted'
            }`}
          >
            {pos === 'ALL' ? '全部位置' : pos}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="panel rounded-2xl p-8 text-center text-sm text-muted">加载阵容中...</div>
      ) : (
        <>
          {/* Desktop High-Density Table */}
          <div className="panel hidden overflow-hidden rounded-2xl lg:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-muted">
                <tr>
                  <th className="px-3 py-2.5">号码</th>
                  <th className="px-3 py-2.5">球员</th>
                  <th className="px-3 py-2.5">位置</th>
                  <th className="px-3 py-2.5">年龄</th>
                  <th className="px-3 py-2.5">国籍</th>
                  <th className="px-3 py-2.5 text-right">体能</th>
                  <th className="px-3 py-2.5 text-right">士气</th>
                  <th className="px-3 py-2.5 text-right">身价</th>
                  <th className="px-3 py-2.5 text-right">周薪</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {data?.players.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openPlayer(p.id)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]/60"
                  >
                    <td className="px-3 py-2.5 font-mono text-muted">{p.shirtNumber ?? '-'}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold">{p.nameZh || p.name}</div>
                      <div className="text-[11px] text-muted">{p.name}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded bg-emerald-600/20 px-1.5 py-0.5 font-mono font-semibold text-emerald-400">
                        {p.primaryPos}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{p.age}</td>
                    <td className="px-3 py-2.5">{p.nationality}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{p.condition?.fitness ?? 90}%</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{p.condition?.morale ?? 75}%</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      €{(p.marketValueEur / 1_000_000).toFixed(1)}M
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted">
                      €{Math.round((p.contracts[0]?.wageWeeklyEur ?? 0) / 1000)}k
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact Cards (Zero Horizontal Scroll) */}
          <div className="space-y-2 lg:hidden">
            {data?.players.map((p) => (
              <button
                key={p.id}
                onClick={() => openPlayer(p.id)}
                className="panel flex min-h-[68px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left active:bg-[var(--bg-elevated)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PlayerKitAvatar
                    name={p.nameZh || p.name}
                    shirtNumber={p.shirtNumber}
                    primaryPos={p.primaryPos}
                    ovr={caToOvr(p.currentAbility)}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{p.nameZh || p.name}</div>
                    <div className="text-[11px] text-muted">
                      {p.age}岁 · {p.nationality} · 身价 €{(p.marketValueEur / 1_000_000).toFixed(1)}M
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right text-[11px] tabular-nums">
                    <div className="text-emerald-400">体 {p.condition?.fitness ?? 90}%</div>
                    <div className="text-muted">士 {p.condition?.morale ?? 75}%</div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted" />
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
