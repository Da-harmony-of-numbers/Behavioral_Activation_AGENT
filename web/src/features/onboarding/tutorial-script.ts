import type { TutorialStage } from '@/features/game/tutorial-store'

/**
 * 처음 시작하는 과정에서 조력자(???)가 건네는 말. 단계마다 생물이 한 번씩 진화한다.
 * 말은 친절하고 상냥하게 쓰고, 마지막 줄 다음에 그 단계의 입력 칸이 나타난다.
 * 상태 확인 문항은 공식 서식 원문을 그대로 쓰므로 여기서는 앞뒤 안내만 한다.
 */
export type TutorialScene = {
  /** 이번 방문에서 이미 들었는지 기억하는 이름 */
  id: string
  stage: TutorialStage
  lines: string[]
}

/** 이름이 있으면 '○○님'으로, 없으면 '당신'으로 부른다. */
const call = (name: string) => (name.trim() ? `${name.trim()}님` : '당신')

export const TUTORIAL_SCRIPT = {
  /** 물속에서 깨어나 이름을 정한다. */
  name: (): TutorialScene => ({
    id: 'name',
    stage: 'protist',
    lines: [
      '…들리나요?',
      '괜찮아요. 천천히 눈을 떠도 돼요.',
      '여기는 깊고 따뜻한 물속이에요. 당신은 아주 오랫동안 이곳에서 조용히 쉬고 있었어요.',
      '저는… 음, 지금은 그냥 당신 곁의 작은 목소리라고 해 둘게요.',
      '우리, 서로 부를 이름부터 정해 볼까요?',
    ],
  }),
  /** 지느러미가 생기고, 하루의 반복되는 순간을 묻는다. */
  routine: (name: string): TutorialScene => ({
    id: 'routine',
    stage: 'fish',
    lines: [
      name.trim()
        ? `${call(name)}… 참 따뜻한 이름이에요. 반가워요.`
        : '이름은 나중에 정해도 괜찮아요. 반가워요.',
      '어머, 몸이 조금 달라졌어요! 지느러미가 생겼네요.',
      '이제 더 멀리 헤엄칠 수 있겠어요.',
      `${call(name)}의 하루에는 어떤 순간들이 자주 찾아오나요? 작은 시작을 함께 찾을 때 도움이 될 거예요.`,
    ],
  }),
  /** 물 밖으로 올라와 챙기고 싶은 영역을 고른다. */
  area: (name: string): TutorialScene => ({
    id: 'area',
    stage: 'amphibian',
    lines: [
      '와, 드디어 물 밖으로 한 발을 내디뎠어요!',
      '처음 맡아 보는 바람이죠? 낯설어도 괜찮아요. 제가 곁에 있을게요.',
      `${call(name)}, 요즘 일상에서 조금 더 챙기고 싶은 부분이 있나요?`,
    ],
  }),
  /** 단단한 비늘이 생기고, 그 영역에서 소중한 가치를 고른다. */
  value: (name: string): TutorialScene => ({
    id: 'value',
    stage: 'reptile',
    lines: [
      '단단한 비늘이 생겼어요. 이제 마른 땅도 씩씩하게 걸을 수 있겠어요.',
      `그 부분에서 ${call(name)}에게 정말 소중한 건 무엇인지 함께 떠올려 봐요.`,
      '정답은 없어요. 마음에 가까운 걸 고르고, 내 말로 고쳐도 좋아요.',
    ],
  }),
  /** 털이 자라고, 편한 방식을 고른다. */
  preference: (name: string): TutorialScene => ({
    id: 'preference',
    stage: 'mammal',
    lines: [
      '보송보송한 털이 자랐어요. 마음도 조금 포근해졌나요?',
      `${call(name)}이 편하게 해낼 수 있는 방식을 알면, 꼭 맞는 첫걸음을 찾을 수 있어요.`,
    ],
  }),
  /** 두 손을 쓰게 되고, 첫 목표를 정하러 간다. */
  readiness: (name: string): TutorialScene => ({
    id: 'readiness',
    stage: 'ape',
    lines: [
      '이제 두 손으로 무언가를 쥘 수 있게 되었어요. 정말 많이 왔어요.',
      `이 두 손으로 ${call(name)}의 첫걸음을 함께 찾아볼까요?`,
    ],
  }),
  /** 두 발로 선 첫 사람이 되어, 물웅덩이에 비친 내 모습을 꾸민다. */
  dress: (name: string): TutorialScene => ({
    id: 'dress',
    stage: 'human',
    lines: [
      '와… 두 발로 섰어요! 이제 정말 사람이 되었네요.',
      `물웅덩이에 ${call(name)}의 모습이 비쳐요. 마음에 드는 모습으로 꾸며 볼까요?`,
      '여기서 정한 얼굴은 앞으로 만날 마을 사람들도 조금씩 닮게 돼요. 언제든 다시 바꿀 수 있어요.',
    ],
  }),
  /** 서버가 상태 확인을 켠 경우에만 나온다. 문항은 공식 서식 원문 그대로다. */
  screening: (): TutorialScene => ({
    id: 'screening',
    stage: 'ape',
    lines: ['천천히, 하나씩 답해 주면 돼요.'],
  }),
  /** 석기 시대에 닿아 첫 행동을 정한다. */
  firstPlan: (name: string): TutorialScene => ({
    id: 'first-plan',
    stage: 'stone',
    lines: [
      '멋진 모습이에요.',
      `여기가 ${call(name)}의 첫 마을이 될 곳이에요. 아직은 텅 비어 있지만, 걸음마다 조금씩 채워질 거예요.`,
      '이제 첫 행동을 함께 정해 볼까요? 아주 작아도 충분해요.',
    ],
  }),
}
