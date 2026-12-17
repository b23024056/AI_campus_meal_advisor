import { useState, type FormEvent } from 'react';
import { mealLabels } from '../lib/mealPlan';
import type { ManualFood, MealType } from '../types/database';

const fields = [
  ['calories', 'カロリー（kcal）'],
  ['protein_g', 'タンパク質（g）'],
  ['fat_g', '脂質（g）'],
  ['carbs_g', '炭水化物（g）'],
  ['salt_equivalent_g', '食塩相当量（g・任意）'],
] as const;

export default function ManualMealForm({ onSave }: {
  onSave: (food: ManualFood, mealType: MealType) => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = new FormData(form);
    const name = String(input.get('name') ?? '').trim();
    if (!name || saving) {
      if (!name) setMessage('食品名を入力してください。');
      return;
    }

    const salt = input.get('salt_equivalent_g');
    setSaving(true);
    setMessage('');
    try {
      const saved = await onSave({
        name,
        calories: Number(input.get('calories')),
        protein_g: Number(input.get('protein_g')),
        fat_g: Number(input.get('fat_g')),
        carbs_g: Number(input.get('carbs_g')),
        salt_equivalent_g: salt === '' ? null : Number(salt),
      }, input.get('meal_type') as MealType);
      if (saved) form.reset();
      setMessage(saved ? '食事を記録しました。' : '保存できませんでした。もう一度お試しください。');
    } catch {
      setMessage('保存できませんでした。もう一度お試しください。');
    } finally {
      setSaving(false);
    }
  }

  const inputClass = 'mt-1 block w-full rounded-lg border border-gray-200 px-2 py-2 text-sm';
  return (
    <details className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-sm font-semibold text-emerald-800">食べたものを手入力</summary>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <label className="block text-xs text-gray-700">
          食事区分
          <select name="meal_type" className={inputClass}>
            {Object.entries(mealLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block text-xs text-gray-700">
          食品名
          <input name="name" required maxLength={100} className={inputClass} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          {fields.map(([name, label]) => (
            <label key={name} className="block text-xs text-gray-700">
              {label}
              <input name={name} type="number" min="0" step="0.01" required={name !== 'salt_equivalent_g'} className={inputClass} />
            </label>
          ))}
        </div>
        <button type="submit" disabled={saving} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? '保存中…' : '記録する'}
        </button>
        {message && <p role="status" className="text-sm text-gray-700">{message}</p>}
      </form>
    </details>
  );
}
