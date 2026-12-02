import type { Segment } from '../lib/template';

/** 대본 한 줄. 빈칸은 강조하고, 비어 있으면 탭해서 채우도록 안내해요. */
export function ScriptText({ segments, onBlankTap }: { segments: Segment[]; onBlankTap?: (key: string) => void }) {
  return (
    <>
      {segments.map((s, i) =>
        s.kind === 'text' ? (
          <span key={i}>{s.text}</span>
        ) : onBlankTap ? (
          <button
            key={i}
            type="button"
            className={`blank ${s.filled ? 'blank--filled' : 'blank--empty'}`}
            onClick={() => onBlankTap(s.key)}
          >
            {s.text}
          </button>
        ) : (
          <span key={i} className={`blank ${s.filled ? 'blank--filled' : 'blank--empty'}`}>
            {s.text}
          </span>
        ),
      )}
    </>
  );
}
