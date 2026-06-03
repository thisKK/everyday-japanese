import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildUniverse } from "@/lib/universe";

const LANGUAGE_ID = 1;

export async function GET() {
  const now = new Date().toISOString().slice(0, 10);
  const universe = buildUniverse(getDb(), LANGUAGE_ID, now);
  return NextResponse.json(universe);
}
