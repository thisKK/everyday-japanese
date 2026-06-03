"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  onAdd: (input: {
    term: string;
    reading: string;
    meaning: string;
    category?: string;
  }) => Promise<boolean>;
  onDone: () => void;
}

// The add-word form, hosted inside a bottom sheet. Closes the sheet on success.
export default function AddWordForm({ onAdd, onDone }: Props) {
  const [form, setForm] = useState({
    term: "",
    reading: "",
    meaning: "",
    category: "general",
  });

  async function submit() {
    if (!form.term || !form.reading || !form.meaning) return;
    const ok = await onAdd(form);
    if (ok) {
      setForm({ term: "", reading: "", meaning: "", category: "general" });
      onDone();
    }
  }

  return (
    <div className="space-y-3">
      <Input
        placeholder="Term (e.g. 猫)"
        value={form.term}
        onChange={(e) => setForm({ ...form, term: e.target.value })}
      />
      <Input
        placeholder="Reading (e.g. neko)"
        value={form.reading}
        onChange={(e) => setForm({ ...form, reading: e.target.value })}
      />
      <Input
        placeholder="Meaning (e.g. cat)"
        value={form.meaning}
        onChange={(e) => setForm({ ...form, meaning: e.target.value })}
      />
      <Input
        placeholder="Category (e.g. animals)"
        value={form.category}
        onChange={(e) => setForm({ ...form, category: e.target.value })}
      />
      <Button onClick={submit} className="w-full bg-accent text-white">
        Add to universe
      </Button>
    </div>
  );
}
