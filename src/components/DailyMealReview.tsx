import { useState } from 'react';
import { describeAdviceError } from '../lib/mealAdvice';
import { loggedFood, menuLocationLabel, rankMenu } from '../lib/mealPlan';
import type { NutrientTotals } from '../lib/mealPlan';
import { supabase } from '../lib/supabase';
import type { MealLog, MenuItem } from '../types/database';

interface NutrientComparison {
  label: string;
  amount: number;
  target: number;
  unit: 'g' | 'kcal';
  partial?: boolean;
}

interface DailyMealReviewProps {
  nutrients: NutrientComparison[];
  logs: MealLog[];
  targets: NutrientTotals;
  saltAmount: number;
  saltLimit: number | null;
  saltComplete: boolean;
}

function describeDifference({ amount, target, unit, partial }: NutrientComparison) {
  if (partial) return `登録済み分 ${amount.toFixed(1)} g（１日の合計は未確定）`;
  const difference = Number((amount - target).toFixed(unit === 'kcal' ? 0 : 1));
  if (difference === 0) return '目標量と同程度';
  return `目標より ${Math.abs(difference)} ${unit} ${difference > 0 ? '多め' : '少なめ'}`;
}

export default function DailyMealReview({ nutrients, logs, targets, saltAmount, saltLimit, saltComplete }: DailyMealReviewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState<{ summary: string; issue: string; menu: MenuItem[]; aiSelected: boolean }>();

  async function generateReview() {
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    setReview(undefined);
    try {
      const { data, error: menuError } = await supabase.from('menu_items').select('*').eq('available', true);
      if (menuError) throw menuError;
      const candidates = rankMenu(data ?? [], targets, targets, 'breakfast', saltLimit === null ? null : saltLimit / 3);
      setReview({ summary: '', issue: '', menu: candidates.slice(0, 3), aiSelected: false });
      const meals = logs.flatMap((log) => {
        const food = loggedFood(log);
        return food ? [{ meal: log.meal_type, name: food.name, quantity: log.quantity }] : [];
      });
      const aiCandidates = candidates.slice(0, 5);
      const { data: response, error: aiError } = await supabase.functions.invoke('ai-advice', {
        body: {
          kind: 'daily-meal-review',
          meals: meals.slice(0, 20),
          incomplete: meals.length !== logs.length || meals.length > 20 || nutrients.some((nutrient) => nutrient.partial),
          nutrients: nutrients.filter((nutrient) => !nutrient.partial),
          salt: { amount: saltAmount, limit: saltLimit, complete: saltComplete },
          candidates: aiCandidates.map(({ id, name, calories, protein_g, fat_g, carbs_g, salt_equivalent_g }) =>
            ({ id, name, calories, protein_g, fat_g, carbs_g, salt_equivalent_g })),
        },
      }).catch((error: unknown) => ({ data: null, error: error ?? new Error() }));

      const ids: unknown[] = Array.isArray(response?.ids) ? response.ids : [];
      const picked = [...new Set(ids)].flatMap((id) => aiCandidates.filter((item) => item.id === id));
      const menu = [...picked, ...candidates.filter((item) => !picked.includes(item))].slice(0, 3);
      const summary = typeof response?.summary === 'string' ? response.summary.trim() : '';
      const issue = aiError
        ? await describeAdviceError(aiError)
        : summary ? '' : 'AI から評価文が返りませんでした。';
      setReview({ summary, issue, menu, aiSelected: picked.length > 0 });
    } catch {
      setError('評価と候補を取得できませんでした。もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  }

  let saltReview = 'プロフィールで食塩の目標量を設定すると比較できます。';
  if (saltLimit !== null) {
    if (saltAmount >= saltLimit) {
      saltReview = `${saltComplete ? '摂取量' : '登録済み分だけで'} ${saltAmount.toFixed(2)} g。目標の ${saltLimit} g 未満を満たしていません。`;
    } else if (saltComplete) {
      saltReview = `目標の ${saltLimit} g 未満です。`;
    } else {
      saltReview = '食塩相当量が未登録の料理があるため、１日の合計は判定できません。';
    }
  }

  return (
    <details className="mt-4 rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer rounded-md text-sm font-semibold text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">
        １日の食事評価を見る
      </summary>
      <p className="mt-3 text-xs text-gray-600">記録した食事の合計を、１日の目標量と比較しています。</p>
      <dl className="mt-3 divide-y divide-gray-100 text-sm">
        {nutrients.map((nutrient) => (
          <div key={nutrient.label} className="grid grid-cols-[minmax(0,1fr)_2fr] gap-3 py-2">
            <dt className="font-medium text-gray-900">{nutrient.label}</dt>
            <dd className="text-gray-700">{describeDifference(nutrient)}</dd>
          </div>
        ))}
        <div className="grid grid-cols-[minmax(0,1fr)_2fr] gap-3 py-2">
          <dt className="font-medium text-gray-900">食塩相当量</dt>
          <dd className="text-gray-700">{saltReview}</dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={generateReview}
        disabled={busy}
        className="mt-3 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? '評価中…' : 'AIで振り返り、明日の候補を見る'}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {review && (
        <div role="status" className="mt-3 space-y-3">
          <p className="text-sm text-gray-700">
            {busy ? 'AI が評価文を作成中です。' : review.summary || review.issue}
          </p>
          <div>
            <h4 className="text-sm font-semibold text-gray-900">翌日のメニュー候補</h4>
            {review.menu.length > 0 && (
              <p className="mt-1 text-xs text-gray-600">
                {review.aiSelected ? 'AIが選んだ候補' : '栄養量から選んだ候補'}。現在の提供情報を使っています。
              </p>
            )}
            {review.menu.length ? (
              <ol className="mt-2 space-y-2">
                {review.menu.map((item) => (
                  <li key={item.id} className="rounded-xl bg-gray-50 p-3 text-sm">
                    <p className="font-semibold text-gray-900">{item.name}</p>
                    <p className="text-xs text-gray-600">{menuLocationLabel(item.location)} · {item.calories} kcal · タンパク質 {item.protein_g} g</p>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-1 text-sm text-gray-600">提供中の学内メニューが登録されていません。</p>}
          </div>
        </div>
      )}
    </details>
  );
}
