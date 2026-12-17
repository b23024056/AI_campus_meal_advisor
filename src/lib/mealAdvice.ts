import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { AiAdvice, MenuItem, Profile } from '../types/database';

export function isMealAdvice(value: unknown): value is AiAdvice {
  if (!value || typeof value !== 'object') return false;
  const advice = value as Partial<AiAdvice>;
  const nutrients = advice.nutrients;
  return typeof advice.score === 'number' && Number.isFinite(advice.score)
    && advice.score >= 0 && advice.score <= 100
    && typeof advice.summary === 'string' && advice.summary.trim().length > 0
    && typeof advice.goal_match === 'string'
    && Array.isArray(advice.suggestions) && advice.suggestions.every((item) => typeof item === 'string')
    && !!nutrients && [nutrients.totalCalories, nutrients.totalProtein, nutrients.totalFat, nutrients.totalCarbs]
      .every((amount) => typeof amount === 'number' && Number.isFinite(amount));
}

export async function requestMealAdvice(selectedItems: MenuItem[], profile: Profile): Promise<AiAdvice> {
  if (!supabase) throw new Error('Supabase の接続設定を確認してください。');
  const { data, error } = await supabase.functions.invoke('ai-advice', {
    body: { selectedItems, profile: {
      goal: profile.goal,
      target_calories: profile.target_calories,
      target_protein: profile.target_protein,
    } },
  });

  if (error) throw new Error(await describeAdviceError(error));
  if (!isMealAdvice(data)) throw new Error('AI から有効な評価が返りませんでした。もう一度お試しください。');
  return data;
}


export async function describeAdviceError(error: unknown): Promise<string> {
  if (!(error instanceof FunctionsHttpError)) return 'AI 評価の関数に接続できませんでした。';
  const response: Response = error.context;
  const details = await response.json().catch(() => null);
  const providerError = typeof details?.error === 'string'
    ? details.error.match(/^(?:Error: )?(Gemini|OpenAI) API error: ([45]\d{2})$/)
    : null;
  if (providerError) return `${providerError[1]} API に接続できませんでした（HTTP ${providerError[2]}）。`;
  if (details?.code === 'ai_timeout') return 'AI の応答が時間内に届きませんでした。もう一度お試しください。';
  if (details?.code === 'ai_not_configured') return 'Edge Function に AI の API キーが設定されていません。';
  return `評価を取得できませんでした（HTTP ${response.status}）。`;
}
