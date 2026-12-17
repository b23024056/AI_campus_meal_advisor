interface NutrientComparison {
  label: string;
  amount: number;
  target: number;
  unit: 'g' | 'kcal';
}

interface DailyMealReviewProps {
  nutrients: NutrientComparison[];
  saltAmount: number;
  saltLimit: number | null;
  saltComplete: boolean;
}

function describeDifference({ amount, target, unit }: NutrientComparison) {
  const difference = Number((amount - target).toFixed(unit === 'kcal' ? 0 : 1));
  if (difference === 0) return '目標量と同程度';
  return `目標より ${Math.abs(difference)} ${unit} ${difference > 0 ? '多め' : '少なめ'}`;
}

export default function DailyMealReview({ nutrients, saltAmount, saltLimit, saltComplete }: DailyMealReviewProps) {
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
    </details>
  );
}
