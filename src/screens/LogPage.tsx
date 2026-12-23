import { useState, useEffect, useMemo } from 'react';
import ManualMealForm from '../components/ManualMealForm';
import { getNutritionTargets, loggedFood, mealLabels } from '../lib/mealPlan';
import DailyMealReview from '../components/DailyMealReview';
import { getSaltTarget } from '../lib/saltTarget';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { ManualFood, MealLog, MealType } from '../types/database';
import { Calendar, TrendingUp, ChevronLeft, ChevronRight, Trash2, Loader2 } from 'lucide-react';

function formatDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseDate(s: string) {
  return new Date(s + 'T00:00:00');
}

interface NutrientProgressProps {
  label: string;
  amount: number | null;
  target: number | null;
  barColor: string;
  upperLimit?: boolean;
  partial?: boolean;
  wide?: boolean;
  unit?: string;
}

function NutrientProgress({ label, amount, target, barColor, upperLimit, partial, wide, unit = 'g' }: NutrientProgressProps) {
  const percent = amount !== null && target !== null && target > 0 ? Math.round(amount / target * 100) : null;
  const remaining = amount === null || target === null ? 0 : target - amount;
  const decimals = unit === 'kcal' ? 0 : 1;

  return (
    <div className={`rounded-xl bg-gray-50 p-3 ${wide ? 'col-span-full' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h4 className="text-xs font-semibold text-gray-800">{label}</h4>
        {percent !== null && !partial && <span className="text-xs text-gray-600">{percent}%</span>}
      </div>
      <div className="mt-1 text-sm font-semibold text-gray-900">
        {amount === null ? '未登録' : `${amount.toFixed(decimals)} ${unit}`}
        {target !== null && (
          <span className="font-normal text-gray-600">
            {upperLimit ? ` / ${target} ${unit}未満（目標）` : ` / ${target} ${unit}`}
          </span>
        )}
      </div>
      {partial && amount !== null && <p className="text-xs text-gray-600">登録済み分</p>}
      {percent !== null && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200"
          role="progressbar"
          aria-label={label}
          aria-valuenow={Math.min(100, percent)}
          aria-valuetext={`目安の ${percent}%${partial ? '（登録済み分）' : ''}`}
        >
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
      )}
      {amount !== null && target !== null && target > 0 && !partial && (
        <p className="mt-1 text-xs text-gray-600">
          {upperLimit && remaining === 0 && '目標量に達しました'}
          {remaining < 0 && `${(-remaining).toFixed(decimals)} ${unit} 超過`}
          {(remaining > 0 || (!upperLimit && remaining === 0)) && `あと ${remaining.toFixed(decimals)} ${unit}`}
        </p>
      )}
    </div>
  );
}

export default function LogPage() {
  const { user, profile } = useAuth();
  const [logs, setLogs] = useState<MealLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));
  const [weekOffset, setWeekOffset] = useState(0);

  useEffect(() => {
    if (!supabase || !user) return;
    let mounted = true;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('meal_logs')
        .select('*, menu_items(*)')
        .eq('user_id', user.id)
        .order('logged_at', { ascending: false });
      if (!mounted) return;
      setLoadError(Boolean(error));
      if (!error) setLogs((data as MealLog[]) ?? []);
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [user, loadAttempt]);

  async function deleteLog(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from('meal_logs').delete().eq('id', id);
    if (error) return;
    setLogs((l) => l.filter((x) => x.id !== id));
  }

  async function recordMeal(food: ManualFood, mealType: MealType) {
    if (!supabase || !user) return false;
    const loggedAt = selectedDate === formatDate(new Date())
      ? new Date() : new Date(selectedDate + 'T12:00:00');
    const { data, error } = await supabase.from('meal_logs').insert({
      user_id: user.id,
      meal_type: mealType,
      menu_item_id: null,
      manual_food: food,
      quantity: 1,
      logged_at: loggedAt.toISOString(),
    }).select('*, menu_items(*)').single();
    if (error || !data) return false;
    setLogs((previous) => [data as MealLog, ...previous].sort((a, b) => b.logged_at.localeCompare(a.logged_at)));
    return true;
  }

  // Weekly data
  const weekDays = useMemo(() => {
    const today = new Date();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - (today.getDay() + 6) % 7 + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + i);
      return d;
    });
  }, [weekOffset]);

  const dailySummary = useMemo(() => {
    return weekDays.map((day) => {
      const dateStr = formatDate(day);
      const dayLogs = logs.filter((l) => formatDate(new Date(l.logged_at)) === dateStr);
      const calories = dayLogs.reduce((s, l) => s + (loggedFood(l)?.calories ?? 0) * l.quantity, 0);
      return { date: dateStr, day, calories, count: dayLogs.length };
    });
  }, [logs, weekDays]);

  const selectedLogs = useMemo(
    () => logs.filter((log) => formatDate(new Date(log.logged_at)) === selectedDate),
    [logs, selectedDate],
  );
  const selectedCalories = selectedLogs.reduce((sum, log) => sum + (loggedFood(log)?.calories ?? 0) * log.quantity, 0);
  const selectedProtein = selectedLogs.reduce((sum, log) => sum + (loggedFood(log)?.protein_g ?? 0) * log.quantity, 0);
  const selectedFat = selectedLogs.reduce((sum, log) => sum + (loggedFood(log)?.fat_g ?? 0) * log.quantity, 0);
  const selectedCarbs = selectedLogs.reduce((sum, log) => sum + (loggedFood(log)?.carbs_g ?? 0) * log.quantity, 0);
  const saltLogs = selectedLogs.filter((log) => loggedFood(log)?.salt_equivalent_g != null);
  const selectedSalt = saltLogs.reduce((sum, log) => sum + (loggedFood(log)?.salt_equivalent_g ?? 0) * log.quantity, 0);
  const {
    calories: calorieTarget, protein_g: proteinTarget, fat_g: fatTarget, carbs_g: carbsTarget,
  } = getNutritionTargets(profile);
  const saltLimit = getSaltTarget(profile?.age, profile?.nutrition_reference_sex);
  const saltIncomplete = saltLogs.length < selectedLogs.length;

  const missingProtein = selectedLogs.filter((log) => loggedFood(log)?.protein_g == null).length;
  const missingFat = selectedLogs.filter((log) => loggedFood(log)?.fat_g == null).length;
  const missingCarbs = selectedLogs.filter((log) => loggedFood(log)?.carbs_g == null).length;
  const saltUpperTotal = saltLogs.reduce((total, log) =>
    total + (log.menu_items?.salt_max_g ?? loggedFood(log)?.salt_equivalent_g ?? 0) * log.quantity, 0);
  const includesEstimates = selectedLogs.some((log) => log.menu_items?.salt_max_g != null || log.menu_items?.fat_max_g != null);

  const dayNames = ['月', '火', '水', '木', '金', '土', '日'];
  const today = formatDate(new Date());

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-center">
        <p role="alert" className="text-sm text-red-700">食事ログを読み込めませんでした。</p>
        <button
          type="button"
          onClick={() => { setLoading(true); setLoadAttempt((attempt) => attempt + 1); }}
          className="mt-3 rounded-lg border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700"
        >
          再読み込み
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto pb-24 px-4">
      {/* Week navigation */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mt-4">
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => setWeekOffset((w) => w - 1)} className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
            <ChevronLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-semibold text-gray-900">
              {formatDate(weekDays[0])} 〜 {formatDate(weekDays[6])}
            </span>
          </div>
          <button
            onClick={() => setWeekOffset((w) => w + 1)}
            disabled={weekOffset >= 0}
            className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-30"
          >
            <ChevronRight className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {dailySummary.map((d, i) => {
            const isSelected = d.date === selectedDate;
            const isToday = d.date === today;
            const caloriePercent = Math.min(100, (d.calories / calorieTarget) * 100);
            return (
              <button
                key={d.date}
                onClick={() => setSelectedDate(d.date)}
                className={`flex flex-col items-center p-2 rounded-xl transition-all ${
                  isSelected ? 'bg-emerald-600' : 'hover:bg-gray-50'
                }`}
              >
                <span className={`text-xs font-medium ${isSelected ? 'text-emerald-100' : 'text-gray-400'}`}>
                  {dayNames[i]}
                </span>
                <span className={`text-sm font-bold mt-0.5 ${isSelected ? 'text-white' : isToday ? 'text-emerald-600' : 'text-gray-700'}`}>
                  {d.day.getDate()}
                </span>
                <div className="w-full h-1.5 bg-gray-100 rounded-full mt-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${isSelected ? 'bg-emerald-300' : 'bg-emerald-400'}`}
                    style={{ width: `${caloriePercent}%` }}
                  />
                </div>
                {d.count > 0 && (
                  <span className={`text-xs mt-1 ${isSelected ? 'text-emerald-100' : 'text-emerald-600'}`}>
                    {d.count}品
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDate <= today && (
        <ManualMealForm key={selectedDate} onSave={recordMeal} />
      )}
      <section className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm" aria-label="日別の栄養摂取量">
        <h3 className="mb-3 text-sm font-semibold text-gray-900">栄養摂取量</h3>
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
          <NutrientProgress label="カロリー" amount={selectedCalories} target={calorieTarget} barColor="bg-orange-500" unit="kcal" wide />
          <NutrientProgress label="タンパク質" amount={missingProtein > 0 && missingProtein === selectedLogs.length ? null : selectedProtein} partial={missingProtein > 0} target={proteinTarget} barColor="bg-rose-500" />
          <NutrientProgress label="脂質" amount={missingFat > 0 && missingFat === selectedLogs.length ? null : selectedFat} partial={missingFat > 0} target={fatTarget} barColor="bg-amber-500" />
          <NutrientProgress label="炭水化物" amount={missingCarbs > 0 && missingCarbs === selectedLogs.length ? null : selectedCarbs} partial={missingCarbs > 0} target={carbsTarget} barColor="bg-sky-500" />
          <NutrientProgress
            label="食塩相当量"
            amount={saltIncomplete && saltLogs.length === 0 ? null : selectedSalt}
            target={saltLimit}
            barColor="bg-violet-500"
            upperLimit
            partial={saltIncomplete}
            wide
          />
        </div>
        {includesEstimates && <p className="mt-2 text-xs text-gray-600">範囲で記載された栄養値は、上下限の平均を使って集計しています。</p>}
        {saltLimit !== null && selectedSalt < saltLimit && saltUpperTotal >= saltLimit && (
          <p className="mt-2 text-xs text-amber-800">食塩相当量は、上限で計算すると目標に達するか、超える可能性があります（登録済み分で最大 {saltUpperTotal.toFixed(2)} g）。</p>
        )}
        {saltLimit === null && (
          <p className="mt-2 text-xs text-gray-600">
            プロフィールで12歳以上の年齢と栄養基準に用いる性別を設定すると、食塩の目標量が表示されます。
          </p>
        )}
        {saltIncomplete && (
          <p className="mt-2 text-xs text-gray-600">
            食塩相当量は {selectedLogs.length} 品中 {saltLogs.length} 品に登録されています。
          </p>
        )}
      </section>

      {selectedLogs.length > 0 && (
        <DailyMealReview
          key={`${selectedDate}:${selectedLogs.map((log) => log.id).join(',')}`}
          logs={selectedLogs}
          targets={{ calories: calorieTarget, protein_g: proteinTarget, fat_g: fatTarget, carbs_g: carbsTarget }}
          nutrients={[
            { label: 'カロリー', amount: selectedCalories, target: calorieTarget, unit: 'kcal' },
            { label: 'タンパク質', amount: selectedProtein, target: proteinTarget, unit: 'g', partial: missingProtein > 0 },
            { label: '脂質', amount: selectedFat, target: fatTarget, unit: 'g', partial: missingFat > 0 },
            { label: '炭水化物', amount: selectedCarbs, target: carbsTarget, unit: 'g', partial: missingCarbs > 0 },
          ]}
          saltAmount={selectedSalt}
          saltLimit={saltLimit}
          saltComplete={!saltIncomplete}
        />
      )}

      {/* Weekly trend */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mt-4">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          <span className="text-sm font-semibold text-gray-900">週間カロリー推移</span>
        </div>
        <div className="flex items-end gap-1.5 h-20">
          {dailySummary.map((d) => {
            const pct = Math.min(100, (d.calories / calorieTarget) * 100);
            const isSelected = d.date === selectedDate;
            return (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full bg-gray-100 rounded-full overflow-hidden" style={{ height: '64px' }}>
                  <div
                    className={`w-full rounded-full transition-all ${isSelected ? 'bg-emerald-500' : 'bg-emerald-300'}`}
                    style={{ height: `${pct}%`, marginTop: `${100 - pct}%` }}
                  />
                </div>
                <span className="text-xs text-gray-400">{d.calories > 0 ? d.calories : ''}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Log entries */}
      <div className="mt-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">
          {parseDate(selectedDate).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })} の記録
          {selectedLogs.length > 0 && <span className="ml-2 text-gray-400 font-normal">({selectedLogs.length}品)</span>}
        </h3>

        {selectedLogs.length === 0 ? (
          <div className="text-center py-10 text-gray-400 bg-white rounded-2xl border border-gray-100">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">この日の記録はありません</p>
          </div>
        ) : (
          <div className="space-y-2">
            {selectedLogs.map((log) => (
              <div key={log.id} className="bg-white rounded-xl px-4 py-3 shadow-sm border border-gray-100 flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 text-sm truncate">{loggedFood(log)?.name ?? '食品情報なし'}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs font-semibold text-gray-600">{mealLabels[log.meal_type ?? 'lunch']}</span>
                    <span className="text-xs text-emerald-600 font-semibold">{loggedFood(log)?.calories}kcal</span>
                    <span className="text-xs text-gray-400">P: {loggedFood(log)?.protein_g == null ? '未登録' : loggedFood(log)?.protein_g + 'g'}</span>
                    <span className="text-xs text-gray-400">
                      {new Date(log.logged_at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => deleteLog(log.id)}
                  className="text-gray-300 hover:text-red-400 transition-colors flex-shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
