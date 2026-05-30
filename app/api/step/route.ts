import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { runStep } from "@/lib/service";
import { createAnthropicClient } from "@/lib/anthropic";

const LANGUAGE_ID = 1;

export async function POST() {
  const today = new Date().toISOString().slice(0, 10);
  let client;
  try {
    client = createAnthropicClient();
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  const result = await runStep(getDb(), client, LANGUAGE_ID, today);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }
  return NextResponse.json({ step: result.step });
}
