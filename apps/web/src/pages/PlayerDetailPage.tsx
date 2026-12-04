import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ShieldCheck, Activity, FileText, ArrowUpCircle } from 'lucide-react';
import { apiFetch } from '../services/api';
import { caToOvr, PlayerKitAvatar } from '../components/visuals/PlayerAvatar';

interface PlayerDetailResp {
  player: {
    id: string;
    name: string;
    nameZh: string | null;
    age: number;
    nationality: string;
    primaryPos: string;
    secondaryPos: string[];
    preferredFoot: string;
    shirtNumber: number | null;
    squadUnit: string;
    marketValueEur: number;
    currentAbility: number;
    gameClub: { nameZh: string; tla: string; primaryColor: string } | null;
    realPlayer: { provider: { code: string; name: string; isLive: boolean } } | null;
    attributes: Record<string, number | string | null> | null;
    condition: { fitness: number; sharpness: number; fatigue: number; morale: number; formLast5: number[] } | null;
    contracts: Array<{ version: number; wageWeeklyEur: number; squadRole: string; expiresAt: string; isActive: boolean }>;
    matchStats: Array<{
      id: string;
      minutesPlayed: number;
      goals: number;
      assists: number;
      rating: number;
      xg: number;
      match: { fixture: { matchday: number; homeClub: { tla: string }; awayClub: { tla: string } } };
    }>;
  };
}

const TECH_ATTRS: Array<[string, string]> = [
  ['passing', '传球'], ['finishing', '射门'], ['dribbling', '盘带'], ['firstTouch', '停球'],
  ['crossing', '传中'], ['heading', '头球'], ['tackling', '抢断'], ['marking', '盯人'],
  ['technique', '技术'], ['freeKick', '任意球'], ['corners', '角球'], ['penalty', '点球'],
];

const MENTAL_ATTRS: Array<[string, string]> = [
  ['decisions', '决断'], ['anticipation', '预判'], ['vision', '视野'], ['composure', '镇定'],
  ['concentration', '集中'], ['teamwork', '团队合作'], ['leadership', '领导力'], ['determination', '意志力'],
  ['workRate', '拼搏'], ['aggression', '侵略性'], ['positioning', '位置感'],
];

const PHYS_ATTRS: Array<[string, string]> = [
  ['pace', '速度'], ['acceleration', '加速度'], ['stamina', '耐力'], ['strength', '力量'],
  ['balance', '平衡'], ['agility', '灵活'], ['jumping', '弹跳'], ['naturalFitness', '自然体能'],
];

const GK_ATTRS: Array<[string, string]> = [
  ['gkReflexes', '反应'], ['gkHandling', '手控球'], ['gkOneOnOnes', '一对一'], ['gkRushingOut', '出击'],
  ['gkAerialReach', '制空'], ['gkPositioning', '站位'], ['gkKicking', '开球'], ['gkThrowing', '手抛球'],
];

function attrClass(val: number) {
  if (val >= 16) return 'attr-elite';
  if (val >= 13) return 'attr-good';
  if (val >= 9) return 'attr-avg';
  return 'attr-low';
}

export function PlayerDetailPage() {
  const { saveId, playerId } = useParams<{ saveId: string; playerId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['player', saveId, playerId],
    queryFn: () => apiFetch<PlayerDetailResp>(`/api/saves/${saveId}/players/${playerId}`),
    enabled: Boolean(saveId && playerId),
  });

  const renewMut = useMutation({
    mutationFn: (wage: number) =>
      apiFetch(`/api/saves/${saveId}/players/${playerId}/renew`, {
        method: 'POST',
        body: JSON.stringify({ newWageWeeklyEur: wage, years: 4, squadRole: 'REGULAR_STARTER' }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['player', saveId, playerId] });
      alert('续约完成，新版本合同已生效！');
    },
  });

  const unitMut = useMutation({
    mutationFn: (squadUnit: 'FIRST_TEAM' | 'U21' | 'U18') =>
      apiFetch(`/api/saves/${saveId}/players/${playerId}/unit`, {
        method: 'POST',
        body: JSON.stringify({ squadUnit }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['player', saveId, playerId] });
      qc.invalidateQueries({ queryKey: ['squad', saveId] });
    },
  });

  if (isLoading || !data) {
    return <div className="py-12 text-center text-sm text-muted">加载球员档案...</div>;
  }

  const p = data.player;
  const attrs = p.attributes ?? {};
  const activeContract = p.contracts.find((c) => c.isActive) ?? p.contracts[0];

  const renderAttrGroup = (title: string, list: Array<[string, string]>) => (
    <div className="panel rounded-2xl p-4">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">{title}</h3>
      <div className="space-y-1.5">
        {list.map(([k, label]) => {
          const val = Number(attrs[k] ?? 10);
          return (
            <div key={k} className="flex items-center justify-between text-xs">
              <span className="text-muted">{label}</span>
              <span className={`font-mono tabular-nums ${attrClass(val)}`}>{val}</span>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <button
        onClick={() => navigate(-1)}
        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2 text-xs text-muted hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
      >
        <ChevronLeft className="h-4 w-4" />
        <span>返回上一页</span>
      </button>

      {/* Player Broadcast Card Header */}
      <div
        className="panel flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
        style={{
          background: `linear-gradient(125deg, ${p.gameClub?.primaryColor || '#10b981'}35 0%, rgba(13,20,34,0.96) 55%)`,
        }}
      >
        <div className="flex items-center gap-4">
          <PlayerKitAvatar
            name={p.nameZh || p.name}
            shirtNumber={p.shirtNumber}
            primaryPos={p.primaryPos}
            primaryColor={p.gameClub?.primaryColor || '#10b981'}
            ovr={caToOvr(p.currentAbility)}
            size="lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold">{p.nameZh || p.name}</h1>
              <span className="rounded bg-emerald-600/20 px-2 py-0.5 font-mono text-xs font-bold text-emerald-400">
                {p.primaryPos}
              </span>
              {p.secondaryPos.map((sp) => (
                <span key={sp} className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[11px] text-muted">
                  {sp}
                </span>
              ))}
            </div>
            <div className="mt-0.5 text-xs text-muted">
              {p.name} · {p.age}岁 · {p.nationality} · 惯用脚：{p.preferredFoot === 'left' ? '左脚' : p.preferredFoot === 'both' ? '双足' : '右脚'} · {p.gameClub?.nameZh}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="panel-elevated rounded-xl px-3 py-2">
            <div className="text-[11px] text-muted">身价</div>
            <div className="text-sm font-bold text-emerald-400">€{(p.marketValueEur / 1_000_000).toFixed(1)}M</div>
          </div>
          <div className="panel-elevated rounded-xl px-3 py-2">
            <div className="text-[11px] text-muted">周薪</div>
            <div className="text-sm font-bold">€{Math.round((activeContract?.wageWeeklyEur ?? 0) / 1000)}k</div>
          </div>
          <div className="panel-elevated rounded-xl px-3 py-2">
            <div className="text-[11px] text-muted">体能/士气</div>
            <div className="text-sm font-bold">{p.condition?.fitness ?? 90}% / {p.condition?.morale ?? 75}%</div>
          </div>
        </div>
      </div>

      {/* 1-20 Attributes Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {p.primaryPos === 'GK' ? renderAttrGroup('守门员属性 (1-20)', GK_ATTRS) : renderAttrGroup('技术属性 (1-20)', TECH_ATTRS)}
        {renderAttrGroup('精神属性 (1-20)', MENTAL_ATTRS)}
        {renderAttrGroup('身体属性 (1-20)', PHYS_ATTRS)}
      </div>

      {/* Provenance & Contract */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="panel rounded-2xl p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-muted">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>能力建模溯源</span>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            {String(attrs.estimationNote ?? '基于位置与真实能力模型估算')}
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
            <span>模型版本：{String(attrs.modelVersion ?? 'attr-v1')}</span>
            <span>置信度：{Math.round(Number(attrs.confidence ?? 0.75) * 100)}%</span>
            <span>数据源：{p.realPlayer?.provider.code ?? 'local-snapshot'}</span>
          </div>
        </div>

        <div className="panel rounded-2xl p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-muted">
            <FileText className="h-4 w-4 text-sky-400" />
            <span>合同信息</span>
          </div>
          {activeContract ? (
            <div className="space-y-2 text-xs">
              <div>周薪：€{activeContract.wageWeeklyEur.toLocaleString()}（合同版本 v{activeContract.version}）</div>
              <div>队内定位：{activeContract.squadRole} · 所属梯队：{p.squadUnit}</div>
              <div>合同到期：{new Date(activeContract.expiresAt).toLocaleDateString('zh-CN')}</div>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  onClick={() => renewMut.mutate(Math.round(activeContract.wageWeeklyEur * 1.15))}
                  disabled={renewMut.isPending}
                  className="min-h-[38px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white"
                >
                  {renewMut.isPending ? '续约中...' : '续约 4 年 (+15% 薪资)'}
                </button>
                {p.squadUnit !== 'FIRST_TEAM' && (
                  <button
                    onClick={() => unitMut.mutate('FIRST_TEAM')}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                    <span>提拔至一线队</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-muted">暂无合同记录</div>
          )}
        </div>
      </div>

      {/* Recent Matches */}
      {p.matchStats.length > 0 && (
        <div className="panel rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-muted">
            <Activity className="h-4 w-4 text-amber-400" />
            <span>近期比赛记录</span>
          </div>
          <div className="space-y-1.5">
            {p.matchStats.map((ms) => (
              <div key={ms.id} className="panel-elevated flex items-center justify-between rounded-lg px-3 py-2 text-xs">
                <span>
                  第 {ms.match.fixture.matchday} 轮 {ms.match.fixture.homeClub.tla} vs {ms.match.fixture.awayClub.tla}
                </span>
                <div className="flex items-center gap-3 tabular-nums">
                  <span>{ms.minutesPlayed}&apos;</span>
                  <span>球 {ms.goals} / 助 {ms.assists}</span>
                  <span className="font-bold text-emerald-400">{ms.rating.toFixed(1)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
