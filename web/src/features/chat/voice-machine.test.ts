import { describe, expect, it } from 'vitest'
import type { RealtimeEvent } from './schemas'
import { presetFor } from './expression'
import { type Effect, idleVoice, step, type VoiceState } from './voice-machine'

function run(
  events: RealtimeEvent[],
  start: VoiceState = { ...idleVoice, phase: 'listening' },
) {
  let state = start
  const effects: Effect[] = []
  events.forEach((event) => {
    const [next, more] = step(state, event)
    state = next
    effects.push(...more)
  })
  return {
    state,
    effects,
    saved: effects.flatMap((e) => (e.kind === 'save' ? [e.utterance] : [])),
  }
}

const reply = (id: string, item: string, text: string): RealtimeEvent[] => [
  { type: 'response.created', response: { id } },
  {
    type: 'response.output_audio_transcript.delta',
    response_id: id,
    item_id: item,
    delta: text,
  },
  { type: 'output_audio_buffer.started', response_id: id },
]

describe('음성 통화 상태', () => {
  it('듣기, 생각, 말하기는 통화 이벤트가 정하고 다 들린 뒤에 답을 기록한다', () => {
    const { state, saved } = run([
      { type: 'input_audio_buffer.speech_started' },
      { type: 'input_audio_buffer.speech_stopped' },
      {
        type: 'conversation.item.input_audio_transcription.completed',
        item_id: 'u1',
        transcript: '발표 연습을 도와줬어',
      },
      ...reply('r1', 'a1', '어떤 일로 고마웠어요?'),
      {
        type: 'response.output_audio_transcript.done',
        response_id: 'r1',
        item_id: 'a1',
        transcript: '어떤 일로 고마웠어요?',
      },
    ])
    expect(state.phase).toBe('speaking')
    expect(state.preset).toBe('curious')
    expect(saved).toEqual([{ id: 'u1', role: 'user', text: '발표 연습을 도와줬어' }])
    const after = step(state, { type: 'output_audio_buffer.stopped', response_id: 'r1' })
    expect(after[0].phase).toBe('listening')
    expect(after[1]).toEqual([
      {
        kind: 'save',
        utterance: { id: 'a1', role: 'assistant', text: '어떤 일로 고마웠어요?' },
      },
    ])
  })

  it('WebRTC 끼어들기는 재생 위치를 중복 전송하지 않고 중단 표시만 남긴다', () => {
    const { state, effects, saved } = run([
      ...reply('r1', 'a1', '그럼 그날 같이 연습해 줘서'),
      { type: 'input_audio_buffer.speech_started' },
      // 늦게 오는 이벤트는 버린다.
      {
        type: 'response.function_call_arguments.done',
        response_id: 'r1',
        name: 'propose_action',
        call_id: 'cancelled-tool',
        arguments: JSON.stringify({ title: '취소한 행동', minutes: 1 }),
      },
      {
        type: 'response.output_audio_transcript.delta',
        response_id: 'r1',
        item_id: 'a1',
        delta: ' 고마웠어로',
      },
      { type: 'response.done', response: { id: 'r1', status: 'cancelled' } },
    ])
    expect(state.phase).toBe('listening')
    expect(state.caption).toBe('')
    expect(effects.map((effect) => effect.kind)).toEqual(['save'])
    expect(saved).toEqual([
      { id: 'a1', role: 'assistant_interrupted', text: '말하다 멈췄어요' },
    ])
  })

  it('생성 완료가 오디오보다 먼저 도착해도 재생이 끝난 답을 한 번 저장한다', () => {
    const { saved } = run([
      { type: 'response.created', response: { id: 'r' } },
      {
        type: 'response.done',
        response: { id: 'r', status: 'completed', output: [{ type: 'message' }] },
      },
      { type: 'output_audio_buffer.started', response_id: 'r' },
      {
        type: 'response.output_audio_transcript.done',
        response_id: 'r',
        item_id: 'a',
        transcript: '반가워요.',
      },
      { type: 'output_audio_buffer.stopped', response_id: 'r' },
    ])
    expect(saved).toEqual([{ id: 'a', role: 'assistant', text: '반가워요.' }])
  })

  it('도구를 부른 뒤 다음 답이 이어져도 앞 답을 기록한다', () => {
    const { saved } = run([
      ...reply('r1', 'a1', '잠깐만요, 작게 나눠 볼게요.'),
      {
        type: 'response.output_audio_transcript.done',
        response_id: 'r1',
        item_id: 'a1',
        transcript: '잠깐만요, 작게 나눠 볼게요.',
      },
      {
        type: 'response.function_call_arguments.done',
        response_id: 'r1',
        name: 'propose_action',
        call_id: 'c1',
        arguments: JSON.stringify({ title: '친구 이름 부르기', minutes: 3 }),
      },
      { type: 'response.done', response: { id: 'r1', status: 'completed' } },
      ...reply('r2', 'a2', '이름부터 불러 봐요.'),
      {
        type: 'response.output_audio_transcript.done',
        response_id: 'r2',
        item_id: 'a2',
        transcript: '이름부터 불러 봐요.',
      },
      // 재생 완료는 마지막 답에만 온다.
      { type: 'output_audio_buffer.stopped', response_id: 'r2' },
    ])
    expect(saved).toEqual([
      { id: 'a1', role: 'assistant', text: '잠깐만요, 작게 나눠 볼게요.' },
      { id: 'a2', role: 'assistant', text: '이름부터 불러 봐요.' },
    ])
  })

  it('같은 자막이 다시 와도 한 번만 저장한다', () => {
    const event: RealtimeEvent = {
      type: 'conversation.item.input_audio_transcription.completed',
      item_id: 'u1',
      transcript: '조금 더 짧게',
    }
    expect(run([event, event]).saved).toHaveLength(1)
  })

  it('행동 제안은 카드로 띄우고, 저장했다고 말하지 않도록 결과를 돌려준 뒤 이어서 말하게 한다', () => {
    const { effects } = run([
      { type: 'response.created', response: { id: 'r1' } },
      {
        type: 'response.function_call_arguments.done',
        response_id: 'r1',
        name: 'propose_action',
        call_id: 'c1',
        arguments: JSON.stringify({ title: '친구에게 고맙다고 문자하기', minutes: 3 }),
      },
    ])
    expect(effects[0]).toEqual({
      kind: 'propose',
      proposal: { title: '친구에게 고맙다고 문자하기', minutes: 3 },
    })
    expect(effects.slice(1).map((e) => e.kind === 'send' && e.event.type)).toEqual([
      'conversation.item.create',
      'response.create',
    ])
  })

  it('통화가 끝난 뒤의 이벤트는 무시한다', () => {
    expect(run([{ type: 'input_audio_buffer.speech_started' }], idleVoice).state).toBe(
      idleVoice,
    )
  })
})

describe('답의 태도', () => {
  it.each([
    ['어떤 일로 고마웠어요? 첫 문장을 같이 떠올려 볼까요?', 'encourage'],
    ['어떤 일로 고마웠어요?', 'curious'],
    ['괜찮아요. 오늘은 힘들었을 수 있어요.', 'empathy'],
    ['그럼 그날 같이 연습해 줘서 고마웠어로 시작해 볼까요?', 'encourage'],
    ['편하게 말씀하세요.', 'calm'],
  ])('%s → %s', (text, preset) => {
    expect(presetFor(text)).toBe(preset)
  })
})
