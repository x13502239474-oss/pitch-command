import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Building2, Wallet, Users } from 'lucide-react';
import { apiFetch } from '../services/api';

interface ClubResp {
  club: {
    name: string;
    nameZh: string;
    stadiumName: string;
    stadiumCapacity: number;
    reputation: number;
    boardConfidence: number;
    fanSatisfaction: number;
    trainingFacility: number;
    youthFacility: number;
    boardObjective: string;
    finances: {
      balanceEur: number;
      transferBudgetEur: number;
      wageBudgetWeeklyEur: number;
      currentWageWeeklyEur: number;
      sponsorIncomeAnnualEur: number;
    };
    staff: Array<{ id: string; name: string; role: string }>;
  };
}

export function ClubPage() {
  const { saveId } = useParams<{ saveId: string }>();
  const { data, isLoading } = useQuery({
    queryKey: ['club', saveId],
    queryFn: () => apiFetch<ClubResp>(`/api/saves/${saveId}/club`),
    enabled: Boolean(saveId),
  });

  if (isLoading || !data?.club) {
    return <div className="py-12 text-center text-sm text-muted">加载俱乐部概况...</div>;
  }

  const c = data.club;
  const f = c.finances;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-lg font-bold">俱乐部概况与财务</h1>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="panel space-y-2.5 rounded-2xl p-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span>{c.nameZh} ({c.name})</span>
          </div>
          <div className="flex justify-between"><span className="text-muted">主场</span><span>{c.stadiumName} ({c.stadiumCapacity.toLocaleString()} 人)</span></div>
          <div className="flex justify-between"><span className="text-muted">俱乐部声望</span><span>{c.reputation} / 100</span></div>
          <div className="flex justify-between"><span className="text-muted">训练设施等级</span><span>{c.trainingFacility} / 20</span></div>
          <div className="flex justify-between"><span className="text-muted">青训设施等级</span><span>{c.youthFacility} / 20</span></div>
          <div className="flex justify-between"><span className="text-muted">董事会目标</span><span className="text-right">{c.boardObjective}</span></div>
        </div>

        <div className="panel space-y-2.5 rounded-2xl p-4 text-xs tabular-nums">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Wallet className="h-4 w-4 text-amber-400" />
            <span>财务与预算</span>
          </div>
          <div className="flex justify-between"><span className="text-muted">俱乐部现金结余</span><span className="font-bold text-emerald-400">€{(f.balanceEur / 1_000_000).toFixed(1)}M</span></div>
          <div className="flex justify-between"><span className="text-muted">转会预算</span><span className="font-bold">€{(f.transferBudgetEur / 1_000_000).toFixed(1)}M</span></div>
          <div className="flex justify-between"><span className="text-muted">周薪预算</span><span>€{Math.round(f.wageBudgetWeeklyEur / 1000)}k / 周</span></div>
          <div className="flex justify-between"><span className="text-muted">当前实际周薪支出</span><span>€{Math.round(f.currentWageWeeklyEur / 1000)}k / 周</span></div>
          <div className="flex justify-between"><span className="text-muted">年度赞助收入</span><span>€{(f.sponsorIncomeAnnualEur / 1_000_000).toFixed(1)}M / 年</span></div>
        </div>
      </div>

      <div className="panel rounded-2xl p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold">
          <Users className="h-4 w-4 text-sky-400" />
          <span>教练组与职员 ({c.staff.length})</span>
        </div>
        <div className="space-y-2 text-xs">
          {c.staff.map((s) => (
            <div key={s.id} className="panel-elevated flex items-center justify-between rounded-lg px-3 py-2">
              <span className="font-semibold">{s.name}</span>
              <span className="text-muted">{s.role}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
