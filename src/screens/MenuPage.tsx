import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { mealLabels } from '../lib/mealPlan';
import type { MenuItem, AiAdvice, MealType } from '../types/database';
import { Search, ShoppingCart, X, Sparkles, Loader2, CheckCircle, MapPin } from 'lucide-react';
import MealSuggestions from '../components/MealSuggestions';
import NutritionBar from '../components/NutritionBar';
import { requestMealAdvice } from '../lib/mealAdvice';
import AiAdviceCard from '../components/AiAdviceCard';

const LOCATIONS = ['第1食堂', '第2食堂', 'カフェ', '売店'];
const CATEGORIES = ['すべて', '主食', '主菜', '副菜', '汁物', 'デザート', '飲み物', 'その他'];

export default function MenuPage() {
  const { user, profile } = useAuth();
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [location, setLocation] = useState('第1食堂');
  const [category, setCategory] = useState('すべて');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<MenuItem[]>([]);
  const [advice, setAdvice] = useState<AiAdvice | null>(null);
  const [adviceError, setAdviceError] = useState('');
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  const [saved, setSaved] = useState(false);
  const [logRevision, setLogRevision] = useState(0);

  useEffect(() => {
    setCart([]);
    setAdvice(null);
    setAdviceError('');
    let mounted = true;
    (async () => {
      setLoadingMenu(true);
      if (!supabase) {
        setLoadingMenu(false);
        return;
      }
      const { data } = await supabase
        .from('menu_items')
        .select('*')
        .eq('location', location)
        .eq('available', true)
        .order('category');
      if (!mounted) return;
      setMenuItems(data ?? []);
      setLoadingMenu(false);
    })();
    return () => {
      mounted = false;
    };
  }, [location]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(timer);
  }, [saved]);

  const filtered = menuItems.filter((item) => {
    const matchCat = category === 'すべて' || item.category === category;
    const matchSearch = item.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  function toggleCart(item: MenuItem) {
    if (saveInFlight.current) return;
    setSaveError(false);
    setCart((c) =>
      c.find((i) => i.id === item.id) ? c.filter((i) => i.id !== item.id) : [...c, item]
    );
    setAdvice(null);
    setAdviceError('');
    setSaved(false);
  }

  const cartCalories = cart.reduce((s, i) => s + i.calories, 0);
  const cartProtein = cart.reduce((s, i) => s + (i.protein_g ?? 0), 0);

  const cartNutritionIncomplete = cart.some((item) => item.protein_g == null || item.fat_g == null || item.carbs_g == null);

  async function getAdvice() {
    if (!profile || cart.length === 0 || loadingAdvice || cartNutritionIncomplete) return;
    setLoadingAdvice(true);
    setAdvice(null);
    setAdviceError('');
    try {
      setAdvice(await requestMealAdvice(cart, profile));
    } catch (error) {
      setAdviceError(error instanceof Error ? error.message : 'AIの評価を取得できませんでした。');
    } finally {
      setLoadingAdvice(false);
    }
  }

  async function saveToLog() {
    if (!supabase || !user || cart.length === 0 || saveInFlight.current) return;
    saveInFlight.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      const loggedAt = new Date().toISOString();
      const { error } = await supabase.from('meal_logs').insert(
        cart.map((item) => ({
          user_id: user.id,
          menu_item_id: item.id,
          quantity: 1,
          meal_type: mealType,
          logged_at: loggedAt,
          ai_advice: advice,
        }))
      );
      if (error) {
        setSaveError(true);
        return;
      }

      setCart([]);
      setAdvice(null);
      setAdviceError('');
      setLogRevision((value) => value + 1);
      setSaved(true);
    } catch {
      setSaveError(true);
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto pb-24">
      {/* Location tabs */}
      <div className="sticky top-0 z-10 bg-white border-b border-gray-100 shadow-sm">
        <div className="px-4 pt-4 pb-0">
          <div className="flex gap-1 overflow-x-auto pb-3 scrollbar-none">
            {LOCATIONS.map((loc) => (
              <button
                key={loc}
                disabled={saving}
                onClick={() => setLocation(loc)}
                className={`flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  location === loc
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {loc}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="メニューを検索..."
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>
        </div>
      </div>

      {user && profile && (
        <div className="px-4 pb-3 pt-3">
          <MealSuggestions key={`${user.id}:${logRevision}`} />
        </div>
      )}

      <div className="px-4">
        {/* Category filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-3 scrollbar-none">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                category === cat
                  ? 'bg-teal-100 text-teal-700 border border-teal-300'
                  : 'bg-gray-50 text-gray-500 border border-gray-200 hover:bg-gray-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-4 space-y-4">
        {loadingMenu ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-lg">メニューが見つかりません</p>
          </div>
        ) : (
          filtered.map((item) => {
            const inCart = !!cart.find((i) => i.id === item.id);
            return (
              <div
                key={item.id}
                onClick={() => toggleCart(item)}
                className={`bg-white rounded-2xl p-4 shadow-sm border-2 cursor-pointer transition-all hover:shadow-md ${
                  inCart ? 'border-emerald-400 bg-emerald-50' : 'border-transparent'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-block px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded-full">
                        {item.category}
                      </span>
                      {inCart && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-emerald-100 text-emerald-700 rounded-full font-medium">
                          <CheckCircle className="w-3 h-3" /> 選択中
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-gray-900 mt-1.5 text-base">{item.name}</h3>
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-lg font-bold text-emerald-600">{item.calories}</span>
                      <span className="text-xs text-gray-400">kcal</span>
                      <span className="text-xs text-gray-500">P: {item.protein_g == null ? '未登録' : item.protein_g + 'g'}</span>
                      <span className="text-xs text-gray-500">F: {item.fat_min_g != null && item.fat_max_g != null ? `${item.fat_min_g}〜${item.fat_max_g}g` : item.fat_g == null ? '未登録' : item.fat_g + 'g'}</span>
                      <span className="text-xs text-gray-500">C: {item.carbs_g == null ? '未登録' : item.carbs_g + 'g'}</span>
                    </div>
                    {item.salt_min_g != null && item.salt_max_g != null && (
                      <p className="text-xs text-gray-500">食塩相当量: {item.salt_min_g}〜{item.salt_max_g}g</p>
                    )}
                    {item.protein_g != null && item.fat_g != null && item.carbs_g != null && <NutritionBar protein={item.protein_g ?? 0} fat={item.fat_g ?? 0} carbs={item.carbs_g ?? 0} />}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-semibold text-gray-700">{item.price_yen == null ? '価格未登録' : `¥${item.price_yen}`}</p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {saved && (
        <p role="status" className="fixed bottom-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-lg">
          <CheckCircle className="w-4 h-4" /> 食事を記録しました
        </p>
      )}

      {/* Cart / Advice panel */}
      {cart.length > 0 && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 w-full max-w-2xl px-4 z-20">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-emerald-600" />
                <span className="font-semibold text-gray-900 text-sm">{cart.length}品選択中</span>
                <span className="text-emerald-600 font-bold">{cartCalories}kcal</span>
                <span className="text-gray-500 text-xs">P: {cartProtein.toFixed(1)}g{cart.some((item) => item.protein_g == null) && '（登録済み分）'}</span>
              </div>
              <button disabled={saving} aria-label="選択を解除" onClick={() => { setCart([]); setAdvice(null); setAdviceError(''); setSaveError(false); }} className="text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="mb-3 flex items-center gap-2 text-xs text-gray-700">
              食事区分
              <select value={mealType} disabled={saving} onChange={(event) => setMealType(event.target.value as MealType)} className="rounded-lg border border-gray-200 px-2 py-1">
                {Object.entries(mealLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {saveError && <p role="alert" className="mb-2 text-xs text-red-700">食事を記録できませんでした。</p>}
            <div className="flex gap-2">
              <button
                onClick={getAdvice}
                disabled={loadingAdvice || saving || cartNutritionIncomplete}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-sm font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                {loadingAdvice ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                AIアドバイスを見る
              </button>
              <button
                onClick={saveToLog}
                disabled={saving}
                className="flex-1 border-2 border-emerald-500 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 text-sm font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                食事ログに保存
              </button>
            </div>

            {cartNutritionIncomplete && <p className="mt-2 text-xs text-gray-600">未登録の栄養素があるため、この組み合わせのAI評価は表示できません。食事ログには保存できます。</p>}
            {adviceError && <p role="alert" className="mt-2 text-sm text-red-700">{adviceError}</p>}
            {advice && <AiAdviceCard advice={advice} />}
          </div>
        </div>
      )}
    </div>
  );
}
