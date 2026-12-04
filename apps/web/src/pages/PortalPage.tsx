import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Trophy, Mail, AlertTriangle, Play, Swords, MessageSquareHeart } from 'lucide-react';
import { apiFetch } from '../services/api';
import { ClubCrest } from '../components/visuals/ClubCrest';

interface PortalResponse {
  save: {
    id: string;
    name: string;
    currentDate: string;
    seasonLabel: string;
    currentMatchday: number;
    realDataProvider: string;
  };
  manager: { name: string };
  club: {
    id: string;
    nameZh: string;
    tla: string;
    primaryColor: string;
    secondaryColor: string;
    stadiumName: string;
    boardObjective: string;
    boardConfidence: number;
    fanSatisfaction: number;
    finances: { balanceEur: number; transferBudgetEur: number; wageBudgetWeeklyEur: number };
  };
  userRank: number;
  nextFixture: {
    id: string;
    matchday: number;
    kickoffAt: string;
    homeClub: { id: string; nameZh: string; tla: string; primaryColor: string };
    awayClub: { id: string; nameZh: string; tla: string; primaryColor: string };
  } | null;
  recentFixtures: Array<{
    id: string;
    matchday: number;
    homeGoals: number | null;
    awayGoals: number | null;
    homeClub: { nameZh: string; tla: string };
    awayClub: { nameZh: string; tla: string };
  }>;
  news: Array<{
    id: string;
    gameDate: string;
    category: string;
    title: string;
    body: string;
  }>;
  injuredPlayers: Array<{
    id: string;
    injuryType: string;
    gamePlayer: { id: string; nameZh: string | null; name: string; primaryPos: string };
  }>;
  topStandings: Array<{
    id: string;
    played: number;
    points: number;
    goalDifference: number;
    gameClub: { id: string; nameZh: string; tla: string; primaryColor: string };
  }>;
}

export function PortalPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['portal', saveId],
    queryFn: () => apiFetch<PortalResponse>(`/api/saves/${saveId}/portal`),
    enabled: Boolean(saveId),
  });

  const assistant = useQuery({
    queryKey: ['assistant', saveId],
    queryFn: () =>
      apiFetch<{ opponentNote: string; boardNote: string; tips: string[] }>(`/api/saves/${saveId}/assistant`),
    enabled: Boolean(saveId),
  });

  if (isLoading || !data) {
    return <div className="py-12 text-center text-sm text-muted">正在加载主教练主页...</div>;
  }

  async function startNextMatch() {
    if (!saveId || !data?.nextFixture) return;
    const res = await apiFetch<{ matchId: string }>(
      `/api/saves/${saveId}/fixtures/${data.nextFixture.id}/start`,
      { method: 'POST' }
    );
    navigate(`/save/${saveId}/match/${res.matchId}`);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Club Broadcast Hero Banner */}
      <div
        className="panel flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center"
        style={{
          background: `linear-gradient(125deg, ${data.club.primaryColor}30 0%, rgba(13,20,34,0.96) 52%, rgba(13,20,34,0.98) 100%)`,
        }}
      >
        <div className="flex items-center gap-4">
          <ClubCrest
            tla={data.club.tla}
            primaryColor={data.club.primaryColor}
            secondaryColor={data.club.secondaryColor}
            size={60}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black tracking-tight">{data.club.nameZh}</h1>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                英超第 {data.userRank} 名
              </span>
            </div>
            <div className="mt-1 text-xs text-muted">
              {data.save.seasonLabel} · 第 {data.save.currentMatchday} 轮 ·{' '}
              {new Date(data.save.currentDate).toLocaleDateString('zh-CN')} · 主帅：{data.manager?.name}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center sm:w-auto">
          <div className="panel-elevated rounded-xl px-3 py-2">
            <div className="text-[11px] text-muted">转会预算</div>
            <div className="text-sm font-bold text-emerald-400">
              €{Math.round((data.club.finances?.transferBudgetEur ?? 0) / 1_000_000)}M
            </div>
          </div>
          <div className="panel-elevated rounded-xl px-3 py-2">
            <div className="text-[11px] text-muted">董事会信任</div>
            <div className="text-sm font-bold">{data.club.boardConfidence}%</div>
          </div>
          <div className="panel-elevated rounded-xl px-3 py-2">
            <div className="text-[11px] text-muted">球迷满意度</div>
            <div className="text-sm font-bold">{data.club.fanSatisfaction}%</div>
          </div>
        </div>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Next Match Card */}
        <div className="panel flex flex-col justify-between rounded-2xl p-4 lg:col-span-2">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Calendar className="h-4 w-4 text-emerald-400" />
                <span>下一场比赛</span>
              </div>
              {data.nextFixture && (
                <span className="text-xs text-muted">
                  英超第 {data.nextFixture.matchday} 轮 ·{' '}
                  {new Date(data.nextFixture.kickoffAt).toLocaleDateString('zh-CN')}
                </span>
              )}
            </div>

            {data.nextFixture ? (
              <div className="panel-elevated flex items-center justify-between rounded-xl px-5 py-5">
                <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:gap-3">
                  <ClubCrest
                    tla={data.nextFixture.homeClub.tla}
                    primaryColor={data.nextFixture.homeClub.primaryColor}
                    size={48}
                  />
                  <span className="text-sm font-bold">{data.nextFixture.homeClub.nameZh}</span>
                </div>
                <div className="rounded-lg bg-slate-950/70 px-3 py-1 font-mono text-xs font-black tracking-widest text-emerald-400">
                  VS
                </div>
                <div className="flex flex-col-reverse items-center gap-2 text-center sm:flex-row sm:gap-3">
                  <span className="text-sm font-bold">{data.nextFixture.awayClub.nameZh}</span>
                  <ClubCrest
                    tla={data.nextFixture.awayClub.tla}
                    primaryColor={data.nextFixture.awayClub.primaryColor}
                    size={48}
                  />
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-sm text-muted">本赛季全部 38 轮赛程已完结！</div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {data.nextFixture && (
              <button
                onClick={startNextMatch}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>进入 2D 实时比赛</span>
              </button>
            )}
            <button
              onClick={() => navigate(`/save/${saveId}/tactics`)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--bg-elevated)]"
            >
              <Swords className="h-4 w-4" />
              <span>赛前战术</span>
            </button>
            <button
              onClick={() => navigate(`/save/${saveId}/social`)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 text-sm font-semibold text-amber-300 hover:bg-amber-500/20"
            >
              <MessageSquareHeart className="h-4 w-4" />
              <span>绿茵社媒 & 采访</span>
            </button>
          </div>
        </div>

        {/* Mini Standings */}
        <div className="panel rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Trophy className="h-4 w-4 text-amber-400" />
              <span>英超积分榜</span>
            </div>
            <button
              onClick={() => navigate(`/save/${saveId}/standings`)}
              className="text-xs text-emerald-400 hover:underline"
            >
              完整榜单
            </button>
          </div>
          <div className="space-y-1.5">
            {data.topStandings.map((row, idx) => (
              <div
                key={row.id}
                className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                  row.gameClub.id === data.club.id ? 'bg-emerald-600/20 font-semibold' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-4 text-muted">{idx + 1}</span>
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: row.gameClub.primaryColor }}
                  />
                  <span>{row.gameClub.nameZh}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="text-muted">{row.played}赛</span>
                  <span className="w-6 text-right font-bold">{row.points}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Inbox & Board Objective / Injuries */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="panel rounded-2xl p-4 lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Mail className="h-4 w-4 text-sky-400" />
            <span>收件箱与俱乐部新闻</span>
          </div>
          <div className="space-y-2.5">
            {data.news.map((item) => (
              <div key={item.id} className="panel-elevated rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{item.title}</span>
                  <span className="shrink-0 text-[11px] text-muted">
                    {new Date(item.gameDate).toLocaleDateString('zh-CN')}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {assistant.data && (
            <div className="panel space-y-2 rounded-2xl p-4">
              <div className="text-sm font-semibold text-emerald-400">助理教练赛前简报</div>
              <p className="text-xs leading-relaxed text-muted">{assistant.data.opponentNote}</p>
              <p className="text-xs leading-relaxed text-muted">{assistant.data.boardNote}</p>
              {assistant.data.tips.map((t, i) => (
                <div key={i} className="panel-elevated rounded-lg px-2.5 py-1.5 text-[11px]">
                  • {t}
                </div>
              ))}
            </div>
          )}

          <div className="panel rounded-2xl p-4">
            <div className="mb-2 text-sm font-semibold">董事会赛季目标</div>
            <p className="text-xs leading-relaxed text-muted">{data.club.boardObjective}</p>
          </div>

          <div className="panel rounded-2xl p-4">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <span>医疗室伤病 ({data.injuredPlayers.length})</span>
            </div>
            {data.injuredPlayers.length === 0 ? (
              <p className="text-xs text-muted">全队目前健康，无活跃伤病。</p>
            ) : (
              <div className="space-y-1.5">
                {data.injuredPlayers.map((inj) => (
                  <div key={inj.id} className="flex items-center justify-between text-xs">
                    <span>{inj.gamePlayer.nameZh || inj.gamePlayer.name}</span>
                    <span className="text-amber-400">{inj.injuryType}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
