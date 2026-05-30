import Anthropic from "@anthropic-ai/sdk";
import type { AiClient } from "./ai";

const MODEL = "claude-sonnet-4-6";

export function createAnthropicClient(): AiClient {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");
  const client = new Anthropic({ apiKey });

  return {
    async generate(prompt: string): Promise<string> {
      const msg = await client.messages.create({
        model: MODEL,
        max_tokens: 1024,
        messages: [{ role: "user", content: prompt }],
      });
      const block = msg.content.find((b) => b.type === "text");
      return block && block.type === "text" ? block.text : "";
    },
  };
}
