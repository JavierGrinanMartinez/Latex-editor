import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface SplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialRatio?: number;
  minRatio?: number;
  maxRatio?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function SplitPane({
  left,
  right,
  initialRatio = 0.5,
  minRatio = 0.25,
  maxRatio = 0.75,
}: SplitPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ratio, setRatio] = useState<number>(() =>
    clamp(initialRatio, minRatio, maxRatio)
  );
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) {
      return;
    }

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (event: PointerEvent) => {
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) {
        return;
      }
      const nextRatio = (event.clientX - rect.left) / rect.width;
      setRatio(clamp(nextRatio, minRatio, maxRatio));
    };

    const stopDragging = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [isDragging, minRatio, maxRatio]);

  const leftPercentage = `${ratio * 100}%`;
  const rightPercentage = `${(1 - ratio) * 100}%`;

  return (
    <div
      ref={containerRef}
      className={`split-pane${isDragging ? ' split-pane--dragging' : ''}`}
    >
      <section className="split-pane__pane" style={{ width: leftPercentage }}>
        {left}
      </section>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Redimensionar paneles"
        aria-valuenow={Math.round(ratio * 100)}
        aria-valuemin={Math.round(minRatio * 100)}
        aria-valuemax={Math.round(maxRatio * 100)}
        tabIndex={0}
        className="split-pane__divider"
        onPointerDown={handlePointerDown}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            setRatio((current) => clamp(current - 0.02, minRatio, maxRatio));
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            setRatio((current) => clamp(current + 0.02, minRatio, maxRatio));
          }
        }}
      />
      <section className="split-pane__pane" style={{ width: rightPercentage }}>
        {right}
      </section>
    </div>
  );
}
