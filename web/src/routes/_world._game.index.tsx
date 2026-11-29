import { createFileRoute } from '@tanstack/react-router'

/** 세계 탭은 배경의 세계만 보여준다. */
export const Route = createFileRoute('/_world/_game/')({ component: () => null })
