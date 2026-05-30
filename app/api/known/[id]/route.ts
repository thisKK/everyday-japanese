import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { updateKnown, deleteKnown } from "@/lib/repo/known";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const { term, reading, meaning } = body ?? {};
  if (!term || !reading || !meaning) {
    return NextResponse.json(
      { error: "term, reading, and meaning are required." },
      { status: 400 },
    );
  }
  const item = updateKnown(getDb(), Number(id), { term, reading, meaning });
  if (!item) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ item });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ok = deleteKnown(getDb(), Number(id));
  if (!ok) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
