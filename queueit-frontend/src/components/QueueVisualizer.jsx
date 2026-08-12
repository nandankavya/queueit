// Renders the queue as a physical-feeling row of ticket stubs instead of a bare
// number. `count` waiting, `yourPosition` (0-indexed, null if not applicable)
// highlighted in accent, position 0 pulses as "up next".

export default function QueueVisualizer({ count, yourPosition = null, max = 10 }) {
  const shown = Math.min(count, max);
  const overflow = count - shown;

  if (count === 0) {
    return (
      <div className="qviz-empty">
        <span className="qviz-empty-dot" /> Queue is clear right now
      </div>
    );
  }

  return (
    <div className="qviz-row">
      {Array.from({ length: shown }).map((_, i) => {
        const isYou = yourPosition === i;
        const isNext = i === 0;
        return (
          <div
            key={i}
            className={`qviz-stub ${isYou ? 'you' : ''} ${isNext ? 'next' : ''}`}
            title={isYou ? 'Your position' : isNext ? 'Up next' : `${i + 1} in line`}
          >
            <span className="qviz-stub-hole" />
          </div>
        );
      })}
      {overflow > 0 && <div className="qviz-overflow">+{overflow}</div>}
    </div>
  );
}
