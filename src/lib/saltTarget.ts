import type { NutritionReferenceSex } from '../types/database';

export function getSaltTarget(age: number | null | undefined, sex: NutritionReferenceSex | null | undefined) {
  if (age == null || age < 12 || (sex !== 'male' && sex !== 'female')) return null;

  // 日本人の食事摂取基準（2025年版）の食塩相当量の目標量（g/日未満）。
  if (sex === 'female') return 6.5;
  return age < 15 ? 7 : 7.5;
}
