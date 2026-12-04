import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  DUTY_LABELS_ZH,
  FORMATION_TEMPLATES,
  ROLE_LABELS_ZH,
  type Mentality,
  type PlayerDuty,
  type PlayerRoleCode,
  type PressingTrigger,
  type TacticConfig,
  type TacticalEffectivenessReport,
  type WingStrategy,
} from '@pitch-command/shared';
import { apiFetch } from '../services/api';
import { useAppStore } from '../stores/appStore';

interface TacticRow {
  id: string;
  slotIndex: number;
  name: string;
  isActive: boolean;
  config: TacticConfig;
  effectiveness: TacticalEffectivenessReport;
}

interface SquadPlayerLite {
  id: string;
  name: string;
  nameZh: string | null;
  primaryPos: string;
  shirtNumber: number | null;
  currentAbility: number;
}

const MENTALITIES: Array<[Mentality, string]> = [
  ['VERY_DEFENSIVE', '全力防守'],
  ['DEFENSIVE', '稳守反击'],
  ['CAUTIOUS', '谨慎'],
  ['BALANCED', '均衡'],
  ['POSITIVE', '积极'],
  ['ATTACKING', '进攻'],
  ['VERY_ATTACKING', '全力进攻'],
];

const PRESSING_TRIGGERS: Array<[PressingTrigger, string]> = [
  ['LOW_BLOCK', '低位落位'],
  ['MID_BLOCK', '中位拦截'],
  ['HIGH_PRESS', '高位压迫'],
  ['GEGENPRESS', '全员反抢'],
];

const WING_STRATEGIES: Array<[WingStrategy, string]> = [
  ['MIXED', '混合推进'],
  ['OVERLAP', '边路套上'],
  ['UNDERLAP', '肋部内插'],
  ['CENTRAL', '中路渗透'],
];

const ROLES_LIST = Object.keys(ROLE_LABELS_ZH) as PlayerRoleCode[];
const DUTIES_LIST: PlayerDuty[] = ['DEFEND', 'SUPPORT', 'ATTACK'];

export function TacticsPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const qc = useQueryClient();
  const { tacticDraft, setTacticDraft } = useAppStore();

  const [phaseView, setPhaseView] = useState<'IN' | 'OUT'>('IN');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(10);
  const [savedNotice, setSavedNotice] = useState(false);

  const tacticsQuery = useQuery({
    queryKey: ['tactics', saveId],
    queryFn: () => apiFetch<{ tactics: TacticRow[] }>(`/api/saves/${saveId}/tactics`),
    enabled: Boolean(saveId),
  });

  const squadQuery = useQuery({
    queryKey: ['squad-all', saveId],
    queryFn: () => apiFetch<{ players: SquadPlayerLite[] }>(`/api/saves/${saveId}/squad?unit=ALL`),
    enabled: Boolean(saveId),
  });

  const activeServerTactic = tacticsQuery.data?.tactics.find((t) => t.isActive) ?? tacticsQuery.data?.tactics[0];
  const draft: TacticConfig | null = (saveId && tacticDraft[saveId]) || activeServerTactic?.config || null;

  useEffect(() => {
    if (saveId && activeServerTactic && !tacticDraft[saveId]) {
      setTacticDraft(saveId, structuredClone(activeServerTactic.config));
    }
  }, [saveId, activeServerTactic, tacticDraft, setTacticDraft]);

  const playerMap = useMemo(
    () => new Map((squadQuery.data?.players ?? []).map((p) => [p.id, p])),
    [squadQuery.data]
  );

  const saveMut = useMutation({
    mutationFn: (cfg: TacticConfig) =>
      apiFetch<{ effectiveness: TacticalEffectivenessReport }>(`/api/saves/${saveId}/tactics`, {
        method: 'PUT',
        body: JSON.stringify({ config: cfg, activate: true }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tactics', saveId] });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    },
  });

  if (!draft || !saveId) {
    return <div className="py-12 text-center text-sm text-muted">正在加载战术板...</div>;
  }

  function updateDraft(updater: (prev: TacticConfig) => TacticConfig) {
    if (!saveId || !draft) return;
    setTacticDraft(saveId, updater(structuredClone(draft)));
  }

  function applyFormation(key: string) {
    const tpl = FORMATION_TEMPLATES[key];
    if (!tpl) return;
    updateDraft((prev) => {
      const nextStarters = prev.starters.map((s, idx) => {
        const t = tpl.slots[idx];
        return {
          ...s,
          position: t.position,
          role: t.role,
          duty: t.duty,
          inPosX: phaseView === 'IN' ? t.inPosX : s.inPosX,
          inPosY: phaseView === 'IN' ? t.inPosY : s.inPosY,
          outPosX: phaseView === 'OUT' ? t.outPosX : s.outPosX,
          outPosY: phaseView === 'OUT' ? t.outPosY : s.outPosY,
        };
      });
      return {
        ...prev,
        formationKey: key,
        inPossessionKey: phaseView === 'IN' ? key : prev.inPossessionKey,
        outPossessionKey: phaseView === 'OUT' ? key : prev.outPossessionKey,
        starters: nextStarters,
      };
    });
  }

  function handlePitchTap(e: React.MouseEvent<HTMLDivElement>) {
    if (selectedSlotIdx === 0) return; // GK stays near goal
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / rect.width;
    const clickY = (e.clientY - rect.top) / rect.height;
    // Vertical pitch: top = opponent goal (posX=1), bottom = own goal (posX=0)
    const normX = Math.max(0.12, Math.min(0.92, 1 - clickY));
    const normY = Math.max(0.08, Math.min(0.92, clickX));

    updateDraft((prev) => {
      const slot = prev.starters[selectedSlotIdx];
      if (!slot) return prev;
      if (phaseView === 'IN') {
        slot.inPosX = Number(normX.toFixed(2));
        slot.inPosY = Number(normY.toFixed(2));
      } else {
        slot.outPosX = Number(normX.toFixed(2));
        slot.outPosY = Number(normY.toFixed(2));
      }
      return prev;
    });
  }

  const selectedSlot = draft.starters[selectedSlotIdx];
  const effectiveness = saveMut.data?.effectiveness ?? activeServerTactic?.effectiveness;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">战术板与阵型配置</h1>
          <p className="text-xs text-muted">
            控球阵型：{draft.inPossessionKey} · 无球阵型：{draft.outPossessionKey}（切换页面自动保留草稿）
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => activeServerTactic && setTacticDraft(saveId, structuredClone(activeServerTactic.config))}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 text-xs text-muted hover:bg-[var(--bg-elevated)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重置</span>
          </button>
          <button
            onClick={() => saveMut.mutate(draft)}
            disabled={saveMut.isPending}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saveMut.isPending ? '保存中...' : savedNotice ? '已保存生效' : '保存战术'}</span>
          </button>
        </div>
      </div>

      {/* Main Split Grid: Pitch Left, Controls Right */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Interactive Touch Pitch */}
        <div className="panel flex flex-col gap-3 rounded-2xl p-4 lg:col-span-6">
          {/* In vs Out of Possession Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-elevated)] p-1">
            <button
              onClick={() => setPhaseView('IN')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                phaseView === 'IN' ? 'bg-emerald-600 text-white' : 'text-muted'
              }`}
            >
              控球阶段站位 ({draft.inPossessionKey})
            </button>
            <button
              onClick={() => setPhaseView('OUT')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                phaseView === 'OUT' ? 'bg-sky-600 text-white' : 'text-muted'
              }`}
            >
              无球防守站位 ({draft.outPossessionKey})
            </button>
          </div>

          {/* Formation Presets */}
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(FORMATION_TEMPLATES).map((k) => (
              <button
                key={k}
                onClick={() => applyFormation(k)}
                className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold ${
                  (phaseView === 'IN' ? draft.inPossessionKey : draft.outPossessionKey) === k
                    ? 'bg-emerald-600/25 text-emerald-400 ring-1 ring-emerald-500'
                    : 'panel-elevated text-muted'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          {/* Vertical Tactical Pitch (Touch-friendly) */}
          <div
            onClick={handlePitchTap}
            className="relative mx-auto aspect-[3/4] w-full max-w-[440px] cursor-crosshair overflow-hidden rounded-xl border-2 border-emerald-400/40 bg-emerald-950"
          >
            {/* Pitch Markings */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/30" />
            <div className="pointer-events-none absolute top-1/2 left-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30" />
            <div className="pointer-events-none absolute top-0 left-1/2 h-14 w-44 -translate-x-1/2 border-x border-b border-white/30" />
            <div className="pointer-events-none absolute bottom-0 left-1/2 h-14 w-44 -translate-x-1/2 border-x border-t border-white/30" />

            {draft.starters.map((slot, idx) => {
              const x = phaseView === 'IN' ? slot.inPosX : slot.outPosX;
              const y = phaseView === 'IN' ? slot.inPosY : slot.outPosY;
              const p = slot.playerId ? playerMap.get(slot.playerId) : null;
              const isSelected = selectedSlotIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSlotIdx(idx);
                  }}
                  style={{
                    left: `${y * 100}%`,
                    top: `${(1 - x) * 100}%`,
                  }}
                  className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-all ${
                    isSelected ? 'z-20 scale-110' : 'z-10'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-bold shadow ${
                      isSelected
                        ? 'border-yellow-300 bg-emerald-500 text-slate-950'
                        : phaseView === 'IN'
                        ? 'border-white bg-emerald-700 text-white'
                        : 'border-white bg-sky-700 text-white'
                    }`}
                  >
                    {p?.shirtNumber ?? slot.position}
                  </div>
                  <span className="mt-0.5 max-w-[68px] truncate rounded bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                    {p?.nameZh || p?.name || slot.position}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="text-center text-[11px] text-muted">
            点击球员选中后，可直接点击球场任意位置微调该阶段站位
          </div>
        </div>

        {/* Right Column: Selected Player Role + Team Instructions + Effectiveness */}
        <div className="space-y-4 lg:col-span-6">
          {/* Selected Slot Role & Player Assignment */}
          {selectedSlot && (
            <div className="panel space-y-3 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">
                  选中位置：{selectedSlot.position} (#{selectedSlotIdx + 1})
                </span>
                <span className="text-xs text-emerald-400">
                  {ROLE_LABELS_ZH[selectedSlot.role]} · {DUTY_LABELS_ZH[selectedSlot.duty]}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] text-muted">首发球员</label>
                  <select
                    value={selectedSlot.playerId ?? ''}
                    onChange={(e) => {
                      const newId = e.target.value || null;
                      updateDraft((prev) => {
                        // Swap if already in starters
                        const existingIdx = prev.starters.findIndex((s) => s.playerId === newId);
                        if (existingIdx !== -1 && existingIdx !== selectedSlotIdx) {
                          prev.starters[existingIdx].playerId = prev.starters[selectedSlotIdx].playerId;
                        }
                        prev.starters[selectedSlotIdx].playerId = newId;
                        return prev;
                      });
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
                  >
                    {(squadQuery.data?.players ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.primaryPos}] {p.nameZh || p.name} (#{p.shirtNumber ?? '-'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-muted">球员角色</label>
                  <select
                    value={selectedSlot.role}
                    onChange={(e) =>
                      updateDraft((prev) => {
                        prev.starters[selectedSlotIdx].role = e.target.value as PlayerRoleCode;
                        return prev;
                      })
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
                  >
                    {ROLES_LIST.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS_ZH[r]} ({r})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-muted">职责</label>
                  <select
                    value={selectedSlot.duty}
                    onChange={(e) =>
                      updateDraft((prev) => {
                        prev.starters[selectedSlotIdx].duty = e.target.value as PlayerDuty;
                        return prev;
                      })
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
                  >
                    {DUTIES_LIST.map((d) => (
                      <option key={d} value={d}>
                        {DUTY_LABELS_ZH[d]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Individual Instructions */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(
                  [
                    ['shootMoreOften', '多尝试射门'],
                    ['dribbleMore', '多带球突破'],
                    ['holdPosition', '坚守位置'],
                    ['tackleHarder', '凶狠铲抢'],
                  ] as const
                ).map(([key, label]) => {
                  const active = Boolean(selectedSlot.instructions?.[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => {
                          const cur = prev.starters[selectedSlotIdx].instructions ?? {};
                          prev.starters[selectedSlotIdx].instructions = { ...cur, [key]: !cur[key] };
                          return prev;
                        })
                      }
                      className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-medium ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'panel-elevated text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Team Tactical Instructions */}
          <div className="panel space-y-3 rounded-2xl p-4">
            <h2 className="text-sm font-bold">球队整体战术指令</h2>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-muted">比赛心态</label>
                <select
                  value={draft.mentality}
                  onChange={(e) => updateDraft((p) => ({ ...p, mentality: e.target.value as Mentality }))}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
                >
                  {MENTALITIES.map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted">逼抢触发</label>
                <select
                  value={draft.pressingTrigger}
                  onChange={(e) => updateDraft((p) => ({ ...p, pressingTrigger: e.target.value as PressingTrigger }))}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
                >
                  {PRESSING_TRIGGERS.map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted">边路策略</label>
                <select
                  value={draft.wingStrategy}
                  onChange={(e) => updateDraft((p) => ({ ...p, wingStrategy: e.target.value as WingStrategy }))}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 text-xs"
                >
                  {WING_STRATEGIES.map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            {(
              [
                ['pressingIntensity', '压迫强度', draft.pressingIntensity],
                ['defensiveLine', '防线高度', draft.defensiveLine],
                ['tempo', '比赛节奏', draft.tempo],
                ['passingDirectness', '传球直接度（短传 ← → 长传）', draft.passingDirectness],
                ['width', '球队宽度', draft.width],
              ] as const
            ).map(([field, label, val]) => (
              <div key={field}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-muted">{label}</span>
                  <span className="font-mono font-semibold tabular-nums">{val}</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  value={val}
                  onChange={(e) => updateDraft((p) => ({ ...p, [field]: Number(e.target.value) }))}
                  className="h-2 w-full accent-emerald-500"
                />
              </div>
            ))}
          </div>

          {/* Effectiveness & Complexity Report */}
          {effectiveness && (
            <div className="panel space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">战术执行有效性评估</h2>
                <span className="rounded-lg bg-emerald-600/20 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                  综合 {effectiveness.overallScore} / 100
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                <div className="panel-elevated rounded-lg py-1.5">
                  <div className="text-muted">复杂度</div>
                  <div className="font-bold">{effectiveness.complexityScore}</div>
                </div>
                <div className="panel-elevated rounded-lg py-1.5">
                  <div className="text-muted">熟悉度</div>
                  <div className="font-bold">{effectiveness.familiarityScore}</div>
                </div>
                <div className="panel-elevated rounded-lg py-1.5">
                  <div className="text-muted">位置适应</div>
                  <div className="font-bold">{effectiveness.positionalFitScore}%</div>
                </div>
                <div className="panel-elevated rounded-lg py-1.5">
                  <div className="text-muted">执行力</div>
                  <div className="font-bold">{effectiveness.executionCapacityScore}</div>
                </div>
              </div>
              {effectiveness.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg bg-amber-500/15 p-2 text-xs text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
              {effectiveness.strengths.map((s, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg bg-emerald-500/15 p-2 text-xs text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{s}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
