import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Eye, Handshake, X } from 'lucide-react';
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

interface ScoutReport {
  playerId: string;
  playerName: string;
  clubName: string;
  scoutName: string;
  scoutJudgingPa: number;
  grade: string;
  estimatedCa: number;
  estimatedPaRange: [number, number];
  estimatedAskingPriceEur: number;
  summary: string;
}

export function RecruitmentPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [query, setQuery] = useState('');
  const [pos, setPos] = useState('ALL');
  const [maxAge, setMaxAge] = useState('35');
  const [activePlayer, setActivePlayer] = useState<RecruitPlayer | null>(null);
  const [scoutReport, setScoutReport] = useState<ScoutReport | null>(null);
  const [offerFeeM, setOfferFeeM] = useState(25);
  const [offerWageK, setOfferWageK] = useState(90);
  const [offerMsg, setOfferMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['recruitment', saveId, pos, maxAge, query],
    queryFn: () => {
      const p = new URLSearchParams({ pos, maxAge, ...(query ? { query } : {}) });
      return apiFetch<{ players: RecruitPlayer[] }>(`/api/saves/${saveId}/recruitment/search?${p}`);
    },
    enabled: Boolean(saveId),
  });

  async function openScoutAndOffer(p: RecruitPlayer) {
    setActivePlayer(p);
    setOfferMsg(null);
    setOfferFeeM(Math.max(1, Math.round((p.marketValueEur * 1.15) / 1_000_000)));
    setOfferWageK(Math.max(10, Math.round(((p.contracts[0]?.wageWeeklyEur ?? 50_000) * 1.15) / 1000)));
    setScoutReport(null);
    try {
      const rep = await apiFetch<ScoutReport>(`/api/saves/${saveId}/scouting/${p.id}`);
      setScoutReport(rep);
    } catch {
      // ignore
    }
  }

  const offerMut = useMutation({
    mutationFn: () =>
      apiFetch<{ status: string; reason: string }>(`/api/saves/${saveId}/transfers/offer`, {
        method: 'POST',
        body: JSON.stringify({
          gamePlayerId: activePlayer!.id,
          feeEur: Math.round(offerFeeM * 1_000_000),
          offeredWageWeeklyEur: Math.round(offerWageK * 1_000),
          contractYears: 4,
        }),
      }),
    onSuccess: (res) => {
      setOfferMsg(res.reason);
      if (res.status === 'ACCEPTED') {
        qc.invalidateQueries({ queryKey: ['recruitment', saveId] });
        qc.invalidateQueries({ queryKey: ['squad', saveId] });
        qc.invalidateQueries({ queryKey: ['portal', saveId] });
      }
    },
    onError: (err) => setOfferMsg(err instanceof Error ? err.message : '报价失败'),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-lg font-bold">球探与转会招募中心</h1>
        <p className="text-xs text-muted">检索球员、派遣球探评估潜力区间并发起真实转会报价与个人条款谈判</p>
      </div>

      <div className="panel grid grid-cols-1 gap-2.5 rounded-2xl p-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索球员姓名..."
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
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {data?.players.map((p) => (
            <div key={p.id} className="panel flex flex-col justify-between gap-2.5 rounded-xl p-3">
              <div className="flex items-start justify-between gap-2">
                <button
                  onClick={() => navigate(`/save/${saveId}/player/${p.id}`)}
                  className="min-w-0 text-left hover:underline"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-emerald-600/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                      {p.primaryPos}
                    </span>
                    <span className="truncate text-sm font-semibold">{p.nameZh || p.name}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted">
                    {p.gameClub?.nameZh ?? '自由球员'} · {p.age}岁 · {p.nationality}
                  </div>
                </button>
                <div className="shrink-0 text-right text-xs tabular-nums">
                  <div className="font-bold text-emerald-400">€{(p.marketValueEur / 1_000_000).toFixed(1)}M</div>
                  <div className="text-[10px] text-muted">€{Math.round((p.contracts[0]?.wageWeeklyEur ?? 0) / 1000)}k/周</div>
                </div>
              </div>
              <button
                onClick={() => openScoutAndOffer(p)}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-semibold hover:bg-emerald-600 hover:text-white"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>球探报告 & 转会报价</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Mobile-safe Scout & Transfer Offer Modal */}
      {activePlayer && (
        <div className="safe-all fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center">
          <div className="panel max-h-[88dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">{activePlayer.nameZh || activePlayer.name}</h2>
                <p className="text-xs text-muted">{activePlayer.gameClub?.nameZh} · {activePlayer.primaryPos} · {activePlayer.age}岁</p>
              </div>
              <button
                onClick={() => setActivePlayer(null)}
                className="touch-target flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {scoutReport ? (
              <div className="panel-elevated space-y-1.5 rounded-xl p-3 text-xs">
                <div className="flex items-center justify-between font-bold">
                  <span className="text-emerald-400">球探评级：{scoutReport.grade}</span>
                  <span>潜力区间：{scoutReport.estimatedPaRange[0]}–{scoutReport.estimatedPaRange[1]}</span>
                </div>
                <p className="leading-relaxed text-muted">{scoutReport.summary}</p>
              </div>
            ) : (
              <div className="text-xs text-muted">正在生成球探报告...</div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="mb-1 block text-muted">转会费报价 (€M)</label>
                <input
                  type="number"
                  min={0}
                  value={offerFeeM}
                  onChange={(e) => setOfferFeeM(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-muted">周薪报价 (€k/周)</label>
                <input
                  type="number"
                  min={5}
                  value={offerWageK}
                  onChange={(e) => setOfferWageK(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-sm"
                />
              </div>
            </div>

            {offerMsg && (
              <div className="rounded-xl bg-emerald-600/20 p-3 text-xs text-emerald-200">{offerMsg}</div>
            )}

            <button
              onClick={() => offerMut.mutate()}
              disabled={offerMut.isPending}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Handshake className="h-4 w-4" />
              <span>{offerMut.isPending ? '正在与对方俱乐部及经纪人谈判...' : '提交正式转会报价'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
