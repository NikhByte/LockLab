// Keywords fade back so table names and numbers stand out.
export function SqlText({ sql }: { sql: string }) {
  return (
    <code className="font-mono text-[13px] leading-5 wrap-anywhere">
      {sql.split(/\b([A-Z]{2,})\b/).map((part, i) => (
        i % 2 === 1 ? <span key={i} className="text-muted">{part}</span> : part
      ))}
    </code>
  );
}
