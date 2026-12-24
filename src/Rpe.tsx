import type { Exercise } from "./types";
import { validRpe, type ExerciseRating } from "./lib/rpe";
import "./rpe.css";

const scale = Array.from({ length: 10 }, (_, i) => i + 1);
type Props = { exercise: Exercise; onChange: (value: number | null) => void };

export function RpeTarget({ exercise, onChange }: Props) {
  return (
    <label className="rpe-target">
      RPE cible
      <select
        aria-label={"RPE cible pour " + exercise.name}
        value={validRpe(exercise.targetRpe) ?? ""}
        onChange={(event) => onChange(validRpe(Number(event.target.value)))}
      >
        <option value="">Libre</option>
        {scale.map((n) => (
          <option key={n} value={n}>
            {n}/10
          </option>
        ))}
      </select>
    </label>
  );
}

export function RpeScale({ exercise, onChange }: Props) {
  const score = validRpe(exercise.rpe);
  return (
    <fieldset className="rpe-scale">
      <legend>Mon RPE · {score ? score + "/10" : "Facultatif"}</legend>
      <div>
        {scale.map((n) => (
          <button
            type="button"
            key={n}
            aria-label={n + " sur 10 pour " + exercise.name}
            aria-pressed={score === n}
            onClick={() => onChange(n === score ? null : n)}
          >
            {n}
          </button>
        ))}
      </div>
      <small>
        <span>1 · Très facile</span>
        <span>10 · Effort maximal</span>
      </small>
    </fieldset>
  );
}

export function RpeHistory({ rows }: { rows?: ExerciseRating[] }) {
  if (!rows?.length) return null;
  return (
    <details className="rpe-history">
      <summary>RPE par exercice</summary>
      {rows.map((row) => (
        <div key={row.id}>
          <strong>{row.name}</strong> ·{" "}
          {row.actual ? row.actual + "/10" : "Non noté"}
          {row.target ? " · cible " + row.target + "/10" : ""}
        </div>
      ))}
    </details>
  );
}
