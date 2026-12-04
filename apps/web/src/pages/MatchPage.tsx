import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Play,
  Pause,
  FastForward,
  Sliders,
  ArrowLeftRight,
  BarChart3,
  List,
  X,
  LogOut,
} from 'lucide-react';
import type { LiveTacticPatch, MatchFrame, Mentality, TeamSide } from '@pitch-command/shared';
import { PitchCanvas } from '../match-renderer/PitchCanvas';

interface TeamMeta {
  clubId: string;
  nameZh: string;
  tla: string;
  primaryColor: string;
  secondaryColor: string;
  bench: Array<{ id: string; nameZh: string; shirtNumber: number; primaryPos: string; fitness: number }>;
}

const SPEEDS = [0.5, 1, 2, 4, 8, 16];

export function MatchPage() {
  const { saveId, matchId } = useParams<{ saveId: string; matchId: string }>();
  const navigate = useNavigate();

  const wsRef = useRef<WebSocket | null>(null);
  const [frame, setFrame] = useState<MatchFrame | null>(null);
  const [homeTeam, setHomeTeam] = useState<TeamMeta | null>(null);
  const [awayTeam, setAwayTeam] = useState<TeamMeta | null>(null);
  const [userSide, setUserSide] = useState<TeamSide>('HOME');
  const [paused, setPaused] = useState(true);
  const [speed, setSpeed] = useState(4);
  const [drawer, setDrawer] = useState<'NONE' | 'EVENTS' | 'STATS' | 'TACTICS' | 'SUBS'>('EVENTS');
  const [settled, setSettled] = useState(false);

  // Live tactic state
  const [liveMentality, setLiveMentality] = useState<Mentality>('BALANCED');
  const [livePressing, setLivePressing] = useState(60);
  const [liveDefLine, setLiveDefLine] = useState(55);
  const [liveTempo, setLiveTempo] = useState(55);

  // Sub selection
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');

  useEffect(() => {
    if (!matchId) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/matches/${matchId}`);
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'INIT') {
          setHomeTeam(msg.homeTeam);
          setAwayTeam(msg.awayTeam);
          setUserSide(msg.userSide || 'HOME');
          setPaused(msg.paused);
          setSpeed(msg.speed);
          setFrame(msg.frame);
          const myTactic = (msg.userSide === 'AWAY' ? msg.awayTeam : msg.homeTeam)?.tactic;
          if (myTactic) {
            setLiveMentality(myTactic.mentality);
            setLivePressing(myTactic.pressingIntensity);
            setLiveDefLine(myTactic.defensiveLine);
            setLiveTempo(myTactic.tempo);
          }
        } else if (msg.type === 'FRAME') {
          setFrame(msg.frame);
        } else if (msg.type === 'CONTROL') {
          setPaused(msg.paused);
          setSpeed(msg.speed);
        } else if (msg.type === 'SETTLED') {
          setSettled(true);
          setPaused(true);
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
    };
  }, [matchId]);

  function sendCmd(cmd: unknown) {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(cmd));
    }
  }

  function applyLiveTactic(patch: LiveTacticPatch) {
    sendCmd({ type: 'PATCH_TACTIC', side: userSide, patch });
  }

  function confirmSub() {
    if (!subOutId || !subInId) return;
    sendCmd({
      type: 'SUBSTITUTE',
      req: { side: userSide, outPlayerId: subOutId, inPlayerId: subInId },
    });
    setSubOutId('');
    setSubInId('');
    setDrawer('EVENTS');
  }

  const myActivePlayers = (frame?.players ?? []).filter((p) => p.side === userSide);
  const myBench = (userSide === 'HOME' ? homeTeam?.bench : awayTeam?.bench) ?? [];
  const clockStr = frame
    ? `${String(frame.minute).padStart(2, '0')}:${String(frame.second).padStart(2, '0')}`
    : '00:00';

  return (
    <div className="safe-all flex h-[100dvh] w-full flex-col overflow-hidden bg-[#070d17] text-slate-100">
      {/* Top Safe-Area Scoreboard HUD */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/90 px-3 py-2">
        <button
          onClick={() => navigate(`/save/${saveId}/portal`)}
          className="touch-target flex items-center gap-1 rounded-lg px-2 text-xs text-slate-300 hover:bg-slate-800"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">{settled ? '结束并返回' : '退出'}</span>
        </button>

        {/* Scoreboard */}
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="flex items-center gap-1.5">
            <span
              className="h-3.5 w-3.5 rounded-sm"
              style={{ backgroundColor: homeTeam?.primaryColor || '#ef4444' }}
            />
            <span className="text-xs font-bold sm:text-sm">{homeTeam?.nameZh || '主队'}</span>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-1 font-mono text-base font-extrabold tabular-nums">
            <span>{frame?.homeGoals ?? 0}</span>
            <span className="text-slate-500">-</span>
            <span>{frame?.awayGoals ?? 0}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold sm:text-sm">{awayTeam?.nameZh || '客队'}</span>
            <span
              className="h-3.5 w-3.5 rounded-sm"
              style={{ backgroundColor: awayTeam?.primaryColor || '#3b82f6' }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded bg-emerald-600/20 px-2 py-1 font-mono text-xs font-bold text-emerald-400 tabular-nums">
            {frame?.phase === 'FINISHED' ? '终场' : clockStr}
          </span>
        </div>
      </header>

      {/* Main Body: Pitch + Responsive Side/Bottom Drawer */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* 2D Canvas Pitch Area */}
        <div className="relative min-h-[240px] flex-1 p-1.5 sm:p-2">
          <PitchCanvas
            frame={frame}
            homeColor={homeTeam?.primaryColor || '#ef0107'}
            homeSecondary={homeTeam?.secondaryColor || '#ffffff'}
            awayColor={awayTeam?.primaryColor || '#034694'}
            awaySecondary={awayTeam?.secondaryColor || '#ffffff'}
          />

          {/* Compact xG & Possession Pill Overlay */}
          {frame && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-950/80 px-3 py-1 text-[11px] tabular-nums backdrop-blur">
              <span>控球 {frame.stats.home.possessionPct}% - {frame.stats.away.possessionPct}%</span>
              <span className="text-slate-500">|</span>
              <span>xG {frame.stats.home.xg.toFixed(2)} - {frame.stats.away.xg.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Drawer Panel (Side on Desktop/Landscape, Collapsible Bottom on Mobile Portrait) */}
        {drawer !== 'NONE' && (
          <aside className="flex max-h-[38dvh] shrink-0 flex-col border-t border-slate-800 bg-slate-900/95 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l">
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
              <span className="text-xs font-bold">
                {drawer === 'EVENTS' && '实况事件流'}
                {drawer === 'STATS' && '实时比赛统计'}
                {drawer === 'TACTICS' && '临场战术调整（实时生效）'}
                {drawer === 'SUBS' && '临场换人'}
              </span>
              <button
                onClick={() => setDrawer('NONE')}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-800"
                aria-label="关闭面板"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 text-xs">
              {drawer === 'EVENTS' && (
                <div className="space-y-2">
                  {[...(frame?.recentEvents ?? [])].reverse().map((ev) => (
                    <div
                      key={ev.sequence}
                      className={`rounded-lg p-2 ${
                        ev.type === 'GOAL'
                          ? 'bg-emerald-600/25 text-emerald-200 ring-1 ring-emerald-500/40'
                          : 'bg-slate-800/70 text-slate-200'
                      }`}
                    >
                      <span className="mr-2 font-mono font-bold text-emerald-400">{ev.minute}&apos;</span>
                      <span>{ev.description}</span>
                    </div>
                  ))}
                  {(frame?.recentEvents.length ?? 0) === 0 && (
                    <div className="py-4 text-center text-slate-400">点击下方「播放」开始 2D 实时比赛</div>
                  )}
                </div>
              )}

              {drawer === 'STATS' && frame && (
                <div className="space-y-2.5 tabular-nums">
                  {(
                    [
                      ['控球率', `${frame.stats.home.possessionPct}%`, `${frame.stats.away.possessionPct}%`],
                      ['预期进球 xG', frame.stats.home.xg.toFixed(2), frame.stats.away.xg.toFixed(2)],
                      ['射门（射正）', `${frame.stats.home.shots} (${frame.stats.home.shotsOnTarget})`, `${frame.stats.away.shots} (${frame.stats.away.shotsOnTarget})`],
                      ['传球成功/尝试', `${frame.stats.home.passesCompleted}/${frame.stats.home.passesAttempted}`, `${frame.stats.away.passesCompleted}/${frame.stats.away.passesAttempted}`],
                      ['抢断 / 拦截', `${frame.stats.home.tackles} / ${frame.stats.home.interceptions}`, `${frame.stats.away.tackles} / ${frame.stats.away.interceptions}`],
                      ['门将扑救', String(frame.stats.home.saves), String(frame.stats.away.saves)],
                      ['角球', String(frame.stats.home.corners), String(frame.stats.away.corners)],
                      ['犯规 / 黄红牌', `${frame.stats.home.fouls} (${frame.stats.home.yellowCards}黄${frame.stats.home.redCards}红)`, `${frame.stats.away.fouls} (${frame.stats.away.yellowCards}黄${frame.stats.away.redCards}红)`],
                    ] as const
                  ).map(([label, hv, av]) => (
                    <div key={label} className="flex items-center justify-between rounded-lg bg-slate-800/60 px-2.5 py-2">
                      <span className="font-semibold">{hv}</span>
                      <span className="text-slate-400">{label}</span>
                      <span className="font-semibold">{av}</span>
                    </div>
                  ))}
                </div>
              )}

              {drawer === 'TACTICS' && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-slate-400">比赛心态</label>
                    <select
                      value={liveMentality}
                      onChange={(e) => {
                        const v = e.target.value as Mentality;
                        setLiveMentality(v);
                        applyLiveTactic({ mentality: v });
                      }}
                      className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2"
                    >
                      <option value="VERY_DEFENSIVE">全力防守</option>
                      <option value="DEFENSIVE">稳守反击</option>
                      <option value="CAUTIOUS">谨慎</option>
                      <option value="BALANCED">均衡</option>
                      <option value="POSITIVE">积极</option>
                      <option value="ATTACKING">进攻</option>
                      <option value="VERY_ATTACKING">全力进攻</option>
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="text-slate-400">压迫强度</span>
                      <span className="font-mono font-bold">{livePressing}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      value={livePressing}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setLivePressing(v);
                        applyLiveTactic({ pressingIntensity: v });
                      }}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="text-slate-400">防线高度</span>
                      <span className="font-mono font-bold">{liveDefLine}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      value={liveDefLine}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setLiveDefLine(v);
                        applyLiveTactic({ defensiveLine: v });
                      }}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="text-slate-400">比赛节奏</span>
                      <span className="font-mono font-bold">{liveTempo}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      value={liveTempo}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setLiveTempo(v);
                        applyLiveTactic({ tempo: v });
                      }}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>
              )}

              {drawer === 'SUBS' && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-slate-400">换下场上球员（查看体能）</label>
                    <select
                      value={subOutId}
                      onChange={(e) => setSubOutId(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2"
                    >
                      <option value="">-- 选择换下球员 --</option>
                      {myActivePlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.shirtNumber} {p.name} (体能 {p.stamina}%{p.isInjured ? ' 伤' : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">换上替补球员</label>
                    <select
                      value={subInId}
                      onChange={(e) => setSubInId(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2"
                    >
                      <option value="">-- 选择替补登场 --</option>
                      {myBench.map((b) => (
                        <option key={b.id} value={b.id}>
                          [{b.primaryPos}] #{b.shirtNumber} {b.nameZh} (体能 {b.fitness}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    disabled={!subOutId || !subInId || settled}
                    onClick={confirmSub}
                    className="min-h-[44px] w-full rounded-xl bg-emerald-600 font-semibold text-white disabled:opacity-40"
                  >
                    确认临场换人
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Touch Control Bar (>=44px targets, Safe Area aware) */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950 px-3 py-2">
        <div className="flex items-center gap-1.5">
          {!settled ? (
            <>
              <button
                onClick={() => sendCmd({ type: paused ? 'RESUME' : 'PAUSE' })}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white active:bg-emerald-500"
              >
                {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4" />}
                <span>{paused ? '开始/继续' : '暂停'}</span>
              </button>

              <button
                onClick={() => {
                  const nextIdx = (SPEEDS.indexOf(speed) + 1) % SPEEDS.length;
                  sendCmd({ type: 'SET_SPEED', speed: SPEEDS[nextIdx] });
                }}
                className="flex min-h-[44px] items-center gap-1 rounded-xl bg-slate-800 px-3 font-mono text-xs font-bold text-slate-100"
              >
                <FastForward className="h-3.5 w-3.5" />
                <span>{speed}x</span>
              </button>

              <button
                onClick={() => sendCmd({ type: 'FINISH_NOW' })}
                className="min-h-[44px] rounded-xl border border-slate-700 px-3 text-xs text-slate-300 hover:bg-slate-800"
              >
                直出终场
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate(`/save/${saveId}/social`)}
                className="min-h-[44px] rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950"
              >
                出席赛后采访 & 社媒
              </button>
              <button
                onClick={() => navigate(`/save/${saveId}/portal`)}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white"
              >
                返回主页
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              ['EVENTS', '事件', List],
              ['STATS', '统计', BarChart3],
              ['TACTICS', '战术', Sliders],
              ['SUBS', '换人', ArrowLeftRight],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setDrawer((d) => (d === key ? 'NONE' : key))}
              className={`flex min-h-[44px] items-center gap-1 rounded-xl px-3 text-xs font-medium ${
                drawer === key ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
