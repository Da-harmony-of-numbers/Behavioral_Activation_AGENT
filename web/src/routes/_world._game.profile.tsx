import { createFileRoute } from '@tanstack/react-router'

/** 시트는 _world._game.tsx에서 그린다. 이 파일은 주소만 담당한다. */
export const Route = createFileRoute('/_world/_game/profile')({ component: () => null })
