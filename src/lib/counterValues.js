const SENTENCE_TOTAL = 22000;
const LANGUAGE_TOTAL = 118;

export function getCounterValues(progress) {
  const boundedProgress = Math.min(1, Math.max(0, progress));
  return {
    sentences: Math.round(SENTENCE_TOTAL * boundedProgress),
    languages: Math.round(LANGUAGE_TOTAL * boundedProgress),
  };
}
