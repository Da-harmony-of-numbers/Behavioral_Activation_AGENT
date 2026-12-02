import { useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { useCallback, useEffect, useRef, useState } from 'react'
import { gameQuery } from '@/features/game/game-query'
import { newId } from '@/lib/id'
import { saveUtterances, startVoiceCall } from './chat.functions'
import { type Proposal, realtimeEventSchema, type Utterance } from './schemas'
import { type Effect, type Failure, idleVoice, step, type VoiceState } from './voice-machine'

type Parts = {
  peer: RTCPeerConnection
  channel: RTCDataChannel
  mic: MediaStream
  audio: HTMLAudioElement
  context: AudioContext | null
  frame: number
}

const FAILURE: Record<string, Failure> = {
  VOICE_UNAVAILABLE: 'unavailable',
  SUPPORT_HOLD: 'support',
}

/** ICE 후보를 다 모으거나 잠시 기다린 뒤 offer를 보낸다. */
function gathered(peer: RTCPeerConnection, ms = 2500) {
  if (peer.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise<void>((resolve) => {
    const done = () => {
      peer.removeEventListener('icegatheringstatechange', check)
      clearTimeout(timer)
      resolve()
    }
    const check = () => peer.iceGatheringState === 'complete' && done()
    const timer = setTimeout(done, ms)
    peer.addEventListener('icegatheringstatechange', check)
  })
}

/**
 * 캐릭터와의 음성 통화. 시작을 누른 뒤에만 마이크 권한을 묻고, 화면을 떠나면 마이크를 놓는다.
 * level은 캐릭터 목소리의 크기(0~1)이고, 말할 때만 움직인다. 매 프레임 바뀌므로 ref로 준다.
 */
export function useVoiceCall(onProposal: (proposal: Proposal) => void) {
  const [state, setState] = useState<VoiceState>(idleVoice)
  const current = useRef(state)
  const level = useRef(0)
  const generation = useRef(0)
  const parts = useRef<Parts | null>(null)
  const proposalRef = useRef(onProposal)
  proposalRef.current = onProposal
  const queue = useRef<Utterance[]>([])
  const flushing = useRef(false)
  const offer = useServerFn(startVoiceCall)
  const record = useServerFn(saveUtterances)
  const queryClient = useQueryClient()

  const update = useCallback((next: VoiceState) => {
    current.current = next
    setState(next)
  }, [])

  const release = useCallback(() => {
    generation.current += 1
    const p = parts.current
    parts.current = null
    level.current = 0
    if (!p) return
    cancelAnimationFrame(p.frame)
    p.channel.close()
    p.peer.close()
    for (const track of p.mic.getTracks()) track.stop()
    p.audio.pause()
    p.audio.srcObject = null
    void p.context?.close()
  }, [])

  const stop = useCallback(
    (failure?: Failure) => {
      release()
      update(failure ? { ...idleVoice, phase: 'failed', failure } : idleVoice)
    },
    [release, update],
  )

  // 자막은 차례대로 하나씩 보낸다. 같은 발화는 서버가 한 번만 저장한다.
  const flush = useCallback(async () => {
    if (flushing.current) return
    flushing.current = true
    try {
      while (queue.current.length) {
        const batch = queue.current.splice(0, 20)
        const result = await record({ data: { requestId: newId(), utterances: batch } })
        if (!result.ok) continue
        queryClient.setQueryData(gameQuery.queryKey, result.game)
        if (result.game.support.hold) stop('support')
      }
    } catch {
      // 연결이 끊겨 못 보낸 자막은 이 통화에서 버린다. 대화 화면에는 저장된 것만 보인다.
    } finally {
      flushing.current = false
    }
  }, [queryClient, record, stop])

  const apply = useCallback(
    (effects: Effect[]) => {
      for (const effect of effects) {
        if (effect.kind === 'send') {
          const channel = parts.current?.channel
          if (channel?.readyState === 'open') channel.send(JSON.stringify(effect.event))
        } else if (effect.kind === 'save') {
          queue.current.push(effect.utterance)
          void flush()
        } else proposalRef.current(effect.proposal)
      }
    },
    [flush],
  )

  const meter = useCallback((p: Parts, stream: MediaStream) => {
    const context = new AudioContext()
    p.context = context
    const analyser = context.createAnalyser()
    analyser.fftSize = 512
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    const tick = () => {
      analyser.getByteTimeDomainData(samples)
      let sum = 0
      for (const value of samples) sum += ((value - 128) / 128) ** 2
      // 자기 목소리가 나올 때만 움직이고, 듣는 동안에는 입을 닫는다.
      const target =
        current.current.phase === 'speaking'
          ? Math.min(1, Math.sqrt(sum / samples.length) * 6)
          : 0
      level.current += (target - level.current) * (target > level.current ? 0.5 : 0.18)
      p.frame = requestAnimationFrame(tick)
    }
    p.frame = requestAnimationFrame(tick)
  }, [])

  const start = useCallback(async () => {
    if (parts.current || current.current.phase === 'connecting') return
    const attempt = ++generation.current
    update({ ...idleVoice, phase: 'connecting' })
    let mic: MediaStream
    try {
      mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
    } catch {
      if (generation.current === attempt) stop('permission')
      return
    }
    if (generation.current !== attempt) {
      for (const track of mic.getTracks()) track.stop()
      return
    }
    const peer = new RTCPeerConnection()
    const audio = new Audio()
    audio.autoplay = true
    const channel = peer.createDataChannel('oai-events')
    const p: Parts = { peer, channel, mic, audio, context: null, frame: 0 }
    parts.current = p
    for (const track of mic.getAudioTracks()) peer.addTrack(track, mic)
    peer.ontrack = (event) => {
      const [stream] = event.streams
      if (parts.current !== p || !stream) return
      audio.srcObject = stream
      meter(p, stream)
    }
    peer.onconnectionstatechange = () => {
      if (parts.current !== p) return
      if (['failed', 'disconnected', 'closed'].includes(peer.connectionState))
        stop('connection')
    }
    channel.onopen = () => {
      if (parts.current !== p) return
      const now = current.current
      if (now.phase === 'connecting') update({ ...now, phase: 'listening' })
    }
    channel.onmessage = (message) => {
      if (parts.current !== p) return
      let raw: unknown
      try {
        raw = JSON.parse(String(message.data))
      } catch {
        return
      }
      const event = realtimeEventSchema.safeParse(raw)
      if (!event.success) return
      const [next, effects] = step(current.current, event.data)
      update(next)
      apply(effects)
    }
    try {
      await peer.setLocalDescription(await peer.createOffer())
      await gathered(peer)
      if (parts.current !== p) return
      const result = await offer({ data: { sdp: peer.localDescription?.sdp ?? '' } })
      if (parts.current !== p) return
      if (!result.ok) {
        stop(FAILURE[result.code] ?? 'connection')
        return
      }
      await peer.setRemoteDescription({ type: 'answer', sdp: result.sdp })
    } catch {
      if (parts.current === p) stop('connection')
    }
  }, [apply, meter, offer, stop, update])

  const toggleMute = useCallback(() => {
    const p = parts.current
    if (!p) return
    const muted = !current.current.muted
    for (const track of p.mic.getAudioTracks()) track.enabled = !muted
    update({ ...current.current, muted })
  }, [update])

  // 대화를 닫거나, 문자로 바꾸거나, 다른 탭으로 가면 마이크와 연결을 놓는다.
  useEffect(() => release, [release])

  return { state, level, start, stop: () => stop(), toggleMute }
}
