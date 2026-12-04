import { useState } from 'react';
import { Dumbbell, ShieldAlert } from 'lucide-react';

export function TrainingPage() {
  const [intensity, setIntensity] = useState<'LIGHT' | 'NORMAL' | 'HEAVY'>('NORMAL');
  const [focus, setFocus] = useState<'TACTICAL' | 'PHYSICAL' | 'TECHNICAL' | 'SET_PIECES'>('TACTICAL');

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-lg font-bold">球队训练与体能负荷</h1>
        <p className="text-xs text-muted">训练强度与战术熟悉度、疲劳及伤病风险直接挂钩（深度成长与康复系统将在阶段 5 扩展）</p>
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
                onClick={() => setIntensity(k)}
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
              <span>高强度训练会显著提升肌肉疲劳与比赛伤病风险，建议一周双赛期间切换为标准或恢复。</span>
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
                onClick={() => setFocus(k)}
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
