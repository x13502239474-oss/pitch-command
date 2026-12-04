import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Heart,
  MessageCircle,
  Repeat2,
  BadgeCheck,
  Mic,
  Send,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { ClubCrest } from '../components/visuals/ClubCrest';
import { PlayerKitAvatar } from '../components/visuals/PlayerAvatar';

interface SocialCommentItem {
  id: string;
  authorType: string;
  authorName: string;
  authorHandle: string;
  content: string;
  likesCount: number;
}

interface SocialPostItem {
  id: string;
  gameDate: string;
  authorType: 'PLAYER' | 'CLUB' | 'JOURNALIST' | 'FAN' | 'MANAGER';
  authorName: string;
  authorHandle: string;
  authorAvatar?: {
    tla?: string;
    primaryColor?: string;
    secondaryColor?: string;
    shirtNumber?: number;
    verified?: boolean;
  } | null;
  category: string;
  content: string;
  mediaCardJson?: Record<string, unknown> | null;
  likesCount: number;
  repostsCount: number;
  userLiked: boolean;
  managerReply: string | null;
  comments: SocialCommentItem[];
}

interface PressOption {
  id: string;
  tone: string;
  toneLabel: string;
  text: string;
  moraleDelta: number;
  boardDelta: number;
  fanDelta: number;
}

interface PressQuestion {
  id: string;
  journalist: string;
  outlet: string;
  question: string;
  options: PressOption[];
}

interface PressConferenceItem {
  id: string;
  matchId: string;
  gameDate: string;
  status: 'PENDING' | 'COMPLETED';
  matchSummary: string;
  questionsJson: PressQuestion[];
}

function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function SocialPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'FEED' | 'PRESS'>('FEED');
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Press conference wizard state
  const [activePressId, setActivePressId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pressResult, setPressResult] = useState<{ moraleDelta: number; boardDelta: number; fanDelta: number } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['social', saveId],
    queryFn: () =>
      apiFetch<{ posts: SocialPostItem[]; pressConferences: PressConferenceItem[] }>(
        `/api/saves/${saveId}/social`
      ),
    enabled: Boolean(saveId),
  });

  const likeMut = useMutation({
    mutationFn: (postId: string) =>
      apiFetch(`/api/saves/${saveId}/social/${postId}/like`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social', saveId] }),
  });

  const replyMut = useMutation({
    mutationFn: ({ postId, content }: { postId: string; content: string }) =>
      apiFetch(`/api/saves/${saveId}/social/${postId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => {
      setReplyOpenId(null);
      setReplyText('');
      qc.invalidateQueries({ queryKey: ['social', saveId] });
    },
  });

  const pressMut = useMutation({
    mutationFn: ({ pressId, ans }: { pressId: string; ans: Record<string, string> }) =>
      apiFetch<{ effects: { moraleDelta: number; boardDelta: number; fanDelta: number } }>(
        `/api/saves/${saveId}/press/${pressId}/answer`,
        {
          method: 'POST',
          body: JSON.stringify({ answers: ans }),
        }
      ),
    onSuccess: (res) => {
      setPressResult(res.effects);
      setActivePressId(null);
      setAnswers({});
      qc.invalidateQueries({ queryKey: ['social', saveId] });
      qc.invalidateQueries({ queryKey: ['portal', saveId] });
    },
  });

  const pendingPress = (data?.pressConferences ?? []).filter((p) => p.status === 'PENDING');
  const activePress = (data?.pressConferences ?? []).find((p) => p.id === activePressId) ?? pendingPress[0] ?? null;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Header Banner */}
      <div className="panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <h1 className="text-lg font-bold tracking-tight">名帅模拟器 · 社媒与赛后采访</h1>
          <p className="text-xs text-muted">
            参考 FC26/27 实时社媒动态：球员赛后互动、名记快讯、主教练公开回应与赛后新闻发布会
          </p>
        </div>

        <div className="flex gap-1.5">
          <button
            onClick={() => setTab('FEED')}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold ${
              tab === 'FEED' ? 'bg-emerald-600 text-white' : 'panel-elevated text-muted'
            }`}
          >
            社媒广场
          </button>
          <button
            onClick={() => setTab('PRESS')}
            className={`relative flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold ${
              tab === 'PRESS' ? 'bg-amber-500 text-slate-950' : 'panel-elevated text-muted'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>赛后发布会</span>
            {pendingPress.length > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {pendingPress.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Pending Press Conference Callout on Feed */}
      {tab === 'FEED' && pendingPress.length > 0 && (
        <button
          onClick={() => {
            setActivePressId(pendingPress[0].id);
            setTab('PRESS');
          }}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/20 via-amber-600/10 to-transparent p-4 text-left transition hover:border-amber-400"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-amber-300">待出席：赛后新闻发布会</div>
              <div className="text-xs text-muted">{pendingPress[0].matchSummary} · 3 位记者正在等待你的回应</div>
            </div>
          </div>
          <span className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950">
            进入采访
          </span>
        </button>
      )}

      {pressResult && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-500/40 bg-emerald-600/15 p-3.5 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>
              发布会原话已登上社媒热搜！实际效果：全队士气 {pressResult.moraleDelta >= 0 ? `+${pressResult.moraleDelta}` : pressResult.moraleDelta}，董事会信任 {pressResult.boardDelta >= 0 ? `+${pressResult.boardDelta}` : pressResult.boardDelta}，球迷满意度 {pressResult.fanDelta >= 0 ? `+${pressResult.fanDelta}` : pressResult.fanDelta}。
            </span>
          </div>
          <button onClick={() => setPressResult(null)} className="text-emerald-400 underline">
            关闭
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="panel rounded-2xl p-10 text-center text-sm text-muted">加载社媒动态流...</div>
      ) : tab === 'PRESS' ? (
        <div className="space-y-4">
          {activePress && activePress.status === 'PENDING' ? (
            <div className="panel space-y-5 rounded-2xl p-5">
              <div className="border-b border-[var(--border-subtle)] pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                  <Sparkles className="h-4 w-4" />
                  <span>LIVE 赛后新闻发布会现场</span>
                </div>
                <h2 className="mt-1 text-base font-bold">{activePress.matchSummary}</h2>
                <p className="text-xs text-muted">你的表态将直接影响全队士气、董事会信任度与球迷满意度，并实时生成社媒头条。</p>
              </div>

              {activePress.questionsJson.map((q, idx) => (
                <div key={q.id} className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded bg-sky-600/20 px-2 py-0.5 font-bold text-sky-400">
                      提问 {idx + 1} · {q.outlet}
                    </span>
                    <span className="text-muted">记者：{q.journalist}</span>
                  </div>
                  <p className="text-sm font-semibold leading-relaxed">「{q.question}」</p>

                  <div className="grid grid-cols-1 gap-2">
                    {q.options.map((opt) => {
                      const picked = answers[q.id] === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                          className={`rounded-xl border p-3 text-left transition-all ${
                            picked
                              ? 'border-emerald-500 bg-emerald-600/20'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-slate-500'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-xs font-bold text-emerald-400">{opt.toneLabel}</span>
                            <span className="text-[10px] text-muted">
                              士气 {opt.moraleDelta >= 0 ? `+${opt.moraleDelta}` : opt.moraleDelta} · 球迷 {opt.fanDelta >= 0 ? `+${opt.fanDelta}` : opt.fanDelta}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed">{opt.text}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <button
                disabled={
                  pressMut.isPending ||
                  Object.keys(answers).length < activePress.questionsJson.length
                }
                onClick={() => pressMut.mutate({ pressId: activePress.id, ans: answers })}
                className="min-h-[46px] w-full rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                {pressMut.isPending ? '正在发布采访内容...' : '结束发布会并发布头条'}
              </button>
            </div>
          ) : (
            <div className="panel rounded-2xl p-10 text-center">
              <Mic className="mx-auto mb-3 h-10 w-10 text-muted" />
              <div className="text-sm font-bold">当前没有待出席的赛后新闻发布会</div>
              <p className="mt-1 text-xs text-muted">
                完成一场 2D 比赛后，BBC、天空体育与 The Athletic 记者将第一时间在赛后发布会向你提问。
              </p>
            </div>
          )}
        </div>
      ) : (
        /* FC26/27-Style Social Media Feed */
        <div className="space-y-3.5">
          {(data?.posts ?? []).map((post) => {
            const av = post.authorAvatar;
            const mc = post.mediaCardJson as Record<string, unknown> | null | undefined;
            return (
              <article key={post.id} className="panel rounded-2xl p-4">
                {/* Author Header */}
                <div className="flex items-start gap-3">
                  {post.authorType === 'PLAYER' ? (
                    <PlayerKitAvatar
                      name={post.authorName}
                      shirtNumber={av?.shirtNumber}
                      primaryColor={av?.primaryColor}
                      secondaryColor={av?.secondaryColor}
                      size="sm"
                    />
                  ) : (
                    <ClubCrest
                      tla={av?.tla || 'EPL'}
                      primaryColor={av?.primaryColor || '#10b981'}
                      secondaryColor={av?.secondaryColor || '#ffffff'}
                      size={40}
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold">{post.authorName}</span>
                      {av?.verified && <BadgeCheck className="h-4 w-4 text-sky-400" />}
                      <span className="text-xs text-muted">{post.authorHandle}</span>
                      <span className="text-[11px] text-muted">
                        · {new Date(post.gameDate).toLocaleDateString('zh-CN')}
                      </span>
                    </div>

                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{post.content}</p>

                    {/* Rich Broadcast Media Card */}
                    {mc && mc.type === 'MATCH_SCORE' && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-emerald-500/30 bg-gradient-to-br from-slate-900 via-[#0d1929] to-slate-950 p-4">
                        <div className="mb-2 text-center text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                          PREMIER LEAGUE · 第 {String(mc.matchday)} 轮终场战报
                        </div>
                        <div className="flex items-center justify-around gap-2">
                          <div className="flex flex-col items-center gap-1">
                            <ClubCrest tla={String(mc.homeTla)} primaryColor={String(mc.homeColor)} size={46} />
                            <span className="text-xs font-bold">{String(mc.homeName)}</span>
                          </div>
                          <div className="text-center">
                            <div className="font-mono text-2xl font-black tracking-wider">
                              {String(mc.homeGoals)} - {String(mc.awayGoals)}
                            </div>
                            <div className="mt-1 text-[11px] text-muted">
                              xG {String(mc.homeXg)} : {String(mc.awayXg)}
                            </div>
                          </div>
                          <div className="flex flex-col items-center gap-1">
                            <ClubCrest tla={String(mc.awayTla)} primaryColor={String(mc.awayColor)} size={46} />
                            <span className="text-xs font-bold">{String(mc.awayName)}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {mc && mc.type === 'PLAYER_MOTM' && (
                      <div
                        className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-400/30 p-3.5"
                        style={{
                          background: `linear-gradient(135deg, ${String(mc.primaryColor || '#10b981')}35, #090f1d 70%)`,
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <PlayerKitAvatar
                            name={String(mc.playerName)}
                            shirtNumber={Number(mc.shirtNumber)}
                            primaryPos={String(mc.position)}
                            primaryColor={String(mc.primaryColor)}
                            ovr={86}
                            size="md"
                          />
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                              MATCHDAY SPOTLIGHT
                            </div>
                            <div className="text-sm font-bold">{String(mc.playerName)}</div>
                            <div className="text-xs text-muted">
                              进球 {String(mc.goals)} · 助攻 {String(mc.assists)} · 射门 {String(mc.shots)}
                            </div>
                          </div>
                        </div>
                        <div className="rounded-xl bg-amber-400 px-3 py-1.5 text-center text-slate-950">
                          <div className="text-[9px] font-bold">赛后评分</div>
                          <div className="font-mono text-lg font-black">{Number(mc.rating).toFixed(1)}</div>
                        </div>
                      </div>
                    )}

                    {mc && mc.type === 'PRESS_QUOTE' && (
                      <div className="mt-3 rounded-xl border-l-4 border-amber-400 bg-slate-900/90 p-3.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                          {String(mc.matchSummary)} · 赛后专访
                        </div>
                        <div className="mt-1 text-sm font-bold italic text-white">{String(mc.quote)}</div>
                        <div className="mt-1 text-xs text-muted">
                          —— {String(mc.managerName)} ({String(mc.clubName)} 主教练)
                        </div>
                      </div>
                    )}

                    {/* Actions Row */}
                    <div className="mt-3 flex items-center gap-5 text-xs text-muted">
                      <button
                        onClick={() => likeMut.mutate(post.id)}
                        className={`flex min-h-[36px] items-center gap-1.5 transition-colors ${
                          post.userLiked ? 'font-bold text-rose-400' : 'hover:text-rose-400'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${post.userLiked ? 'fill-current' : ''}`} />
                        <span>{formatCount(post.likesCount)}</span>
                      </button>
                      <button
                        onClick={() => setReplyOpenId((cur) => (cur === post.id ? null : post.id))}
                        className="flex min-h-[36px] items-center gap-1.5 hover:text-emerald-400"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>{post.comments.length} 互动</span>
                      </button>
                      <div className="flex items-center gap-1.5">
                        <Repeat2 className="h-4 w-4" />
                        <span>{formatCount(post.repostsCount)}</span>
                      </div>
                    </div>

                    {/* Manager Public Reply Box */}
                    {replyOpenId === post.id && (
                      <div className="mt-2.5 flex gap-2">
                        <input
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="以主教练身份公开评论互动（鼓励球员可提升士气）..."
                          className="min-h-[40px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs outline-none focus:border-emerald-500"
                        />
                        <button
                          disabled={!replyText.trim() || replyMut.isPending}
                          onClick={() => replyMut.mutate({ postId: post.id, content: replyText.trim() })}
                          className="flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>发送</span>
                        </button>
                      </div>
                    )}

                    {/* Comments Thread (Teammates / Fans / Manager) */}
                    {post.comments.length > 0 && (
                      <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                        {post.comments.map((c) => (
                          <div key={c.id} className="panel-elevated rounded-xl px-3 py-2 text-xs">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`font-bold ${
                                  c.authorType === 'MANAGER'
                                    ? 'text-emerald-400'
                                    : c.authorType === 'PLAYER'
                                    ? 'text-sky-300'
                                    : ''
                                }`}
                              >
                                {c.authorName}
                              </span>
                              <span className="text-[11px] text-muted">{c.authorHandle}</span>
                            </div>
                            <p className="mt-0.5 text-muted">{c.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
