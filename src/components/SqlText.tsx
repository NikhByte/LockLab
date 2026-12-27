// Long statements wrap between clauses, never in the middle of a condition.
const CLAUSES = /\s(?=(?:FROM|WHERE|SET|VALUES|AND|FOR UPDATE)\b)/;

// Keywords fade back so table names and numbers stand out.
export function SqlText({ sql }: { sql: string }) {
  return (
    <code className="font-mono text-sm leading-5.5 wrap-anywhere">
      {sql.split(CLAUSES).map((clause, i) => (
        <span key={i}>
          {i > 0 && ' '}
          <span className="inline-block max-w-full">
            {clause.split(/\b([A-Z]{2,})\b/).map((part, j) => (
              j % 2 === 1 ? <span key={j} className="text-muted">{part}</span> : part
            ))}
          </span>
        </span>
      ))}
    </code>
  );
}
