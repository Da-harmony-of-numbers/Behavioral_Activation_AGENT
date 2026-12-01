import { createFileRoute, notFound } from '@tanstack/react-router'
import { Panel } from '@/components/game/panel'
import { LookEditor } from '@/features/world/people/look-editor'
import { usePeople } from '@/features/world/people/people-store'
import { PeopleList } from '@/features/world/people/person-card'

/** 개발할 때만 여는 내 캐릭터 꾸미기 미리보기 */
export const Route = createFileRoute('/lab_/people')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: PeopleLab,
})

function PeopleLab() {
  const avatar = usePeople((state) => state.avatar)
  const setFace = usePeople((state) => state.setFace)
  const setStyle = usePeople((state) => state.setStyle)
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4">
      <Panel tone="torn" className="flex flex-col gap-4">
        <LookEditor look={avatar} onFace={setFace} onStyle={setStyle} />
      </Panel>
      <Panel tone="torn">
        <PeopleList onPick={() => {}} />
      </Panel>
    </main>
  )
}
