import {
  type Preset,
  type Proposal,
  proposalSchema,
  type RealtimeEvent,
  type Utterance,
} from './schemas'
import { presetFor } from './expression'

export type Phase = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'failed'
export type Failure = 'permission' | 'connection' | 'unavailable' | 'support'

/** 생성 완료와 실제 재생 완료를 구분한다. */
type Reply = {
  id: string
  item: string | null
  text: string
  final: string | null
  playing: boolean
}

export type VoiceState = {
  phase: Phase
  failure: Failure | null
  muted: boolean
  reply: Reply | null
  /** 자막. 답이 끝나도 다음 답이 올 때까지 남긴다. */
  caption: string
  preset: Preset
  /** 끊긴 답. 늦게 오는 이벤트를 버린다. */
  dropped: string[]
  /** 이미 저장을 요청한 발화. 재연결로 같은 이벤트가 와도 한 번만 남긴다. */
  saved: string[]
}

export type Effect =
  | { kind: 'send'; event: Record<string, unknown> }
  | { kind: 'save'; utterance: Utterance }
  | { kind: 'propose'; proposal: Proposal }

export const idleVoice: VoiceState = {
  phase: 'idle',
  failure: null,
  muted: false,
  reply: null,
  caption: '',
  preset: 'calm',
  dropped: [],
  saved: [],
}

function save(state: VoiceState, utterance: Utterance, effects: Effect[]): VoiceState {
  if (state.saved.includes(utterance.id)) return state
  effects.push({ kind: 'save', utterance })
  return { ...state, saved: [...state.saved, utterance.id] }
}

/** WebRTC의 VAD가 미재생 오디오를 자른다. 화면에서도 해당 답의 자막과 동작을 끝낸다. */
function interrupt(state: VoiceState, reply: Reply, effects: Effect[]): VoiceState {
  const next: VoiceState = {
    ...state,
    reply: null,
    phase: 'listening',
    caption: '',
    preset: 'calm',
    dropped: [...state.dropped, reply.id],
  }
  return reply.item
    ? save(
        next,
        { id: reply.item, role: 'assistant_interrupted', text: '말하다 멈췄어요' },
        effects,
      )
    : next
}

/**
 * Realtime 이벤트 하나로 다음 상태와 할 일을 정한다. 화면과 연결을 모르는 순수 함수다.
 * 듣기, 생각, 말하기는 통화 상태가 정하고, 답의 태도(preset)는 답의 내용이 정한다.
 */
export function step(state: VoiceState, event: RealtimeEvent): [VoiceState, Effect[]] {
  const effects: Effect[] = []
  if (state.phase === 'idle' || state.phase === 'failed') return [state, effects]
  const reply = state.reply
  const ours = !!reply && event.response_id === reply.id && !state.dropped.includes(reply.id)

  switch (event.type) {
    case 'session.created':
    case 'session.updated':
      return [state.phase === 'connecting' ? { ...state, phase: 'listening' } : state, effects]

    case 'input_audio_buffer.speech_started': {
      const next: VoiceState = { ...state, phase: 'listening' }
      return [
        reply && !state.dropped.includes(reply.id) ? interrupt(next, reply, effects) : next,
        effects,
      ]
    }

    case 'input_audio_buffer.speech_stopped':
      return [{ ...state, phase: 'thinking' }, effects]

    case 'conversation.item.input_audio_transcription.completed': {
      const text = event.transcript?.trim()
      if (!text || !event.item_id) return [state, effects]
      return [save(state, { id: event.item_id, role: 'user', text }, effects), effects]
    }

    case 'response.created': {
      const id = event.response?.id
      if (!id) return [state, effects]
      const fresh: Reply = { id, item: null, text: '', final: null, playing: false }
      const next: VoiceState = { ...state, reply: fresh, caption: '', preset: 'calm' }
      // 도구를 부른 뒤에는 앞 답의 소리가 끝나기 전에 다음 답이 시작되고, 재생 완료는 마지막 답에만 온다.
      // 다 만들어진 앞 답은 여기서 기록한다.
      const finished =
        reply && !state.dropped.includes(reply.id) ? reply.final?.trim() : undefined
      if (!reply || !finished) return [next, effects]
      return [
        save(next, { id: reply.item ?? reply.id, role: 'assistant', text: finished }, effects),
        effects,
      ]
    }

    case 'response.output_audio_transcript.delta': {
      if (!ours || !reply) return [state, effects]
      const text = reply.text + (event.delta ?? '')
      const item = event.item_id ?? reply.item
      return [
        { ...state, reply: { ...reply, text, item }, caption: text, preset: presetFor(text) },
        effects,
      ]
    }

    case 'response.output_audio_transcript.done': {
      if (!ours || !reply) return [state, effects]
      const final = event.transcript ?? reply.text
      return [
        {
          ...state,
          reply: { ...reply, final, item: event.item_id ?? reply.item },
          caption: final,
        },
        effects,
      ]
    }

    case 'output_audio_buffer.started':
      if (!ours || !reply) return [state, effects]
      return [{ ...state, phase: 'speaking', reply: { ...reply, playing: true } }, effects]

    case 'output_audio_buffer.stopped': {
      // 생성이 끝난 것과 소리가 끝난 것은 다르다. 다 들린 뒤에야 입을 닫고 기록한다.
      if (!ours || !reply) return [state, effects]
      const text = (reply.final ?? reply.text).trim()
      const next: VoiceState = { ...state, phase: 'listening', reply: null }
      const id = reply.item ?? reply.id
      return [text ? save(next, { id, role: 'assistant', text }, effects) : next, effects]
    }

    case 'output_audio_buffer.cleared':
      return [ours && reply ? interrupt(state, reply, effects) : state, effects]

    case 'response.done': {
      const done = event.response
      if (!done || !reply || done.id !== reply.id || state.dropped.includes(reply.id))
        return [state, effects]
      if (done.status === 'cancelled') return [interrupt(state, reply, effects), effects]
      // 소리 없이 끝난 답(도구 호출만 한 답)이면 다시 듣는다.
      if (
        !reply.playing &&
        !reply.item &&
        !done.output?.some((item) => item.type === 'message')
      )
        return [{ ...state, phase: 'listening', reply: null }, effects]
      return [state, effects]
    }

    case 'response.function_call_arguments.done': {
      if (!ours || event.name !== 'propose_action' || !event.call_id) return [state, effects]
      let parsed: ReturnType<typeof proposalSchema.safeParse> | null = null
      try {
        parsed = proposalSchema.safeParse(JSON.parse(event.arguments ?? '{}'))
      } catch {
        parsed = null
      }
      if (parsed?.success) effects.push({ kind: 'propose', proposal: parsed.data })
      effects.push(
        {
          kind: 'send',
          event: {
            type: 'conversation.item.create',
            item: {
              type: 'function_call_output',
              call_id: event.call_id,
              output: JSON.stringify({ shown: !!parsed?.success }),
            },
          },
        },
        { kind: 'send', event: { type: 'response.create' } },
      )
      return [state, effects]
    }
  }
  return [state, effects]
}
