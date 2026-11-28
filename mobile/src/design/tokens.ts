// 파운데이션 토큰. lunit.io의 구성(흰 바탕, 먹색 글자, 검정 필 버튼, 강조색 하나, 얇은 선, 큰 여백)을
// 느루의 색(라벤더·복숭아·금빛)으로 옮겼습니다. 설계 근거는 docs/design/design-direction.md에 있습니다.

// 원색 팔레트. 화면에서는 아래의 의미 토큰(light/dark)만 사용합니다.
export const palette = {
  white: '#FFFFFF',
  canvas: '#F5F2E9',
  paper: '#FDFBF5',
  black: '#111111',
  gray50: '#F7F8FA',
  gray100: '#EFF0F4', // lunit.io 표면 회색
  gray200: '#E3E5EA',
  gray400: '#9AA5A5',
  gray600: '#5F6B6B',
  ink: '#233232', // lunit.io 본문 글자색
  inkDeep: '#151515',
  lavender: '#B6A6C4', // 느루
  lavenderSoft: '#EFEAF3',
  lavenderTint: '#CBB8DA',
  plum: '#5E4A74',
  peach: '#F2BFA1',
  gold: '#E8C376',
  green: '#56C14D', // lunit.io 보조색
  greenDeep: '#1E7F43',
  greenSoft: '#E8F6EC',
  greenTint: '#7BD38F',
  yellow: '#FFC205',
  yellowDeep: '#8A5A00',
  yellowSoft: '#FFF5D6',
  yellowTint: '#FFD75E',
  red: '#B3261E',
  redSoft: '#FCEBE9',
  redTint: '#FF8A80',
  teal: '#00C9EA',
} as const;

export type ColorScheme = {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceDark: string;
  textStrong: string;
  text: string;
  textMuted: string;
  textOnDark: string;
  textOnDarkMuted: string;
  line: string;
  lineStrong: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  peach: string;
  gold: string;
  success: string;
  successFill: string;
  successSoft: string;
  warning: string;
  warningFill: string;
  warningSoft: string;
  error: string;
  errorSoft: string;
  overlay: string;
  focus: string;
};

// 밝은 모드. 대비는 본문 13.3:1, 보조 글자 5.5:1, 흰 글자·검정 버튼 18.9:1, 자두 글자·연한 라벤더 6.6:1,
// 성공 5.0:1, 경고 5.4:1, 오류 5.7:1 (docs/design/design-direction.md §2).
export const light: ColorScheme = {
  background: palette.white,
  surface: palette.white,
  surfaceMuted: palette.gray100,
  surfaceDark: palette.ink,
  textStrong: palette.inkDeep,
  text: palette.ink,
  textMuted: palette.gray600,
  textOnDark: palette.white,
  textOnDarkMuted: '#B8C2C2',
  line: palette.gray200,
  lineStrong: palette.ink,
  primary: palette.black,
  primaryPressed: '#2B2B2B',
  onPrimary: palette.white,
  accent: palette.lavender,
  accentStrong: palette.plum,
  accentSoft: palette.lavenderSoft,
  peach: palette.peach,
  gold: palette.gold,
  success: palette.greenDeep,
  successFill: palette.green,
  successSoft: palette.greenSoft,
  warning: palette.yellowDeep,
  warningFill: palette.yellow,
  warningSoft: palette.yellowSoft,
  error: palette.red,
  errorSoft: palette.redSoft,
  overlay: 'rgba(21, 21, 21, 0.45)',
  focus: palette.plum,
};

// 어두운 모드 토큰. 값은 준비되어 있고, 화면 전환은 app.json의 userInterfaceStyle을 automatic으로 바꾼 뒤
// 정적 StyleSheet를 훅 기반으로 옮기는 후속 작업입니다.
export const dark: ColorScheme = {
  background: palette.inkDeep,
  surface: '#1E2424',
  surfaceMuted: palette.ink,
  surfaceDark: '#0C0F0F',
  textStrong: palette.white,
  text: '#E6EAEA',
  textMuted: palette.gray400,
  textOnDark: palette.white,
  textOnDarkMuted: '#B8C2C2',
  line: '#2F3A3A',
  lineStrong: '#E6EAEA',
  primary: palette.white,
  primaryPressed: '#D9DDDD',
  onPrimary: palette.inkDeep,
  accent: palette.lavender,
  accentStrong: palette.lavenderTint,
  accentSoft: '#2C2634',
  peach: palette.peach,
  gold: palette.gold,
  success: palette.greenTint,
  successFill: palette.green,
  successSoft: '#1C2F23',
  warning: palette.yellowTint,
  warningFill: palette.yellow,
  warningSoft: '#3A2F10',
  error: palette.redTint,
  errorSoft: '#3B1F1D',
  overlay: 'rgba(0, 0, 0, 0.6)',
  focus: palette.lavenderTint,
};

export const schemes = { light, dark } as const;

// 서체. lunit.io의 Lexend·ClashGrotesk(가는 굵기의 산세리프)에 대응하는 한글 서체로 Pretendard(OFL)를 씁니다.
export const fontFamily = {
  light: 'Pretendard-Light',
  regular: 'Pretendard-Regular',
  medium: 'Pretendard-Medium',
  semibold: 'Pretendard-SemiBold',
} as const;

// 글자 크기 체계. 제목은 가늘고 크게, 본문은 16/24, 자간은 살짝 좁게(-0.1~-0.5).
export const type = {
  display: { fontFamily: fontFamily.light, fontSize: 34, lineHeight: 42, letterSpacing: -0.4 },
  title: { fontFamily: fontFamily.light, fontSize: 28, lineHeight: 36, letterSpacing: -0.3 },
  heading: { fontFamily: fontFamily.regular, fontSize: 22, lineHeight: 30, letterSpacing: -0.2 },
  subheading: { fontFamily: fontFamily.medium, fontSize: 18, lineHeight: 26, letterSpacing: -0.1 },
  voice: { fontFamily: fontFamily.light, fontSize: 20, lineHeight: 30, letterSpacing: -0.1 },
  body: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 24, letterSpacing: -0.1 },
  bodyStrong: {
    fontFamily: fontFamily.semibold,
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: -0.1,
  },
  label: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  caption: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  stat: { fontFamily: fontFamily.light, fontSize: 40, lineHeight: 48, letterSpacing: -0.5 },
  button: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  buttonLarge: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
} as const;

// 간격. 4px 배수.
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  giant: 48,
  section: 64,
} as const;

// 모서리. 작은 표식 4, 입력·이미지 8, 카드 20, 버튼은 필(pill), 아바타는 원.
export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 20,
  pill: 999,
  circle: 9999,
} as const;

// 깊이. 기본은 평면이고 선으로 구분합니다. 떠 있는 요소(시트·토스트·대화상자)만 그림자를 가집니다.
export const elevation = {
  flat: 'none',
  raised: '0 4px 12px rgba(21, 21, 21, 0.08)',
  floating: '0 12px 28px rgba(21, 21, 21, 0.18)',
} as const;

// 반응형 중단점(너비 기준)과 레이아웃. compact는 휴대폰, medium은 큰 휴대폰·작은 태블릿, expanded는 태블릿 가로.
export type Breakpoint = 'compact' | 'medium' | 'expanded';
export const breakpoints = { medium: 600, expanded: 840 } as const;
export const layout: Record<Breakpoint, { gutter: number; maxWidth: number; columns: number }> = {
  compact: { gutter: 20, maxWidth: 560, columns: 4 },
  medium: { gutter: 24, maxWidth: 680, columns: 8 },
  expanded: { gutter: 32, maxWidth: 760, columns: 12 },
};

// 아이콘. 24 격자, 선 두께 1.5, 둥근 끝.
export const icon = { stroke: 1.5, size: { sm: 16, md: 20, lg: 24 } } as const;

// 움직임 시간(ms). 움직임 줄이기 설정에서는 0으로 취급합니다.
export const motion = { fast: 120, base: 200, slow: 320 } as const;

// 터치 영역 최소 크기.
export const touch = { min: 44, comfortable: 48 } as const;
