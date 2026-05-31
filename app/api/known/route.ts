import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listKnown, createKnown } from "@/lib/repo/known";

const LANGUAGE_ID = 1;

export async function GET() {
  const items = listKnown(getDb(), LANGUAGE_ID);
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const { term, reading, meaning, category } = body ?? {};
  if (!term || !reading || !meaning) {
    return NextResponse.json(
      { error: "term, reading, and meaning are required." },
      { status: 400 },
    );
  }
  const item = createKnown(getDb(), {
    language_id: LANGUAGE_ID,
    term,
    reading,
    meaning,
    source: "manual",
    category: category || "general",
  });
  return NextResponse.json({ item }, { status: 201 });
}
