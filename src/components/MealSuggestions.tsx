import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { getNutritionTargets, loggedFood, mealLabels, mealsBeforeSuggestion, nutrientKeys, menuLocationLabel, rankMenu, suggestedMeals } from '../lib/mealPlan';
import type { SuggestedMeal } from '../lib/mealPlan';
import { useAuth } from '../context/AuthContext';
import { getSaltTarget } from '../lib/saltTarget';
import { supabase } from '../lib/supabase';
import type { MealLog, MenuItem } from '../types/database';

export default function MealSuggestions() {
  const { user, profile } = useAuth();
  const [result, setResult] = useState<{ meal: SuggestedMeal; choices: MenuItem[]; ai: boolean; partial: boolean }>();
  const previousChoices = useRef<Partial<Record<SuggestedMeal, Set<string>>>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function suggest(meal: SuggestedMeal) {
    if (!supabase || !user || busy) return;
    setBusy(true);
    setResult(undefined);
    setMessage('');
    try {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      const { data: logs, error: logError } = await supabase.from('meal_logs')
        .select('*, menu_items(*)')
        .eq('user_id', user.id)
        .gte('logged_at', start.toISOString())
        .lt('logged_at', end.toISOString());
      if (logError) {
        setMessage('今日の食事記録を取得できませんでした。');
        return;
      }
      const targets = getNutritionTargets(profile);
      const saltLimit = getSaltTarget(profile?.age, profile?.nutrition_reference_sex);
      const previousMeals = mealsBeforeSuggestion((logs as MealLog[]) ?? [], meal);
      const consumed = previousMeals.reduce((total, log) => {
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

      const knownNutrients = nutrientKeys.filter((key) => previousMeals.every((log) => loggedFood(log)?.[key] != null));
      const remaining = Object.fromEntries(knownNutrients.map((key) => [key, Math.max(0, targets[key] - consumed[key])]));
      const remainingSalt = saltLimit !== null && (consumed.saltComplete || consumed.salt >= saltLimit)
        ? Math.max(0, saltLimit - consumed.salt) : null;
      const { data, error } = await supabase.from('menu_items').select('*').eq('available', true);
      if (error) throw error;

      const menu: MenuItem[] = data ?? [];
      const previousIds = previousChoices.current[meal];
      const fresh = rankMenu(menu.filter((item) => !previousIds?.has(item.id)), remaining, targets, meal, remainingSalt);
      const repeats = fresh.length < 3 && previousIds
        ? rankMenu(menu.filter((item) => previousIds.has(item.id)), remaining, targets, meal, remainingSalt)
        : [];
      const candidates = fresh.length > 0 ? fresh : repeats;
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
      const choices = [...chosen, ...candidates.filter((item) => !chosen.includes(item))];
      if (fresh.length > 0) choices.push(...repeats);
      const displayed = choices.slice(0, 3);
      previousChoices.current[meal] = new Set(displayed.map((item) => item.id));
      setResult({ meal, choices: displayed, ai: chosen.length > 0, partial: knownNutrients.length < nutrientKeys.length });
    } catch {
      setMessage('メニューを取得できませんでした。もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  }

  async function record(item: MenuItem, meal: SuggestedMeal) {
    if (!supabase || !user || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('meal_logs').insert({
        user_id: user.id,
        menu_item_id: item.id,
        quantity: 1,
        meal_type: meal,
        logged_at: new Date().toISOString(),
      });
      const saved = !error;
      setMessage(saved ? `${mealLabels[meal]}として記録しました。` : '記録できませんでした。');
      if (saved) setResult(undefined);
    } catch {
      setMessage('記録できませんでした。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">次の食事の提案</h3>
        {result && (
          <button
            type="button"
            aria-label="提案を閉じる"
            onClick={() => { setResult(undefined); setMessage(''); }}
            className="-mr-1 -mt-1 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestedMeals.map((meal) => (
          <button key={meal} type="button" disabled={busy} onClick={() => suggest(meal)} className="rounded-lg border border-emerald-600 px-3 py-2 text-sm text-emerald-800 disabled:opacity-50">
            {mealLabels[meal]}を提案
          </button>
        ))}
      </div>
      <div role="status" className={busy || message ? "mt-2 text-xs text-gray-600" : undefined}>{busy ? '処理中…' : message}</div>
      {result && (
        <>
          <p className="mt-2 text-xs text-gray-600">
            {mealLabels[result.meal]}の候補 · {result.ai ? 'AIによる選択' : '栄養量による選択'}
          </p>
          {result.partial && <p className="mt-1 text-xs text-gray-600">記録がそろっている栄養素を使って提案しています。</p>}
          <ol className="mt-2 space-y-2">
            {result.choices.map((item) => (
              <li key={item.id} className="rounded-xl bg-gray-50 p-3">
                <p className="text-sm font-semibold text-gray-900">{item.name} · {menuLocationLabel(item.location)}</p>
                <p className="mt-1 text-xs text-gray-600">
                  {item.calories} kcal · タンパク質 {item.protein_g} g · 脂質 {item.fat_min_g != null && item.fat_max_g != null ? `${item.fat_min_g}〜${item.fat_max_g}` : item.fat_g} g · 炭水化物 {item.carbs_g} g
                  {item.salt_equivalent_g != null && ` · 食塩相当量 ${item.salt_min_g != null && item.salt_max_g != null ? `${item.salt_min_g}〜${item.salt_max_g}` : item.salt_equivalent_g} g`}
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
