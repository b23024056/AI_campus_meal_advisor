import type { MealLog, MealType, MenuItem, Profile } from '../types/database';

export const mealLabels: Record<MealType, string> = {
  breakfast: '朝食',
  lunch: '昼食',
  dinner: '夕食',
  snack: '間食',
};

export const nutrientKeys = ['calories', 'protein_g', 'fat_g', 'carbs_g'] as const;
export type NutrientTotals = Record<(typeof nutrientKeys)[number], number>;
export const suggestedMeals = ['breakfast', 'lunch', 'dinner'] as const;
export type SuggestedMeal = (typeof suggestedMeals)[number];

export function getNutritionTargets(profile: Profile | null): NutrientTotals {
  const calories = profile?.target_calories || 2000;
  const protein = profile?.target_protein ?? 60;
  const afterProtein = Math.max(0, calories - protein * 4);
  const fat = Math.floor(Math.min(calories * 0.2, afterProtein) / 9);
  return {
    calories,
    protein_g: protein,
    fat_g: fat,
    carbs_g: Math.round((afterProtein - fat * 9) / 4),
  };
}

export function loggedFood(log: MealLog) {
  return log.manual_food ?? log.menu_items;
}

export function mealsBeforeSuggestion(logs: MealLog[], meal: SuggestedMeal) {
  return logs.filter(({ meal_type }) =>
    meal_type === 'snack' || (meal !== 'breakfast' && meal_type === 'breakfast') || (meal === 'dinner' && meal_type === 'lunch')
  );
}

export function rankMenu(
  menu: MenuItem[],
  remaining: NutrientTotals,
  targets: NutrientTotals,
  meal: SuggestedMeal,
  remainingSalt: number | null,
) {
  const portions = suggestedMeals.length - suggestedMeals.indexOf(meal);
  return menu.filter((item) => item.available).map((item) => {
    const nutrientScore = nutrientKeys.reduce((score, key) => {
      const desired = remaining[key] / portions;
      return score + Math.abs(item[key] - desired) / Math.max(1, targets[key]);
    }, 0);
    const salt = item.salt_equivalent_g;
    const saltPenalty = remainingSalt === null ? 0
      : salt == null ? 0.1 : Math.max(0, salt - remainingSalt);
    return { item, score: nutrientScore + saltPenalty };
  }).sort((a, b) => a.score - b.score || a.item.id.localeCompare(b.item.id))
    .slice(0, 8).map(({ item }) => item);
}
