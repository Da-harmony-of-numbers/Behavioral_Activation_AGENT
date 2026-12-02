import { RadioGroup, RadioItem } from '@/components/ui/radio-group'
import {
  CHOICES,
  type Face,
  faceSchema,
  HAIR_COLOR,
  hairSchema,
  type Look,
  OUTFIT,
  outfitSchema,
  propSchema,
  SKIN,
  type Style,
} from './looks'
import { PersonPreview } from './person-preview'

type LookEditorProps = {
  look: Look
  /** 내 캐릭터만 얼굴을 고친다. 얼굴은 마을의 모든 사람이 함께 쓴다. */
  onFace?: (patch: Partial<Face>) => void
  onStyle: (patch: Partial<Style>) => void
}

/** 생김새를 고르는 칸. 고를 때마다 위의 3D 모습이 바로 바뀌고 손을 들어 기뻐한다. */
export function LookEditor({ look, onFace, onStyle }: LookEditorProps) {
  const { face, style } = look
  return (
    <div className="flex flex-col gap-4">
      <PersonPreview look={look} />
      {onFace && (
        <>
          <Row label="피부색">
            <Swatches
              label="피부색"
              colors={SKIN}
              value={face.skin}
              onChange={(skin) => onFace({ skin })}
            />
          </Row>
          <Row label="눈">
            <Choices
              label="눈"
              names={CHOICES.eyes}
              value={face.eyes}
              onChange={(eyes) => onFace({ eyes: faceSchema.shape.eyes.parse(eyes) })}
            />
          </Row>
          <Row label="눈썹">
            <Choices
              label="눈썹"
              names={CHOICES.brows}
              value={face.brows}
              onChange={(brows) => onFace({ brows: faceSchema.shape.brows.parse(brows) })}
            />
          </Row>
          <Row label="입">
            <Choices
              label="입"
              names={CHOICES.mouth}
              value={face.mouth}
              onChange={(mouth) => onFace({ mouth: faceSchema.shape.mouth.parse(mouth) })}
            />
          </Row>
          <Row label="볼터치">
            <Choices
              label="볼터치"
              names={{ yes: '있음', no: '없음' }}
              value={face.blush ? 'yes' : 'no'}
              onChange={(blush) => onFace({ blush: blush === 'yes' })}
            />
          </Row>
        </>
      )}
      <Row label="머리 모양">
        <Choices
          label="머리 모양"
          names={CHOICES.hair}
          value={style.hair}
          onChange={(hair) => onStyle({ hair: hairSchema.parse(hair) })}
        />
      </Row>
      <Row label="머리색">
        <Swatches
          label="머리색"
          colors={HAIR_COLOR}
          value={style.hairColor}
          onChange={(hairColor) => onStyle({ hairColor })}
        />
      </Row>
      <Row label="옷 색">
        <Swatches
          label="옷 색"
          colors={Object.values(OUTFIT)}
          value={outfitSchema.options.indexOf(style.outfit)}
          onChange={(i) => onStyle({ outfit: outfitSchema.options[i]! })}
        />
      </Row>
      <Row label="소품">
        <Choices
          label="소품"
          names={CHOICES.prop}
          value={style.prop}
          onChange={(prop) => onStyle({ prop: propSchema.parse(prop) })}
        />
      </Row>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-lg">{label}</p>
      {children}
    </div>
  )
}

/** 이름이 있는 선택지. 칸이 많으면 여러 줄로 놓는다. */
function Choices({
  label,
  names,
  value,
  onChange,
}: {
  label: string
  names: Record<string, string>
  value: string
  onChange: (value: string) => void
}) {
  return (
    <RadioGroup
      aria-label={label}
      orientation="horizontal"
      className="flex-wrap"
      value={value}
      onValueChange={onChange}
    >
      {Object.entries(names).map(([id, name]) => (
        <RadioItem key={id} value={id} className="min-w-[30%] text-base">
          {name}
        </RadioItem>
      ))}
    </RadioGroup>
  )
}

/** 색 견본 선택지 */
function Swatches({
  label,
  colors,
  value,
  onChange,
}: {
  label: string
  colors: readonly string[]
  value: number
  onChange: (index: number) => void
}) {
  return (
    <RadioGroup
      aria-label={label}
      orientation="horizontal"
      className="flex-wrap"
      value={String(value)}
      onValueChange={(next) => onChange(Number(next))}
    >
      {colors.map((color, i) => (
        <RadioItem
          key={color}
          value={String(i)}
          aria-label={`${label} ${i + 1}`}
          className="min-w-[22%]"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" className="mx-auto block size-7">
            <circle cx="10" cy="10" r="9" fill={color} />
          </svg>
        </RadioItem>
      ))}
    </RadioGroup>
  )
}
