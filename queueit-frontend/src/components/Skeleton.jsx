export function CardSkeleton({ count = 3 }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div className="card skeleton-card" key={i}>
          <div className="skeleton-line" style={{ width: '55%', height: 16 }} />
          <div className="skeleton-line" style={{ width: '75%', height: 12, marginTop: 10 }} />
        </div>
      ))}
    </>
  );
}
