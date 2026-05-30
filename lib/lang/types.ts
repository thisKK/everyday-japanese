export interface LanguagePack {
  code: string;
  name: string;
  /** Label for the phonetic reading column, e.g. "Rōmaji" or "Pinyin". */
  readingLabel: string;
  /** Language-specific guidance injected into the AI prompt. */
  promptHints: string;
}
