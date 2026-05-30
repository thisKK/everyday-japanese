"use client";
import { useEffect, useState } from "react";
import type { KnownItem } from "@/lib/types";

const EMPTY = { term: "", reading: "", meaning: "" };

export default function WordsPage() {
  const [items, setItems] = useState<KnownItem[]>([]);
  const [form, setForm] = useState(EMPTY);

  async function load() {
    const res = await fetch("/api/known");
    const data = await res.json();
    setItems(data.items ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!form.term || !form.reading || !form.meaning) return;
    await fetch("/api/known", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setForm(EMPTY);
    load();
  }

  async function remove(id: number) {
    await fetch(`/api/known/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      <h1>My Words</h1>
      <form onSubmit={add} className="card">
        <input
          placeholder="Term (e.g. 猫)"
          value={form.term}
          onChange={(e) => setForm({ ...form, term: e.target.value })}
        />{" "}
        <input
          placeholder="Reading (e.g. neko)"
          value={form.reading}
          onChange={(e) => setForm({ ...form, reading: e.target.value })}
        />{" "}
        <input
          placeholder="Meaning (e.g. cat)"
          value={form.meaning}
          onChange={(e) => setForm({ ...form, meaning: e.target.value })}
        />{" "}
        <button type="submit">Add</button>
      </form>

      <ul>
        {items.map((k) => (
          <li key={k.id}>
            {k.term} ({k.reading}) — {k.meaning} <small>[{k.source}]</small>{" "}
            <button onClick={() => remove(k.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
