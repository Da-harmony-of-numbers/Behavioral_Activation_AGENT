import { useWindowDimensions } from 'react-native';
import { breakpoints, layout, light, type Breakpoint } from './tokens';

export * from './tokens';
export * from './korean';

// 현재 적용 중인 색 체계. 다크 모드 전환은 tokens.ts의 설명을 참고합니다.
export const colors = light;

// 너비에 따른 중단점과 여백·최대 너비·컬럼 수.
export function useLayout() {
  const { width } = useWindowDimensions();
  const breakpoint: Breakpoint =
    width >= breakpoints.expanded ? 'expanded' : width >= breakpoints.medium ? 'medium' : 'compact';
  return { breakpoint, width, ...layout[breakpoint] };
}
