import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { absorbStep } from "@/lib/service";

export async function POST(req: Request) {
  const body = await req.json();
  const stepId = Number(body?.step_id);
  if (!stepId) {
    return NextResponse.json(
      { error: "step_id is required." },
      { status: 400 },
    );
  }
  const item = absorbStep(getDb(), stepId);
  if (!item)
    return NextResponse.json({ error: "Step not found." }, { status: 404 });
  return NextResponse.json({ item }, { status: 201 });
}
