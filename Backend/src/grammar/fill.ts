import { matchesAnswer, normalizeFillBlank } from '../lib/englishGrading';
import { check, type Card } from './content';

// Each pattern is one complete solution. Keep alternatives within each slot
// separate so parts from different solutions cannot be mixed.
export type FillPattern = string[][];
export function fillPatterns(card: Card): FillPattern[] | undefined {
  const stem = card.questionDisplay!.stem;
  const parts = stem.split(/_+/g);
  const slots = card.answer.answerSlots;
  const keys = (card.answer.aiKey ?? card.answer).acceptedAnswers;
  if (slots !== undefined) {
    check(Array.isArray(slots) && slots.length > 1 && slots.length === parts.length - 1 &&
      slots.every((slot, i) => slot?.position === i + 1 && Array.isArray(slot.acceptedAnswers) &&
        slot.acceptedAnswers.length && slot.acceptedAnswers.every(s => typeof s === 'string' && s.trim())),
      'Sai số ô hoặc thứ tự đáp án trong câu ' + stem);
    const pattern = slots.map(s => s.acceptedAnswers);
    check(keys.every(k => matchesFill(k, [pattern], [])), 'Khóa chấm không khớp từng ô trong câu ' + stem);
    return [pattern];
  }
  if (parts.length <= 2) return;
  check(parts.length === 3, 'Thiếu khóa theo từng ô trong câu ' + stem);
  // Four V9 verb questions provide the whole verb phrase. Remove the fixed
  // subject between blanks when present, otherwise split before the main verb.
  const between = ' ' + parts[1].trim() + ' ';
  return keys.map(key => {
    const i = key.toLowerCase().indexOf(between.toLowerCase());
    const cut = i > 0 ? i : key.lastIndexOf(' ');
    check(cut > 0 && cut < key.length - 1, 'Không tách được đáp án trong câu ' + stem);
    return [[key.slice(0, cut)], [key.slice(cut + (i > 0 ? between.length : 1))]];
  });
}

export function matchesFill(value: string, patterns: FillPattern[], accepted: string[]) {
  const fields = value.split(/\s*(?:\.{3}|—)\s*/);
  if (fields.length === 1) return matchesAnswer(value, null, accepted);
  return patterns.some(pattern => pattern.length === fields.length &&
    pattern.every((choices, i) => !!normalizeFillBlank(fields[i]) && matchesAnswer(fields[i], null, choices)));
}
