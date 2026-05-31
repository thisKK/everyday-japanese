"use client";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  onAdd: (input: {
    term: string;
    reading: string;
    meaning: string;
    category?: string;
  }) => Promise<boolean>;
}

export default function AddWordDialog({ onAdd }: Props) {
  const [open, setOpen] = useState(false);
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
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="glass rounded-md border border-white/15 px-4 py-2 text-sm font-medium text-star hover:bg-white/10">
        + Add word
      </DialogTrigger>
      <DialogContent className="glass border-white/15 text-star">
        <DialogHeader>
          <DialogTitle>Add a word to your universe</DialogTitle>
        </DialogHeader>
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
      </DialogContent>
    </Dialog>
  );
}
