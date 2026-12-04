import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Dumbbell, ShieldAlert, Check } from 'lucide-react';
import { apiFetch } from '../services/api';

interface TrainingPlanResp {
  plan: {
    id: string;
    intensity: 'LIGHT' | 'NORMAL' | 'HEAVY';
    focus: 'TACTICAL' | 'PHYSICAL' | 'TECHNICAL' | 'SET_PIECES';
  };
}

export function TrainingPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['training', saveId],
    queryFn: () => apiFetch<TrainingPlanResp>(`/api/saves/${saveId}/training`),
    enabled: Boolean(saveId),
  });

  const updateMut = useMutation({
    mutationFn: (payload: { intensity: TrainingPlanResp['plan']['intensity']; focus: TrainingPlanResp['plan']['focus'] }) =>
      apiFetch<TrainingPlanResp>(`/api/saves/${saveId}/training`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training', saveId] }),
  });

  if (isLoading || !data) {
    return <div className="py-12 text-center text-sm text-muted">加载训练计划...</div>;
  }

  const { intensity, focus } = data.plan;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">球队训练与体能负荷</h1>
          <p className="text-xs text-muted">训练计划已持久化至存档，每个比赛周推进时自动结算球员成长、战术熟悉度、疲劳与伤病风险</p>
        </div>
        {updateMut.isSuccess && (
          <span className="flex items-center gap-1 text-xs text-emerald-400">
            <Check className="h-3.5 w-3.5" /> 已保存
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="panel space-y-3 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Dumbbell className="h-4 w-4 text-emerald-400" />
            <span>本周训练强度</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['LIGHT', '恢复轻度'],
                ['NORMAL', '标准均衡'],
                ['HEAVY', '高强度冲刺'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => updateMut.mutate({ intensity: k, focus })}
                className={`min-h-[44px] rounded-xl text-xs font-semibold ${
                  intensity === k ? 'bg-emerald-600 text-white' : 'panel-elevated text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {intensity === 'HEAVY' && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-500/15 p-2.5 text-xs text-amber-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>高强度训练会加快年轻球员成长，但会显著提升肌肉疲劳与训练伤病概率。</span>
            </div>
          )}
        </div>

        <div className="panel space-y-3 rounded-2xl p-4">
          <div className="text-sm font-bold">本周专项重点</div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['TACTICAL', '战术演练（提升熟悉度）'],
                ['PHYSICAL', '体能与压迫耐力'],
                ['TECHNICAL', '传控与射门技术'],
                ['SET_PIECES', '角球与定位球攻防'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => updateMut.mutate({ intensity, focus: k })}
                className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold ${
                  focus === k ? 'bg-sky-600 text-white' : 'panel-elevated text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
