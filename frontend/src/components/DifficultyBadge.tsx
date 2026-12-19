import type { Difficulty } from "../types/api";

const LABELS: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

/** Colour is never the only signal: the label is always text. */
export function DifficultyBadge({ difficulty }: { difficulty: Difficulty | null }) {
  if (difficulty === null) {
    return <span className="badge badge--none">Not enough responses</span>;
  }
  return <span className={`badge badge--${difficulty}`}>{LABELS[difficulty]}</span>;
}
