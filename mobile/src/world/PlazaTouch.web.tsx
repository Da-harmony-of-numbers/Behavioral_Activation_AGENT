import { useRef } from 'react';

export default function PlazaTouch({
  onTap,
  onSwipe,
}: {
  onTap: (x: number, y: number) => void;
  onSwipe: () => void;
}) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  return (
    <div
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, touchAction: 'pan-y', cursor: 'pointer' }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onPointerUp={(event) => {
        const origin = start.current;
        start.current = null;
        if (!origin || origin.id !== event.pointerId) return;
        const dx = event.clientX - origin.x,
          dy = event.clientY - origin.y;
        if (dx < -48 && -dx > Math.abs(dy) * 1.5) {
          onSwipe();
          return;
        }
        if (Math.hypot(dx, dy) > 10) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (box.width && box.height)
          onTap((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
      }}
    />
  );
}
