import { useState } from 'react';
import { loggedFood, mealLabels, mealsBeforeSuggestion, rankMenu } from '../lib/mealPlan';
import type { NutrientTotals, SuggestedMeal } from '../lib/mealPlan';
import { supabase } from '../lib/supabase';
import type { MealLog, MenuItem } from '../types/database';

interface Props {
  logs: MealLog[];
  targets: NutrientTotals;
  saltLimit: number | null;
  onRecord: (item: MenuItem, meal: SuggestedMeal) => Promise<boolean>;
}

export default function MealSuggestions({ logs, targets, saltLimit, onRecord }: Props) {
  const [result, setResult] = useState<{ meal: SuggestedMeal; choices: MenuItem[]; ai: boolean; logs: MealLog[] }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function suggest(meal: SuggestedMeal) {
    if (!supabase || busy) return;
    setBusy(true);
    setResult(undefined);
    setMessage('');
    try {
      const consumed = mealsBeforeSuggestion(logs, meal).reduce((total, log) => {
        const food = loggedFood(log);
        const salt = food?.salt_equivalent_g;
        return {
          calories: total.calories + (food?.calories ?? 0) * log.quantity,
          protein_g: total.protein_g + (food?.protein_g ?? 0) * log.quantity,
          fat_g: total.fat_g + (food?.fat_g ?? 0) * log.quantity,
          carbs_g: total.carbs_g + (food?.carbs_g ?? 0) * log.quantity,
          salt: total.salt + (salt ?? 0) * log.quantity,
          saltComplete: total.saltComplete && salt != null,
        };
      }, { calories: 0, protein_g: 0, fat_g: 0, carbs_g: 0, salt: 0, saltComplete: true });

      const remaining = {
        calories: Math.max(0, targets.calories - consumed.calories),
        protein_g: Math.max(0, targets.protein_g - consumed.protein_g),
        fat_g: Math.max(0, targets.fat_g - consumed.fat_g),
        carbs_g: Math.max(0, targets.carbs_g - consumed.carbs_g),
      };
      const remainingSalt = saltLimit !== null && (consumed.saltComplete || consumed.salt >= saltLimit)
        ? Math.max(0, saltLimit - consumed.salt) : null;
      const { data, error } = await supabase.from('menu_items').select('*').eq('available', true);
      if (error) throw error;

      const candidates = rankMenu(data ?? [], remaining, targets, meal, remainingSalt);
      if (!candidates.length) {
        setMessage('提供中の学内メニューが登録されていません。');
        return;
      }

      const { data: ranked } = await supabase.functions.invoke('ai-advice', {
        body: {
          kind: 'meal-suggestions',
          meal,
          remaining,
          remainingSalt,
          candidates: candidates.map(({ id, name, calories, protein_g, fat_g, carbs_g, salt_equivalent_g }) =>
            ({ id, name, calories, protein_g, fat_g, carbs_g, salt_equivalent_g })),
        },
      }).catch(() => ({ data: null }));

      const ids: unknown[] = Array.isArray(ranked?.ids) ? ranked.ids : [];
      const chosen = [...new Set(ids)].flatMap((id) => candidates.filter((item) => item.id === id));
      const choices = [...chosen, ...candidates.filter((item) => !chosen.includes(item))].slice(0, 3);
      setResult({ meal, choices, ai: chosen.length > 0, logs });
    } catch {
      setMessage('メニューを取得できませんでした。もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  }

  async function record(item: MenuItem, meal: SuggestedMeal) {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await onRecord(item, meal);
      setMessage(saved ? `${mealLabels[meal]}として記録しました。` : '記録できませんでした。');
      if (saved) setResult(undefined);
    } catch {
      setMessage('記録できませんでした。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-gray-900">次の食事の提案</h3>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={() => suggest('lunch')} className="rounded-lg border border-emerald-600 px-3 py-2 text-sm text-emerald-800 disabled:opacity-50">昼食を提案</button>
        <button type="button" disabled={busy} onClick={() => suggest('dinner')} className="rounded-lg border border-emerald-600 px-3 py-2 text-sm text-emerald-800 disabled:opacity-50">夕食を提案</button>
      </div>
      <div role="status" className="mt-2 text-xs text-gray-600">{busy ? '処理中…' : message}</div>
      {result && result.logs === logs && (
        <>
          <p className="mt-2 text-xs text-gray-600">
            {mealLabels[result.meal]}の候補 · {result.ai ? 'AIによる選択' : '栄養量による選択'}
          </p>
          <ol className="mt-2 space-y-2">
            {result.choices.map((item) => (
              <li key={item.id} className="rounded-xl bg-gray-50 p-3">
                <p className="text-sm font-semibold text-gray-900">{item.name} · {item.location}</p>
                <p className="mt-1 text-xs text-gray-600">
                  {item.calories} kcal · タンパク質 {item.protein_g} g · 脂質 {item.fat_g} g · 炭水化物 {item.carbs_g} g
                  {item.salt_equivalent_g != null && ` · 食塩相当量 ${item.salt_equivalent_g} g`}
                </p>
                <button type="button" disabled={busy} onClick={() => record(item, result.meal)} className="mt-2 text-sm font-medium text-emerald-800 disabled:opacity-50">
                  {mealLabels[result.meal]}として記録
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
