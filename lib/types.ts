export interface KnownItem {
  id: number;
  language_id: number;
  term: string;
  reading: string;
  meaning: string;
  source: "manual" | "expansion";
  category: string;
  learned_from_item_id: number | null;
  created_at: string;
}

export interface Step {
  id: number;
  language_id: number;
  step_date: string;
  type: "extend" | "branch";
  anchor_item_id: number;
  result_text: string;
  result_reading: string;
  result_translation: string;
  new_word: string;
  new_word_reading: string;
  new_word_meaning: string;
  explanation: string;
  category: string;
  absorbed: 0 | 1;
  created_at: string;
}

/** AI output for one expansion step, before persistence. */
export interface StepResult {
  type: "extend" | "branch";
  anchor_item_id: number;
  result_text: string;
  result_reading: string;
  result_translation: string;
  new_word: string;
  new_word_reading: string;
  new_word_meaning: string;
  explanation: string;
  category: string;
}
