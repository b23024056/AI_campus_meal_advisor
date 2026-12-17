export function createJsonGenerator() {
  const geminiKey = Deno.env.get("GEMINI_API_KEY")?.trim();
  const openaiKey = Deno.env.get("OPENAI_API_KEY")?.trim();
  if (!geminiKey && !openaiKey) return null;

  return async (system: string, input: string, maxTokens: number) => {
    const signal = AbortSignal.timeout(geminiKey ? 20_000 : 12_000);
    if (geminiKey) {
      const model = Deno.env.get("GEMINI_MODEL")?.trim() || "gemini-2.5-flash-lite";
      const thinkingConfig = /^gemini-3(?:\.\d+)?-flash(?:-|$)/.test(model)
        ? { thinkingLevel: "minimal" }
        : undefined;
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: input }] }],
            generationConfig: {
              responseMimeType: "application/json",
              maxOutputTokens: maxTokens,
              thinkingConfig,
            },
          }),
        },
      );
      if (!response.ok) throw new Error(`Gemini API error: ${response.status}`);
      const result = await response.json();
      const parts: { text?: string; thought?: boolean }[] = result.candidates?.[0]?.content?.parts ?? [];
      return JSON.parse(parts.filter((part) => !part.thought).map((part) => part.text ?? "").join(""));
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${openaiKey}`, "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: input }],
        max_tokens: maxTokens,
      }),
    });
    if (!response.ok) throw new Error(`OpenAI API error: ${response.status}`);
    const result = await response.json();
    return JSON.parse(result.choices?.[0]?.message?.content ?? "");
  };
}
