import { touch, pressItem } from '../game/input.dll';

function Btn({
  label,
  k,
  className = '',
  onTap,
}: {
  label: string;
  k?: keyof typeof touch;
  className?: string;
  onTap?: () => void;
}) {
  const set = (v: boolean) => {
    if (k) touch[k] = v;
    if (v && onTap) onTap();
  };
  return (
    <button
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onPointerLeave={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto flex select-none items-center justify-center rounded-full border-2 border-white/60 bg-white/15 font-display text-white backdrop-blur-sm active:bg-white/40 ${className}`}
    >
      {label}
    </button>
  );
}

export function TouchControls() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-between p-4 pb-5">
      <div className="flex gap-3">
        <Btn label="◀" k="left" className="h-20 w-20 text-3xl" />
        <Btn label="▶" k="right" className="h-20 w-20 text-3xl" />
      </div>
      <div className="flex items-end gap-3">
        <Btn label="ITEM" onTap={pressItem} className="mb-14 h-16 w-16 text-xs" />
        <div className="flex flex-col gap-3">
          <Btn label="DRIFT" k="drift" className="h-16 w-16 text-xs" />
          <Btn label="BRAKE" k="brake" className="h-14 w-14 text-[10px]" />
        </div>
        <Btn label="GAS" k="gas" className="h-24 w-24 bg-lime-400/30 text-xl" />
      </div>
    </div>
  );
}
