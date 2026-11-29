type PaperFilterProps = {
  id: string
  /** 클수록 잘게 일그러진다. */
  frequency: number
  /** 일그러지는 폭(px) */
  amount: number
  detail: number
  seed: number
}

function PaperFilter({ id, frequency, amount, detail, seed }: PaperFilterProps) {
  return (
    // 색 공간을 sRGB로 맞춰야 윤곽이 한쪽으로 밀리지 않는다.
    <filter
      id={id}
      x="-10%"
      y="-20%"
      width="120%"
      height="140%"
      colorInterpolationFilters="sRGB"
    >
      <feTurbulence
        type="fractalNoise"
        baseFrequency={frequency}
        numOctaves={detail}
        seed={seed}
      />
      <feDisplacementMap
        in="SourceGraphic"
        scale={amount}
        xChannelSelector="R"
        yChannelSelector="G"
      />
    </filter>
  )
}

/** surface-torn과 surface-cut이 쓰는 윤곽 필터. 문서에 한 번만 넣는다. */
export function PaperFilters() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute size-0">
      <defs>
        <PaperFilter id="paper-torn" frequency={0.045} amount={11} detail={4} seed={7} />
        <PaperFilter id="paper-torn-inner" frequency={0.06} amount={9} detail={4} seed={23} />
        <PaperFilter id="paper-cut" frequency={0.016} amount={3.5} detail={1} seed={4} />
        <PaperFilter id="paper-cut-alt" frequency={0.018} amount={3.5} detail={1} seed={31} />
      </defs>
    </svg>
  )
}
