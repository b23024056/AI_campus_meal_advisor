# AI_campus_meal_advisor

[![Open in Bolt](https://bolt.new/static/open-in-bolt.svg)](https://bolt.new/~/sb1-vgog3u4v)

## ローカル環境で AI の評価文を試す

Google AI Studio で発行した Gemini API キーを、Git 管理外の `supabase/.env.local` に保存します。Google の無料枠は、対応モデルとアカウントの利用上限に従います。

```dotenv
GEMINI_API_KEY=取得したキー
# 必要に応じて、利用可能な Flash-Lite モデル名に変更
GEMINI_MODEL=gemini-2.5-flash-lite
```

ローカル Supabase の起動後、別のターミナルで Edge Function を起動します。

```powershell
npx supabase functions serve ai-advice --env-file supabase/.env.local
```

食事ログで「１日の食事評価を見る」を開き、「AIで振り返り、明日の候補を見る」を押すと、記録された食品名と栄養量、目標、学内メニュー候補を使って評価文を生成します。Gemini キーを設定した場合は Gemini を使用します。OpenAI キーのみを設定した環境では OpenAI を使用します。利用できる AI がない場合は、アプリ内で計算した評価と候補が表示されます。

[Google AI Studio の API キー](https://aistudio.google.com/apikey) · [Gemini API の料金と無料枠](https://ai.google.dev/gemini-api/docs/pricing)
