// Bake the surf once. The distant breakers and the water at the hull have
// different loop lengths so their crests rarely coincide in the same way.
function waterLoop(ctx: AudioContext, hull: boolean) {
  const rate = 24000
  const buffer = ctx.createBuffer(2, rate * (hull ? 7 : 23), rate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    let bass = 0, body = 0, spray = 0
    const overlap = 480, block = 120
    let lowGain = 0, highGain = 0, lowStep = 0, highStep = 0
    for (let i = 0; i < data.length + overlap; i++) {
      // Interpolate the slower wave envelopes between 5 ms control points.
      if (i % block === 0) {
        const t = i / data.length * Math.PI * 2
        const phase = (hull ? 13 : 4) * t + .68 * Math.sin(3 * t) + channel * .43
        const swell = .5 + .5 * Math.sin(phase)
        const crest = Math.max(0, Math.sin(phase - .64))
        const froth = (.65 + .35 * Math.sin(29 * t + channel)) * crest ** 3
        lowStep = (.18 + .27 * swell - lowGain) / block
        highStep = ((hull ? .045 + .12 * froth : .009 + .046 * froth) - highGain) / block
      }
      lowGain += lowStep
      highGain += highStep
      // Subtract adjacent low-pass bands to keep out rumble and harsh hiss.
      const n = Math.random() * 2 - 1
      bass += .015 * (n - bass)
      body += .082 * (n - body)
      spray += .49 * (n - spray)

      const low = (body - bass) * lowGain
      const high = (spray - body) * highGain
      // Equal-power crossfade across the loop boundary.
      if (i < data.length) data[i] = low + high
      else {
        const head = i - data.length
        const mix = head / overlap
        data[head] = Math.sqrt(mix) * data[head] + Math.sqrt(1 - mix) * (low + high)
      }
    }
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.start()
  return source
}

export type SeaCue = 'tern' | 'dive' | 'splash' | 'breath' | 'fluke' | 'bells'

const cues = {
  tern:   { length: .29, gap: 2.6, gain: .056 },
  dive:   { length: .55, gap: .27, gain: .59 },
  splash: { length: .92, gap: .42, gain: .81 },
  breath: { length: 2.1, gap: 3.2, gain: 1.05 },
  fluke:  { length: 1.6, gap: 2.1, gain: 1.12 },
  bells:  { length: 1.24, gap: 14, gain: .155 },
}

// Short mono samples, generated on first use. Pan after synthesis so one
// cached sample can serve both sides of the boat at different distances.
function cueBuffer(ctx: AudioContext, kind: SeaCue) {
  const rate = 24000, tau = Math.PI * 2
  const buffer = ctx.createBuffer(1, Math.round(rate * cues[kind].length), rate)
  const data = buffer.getChannelData(0)
  if (kind === 'bells') {
    // Loose metal pellets strike different shells in short, uneven clusters.
    // Each impact excites several independently damped, inharmonic resonances.
    for (const shake of [0, .27, .59]) {
      for (let j=0; j<6; j++) {
        const offset = Math.floor((shake + Math.random()*.116)*rate)
        const scale = .88 + Math.random()*.24
        const force = .07 + Math.random()*.13
        for (let i=offset; i<data.length; i++) {
          const t = (i-offset)/rate
          const p = tau*scale*t
          const ring = Math.sin(2137*p) + .71*Math.sin(3351*p) + .48*Math.sin(5698*p)
          data[i] += force * ring * Math.min(1,t*900) * Math.exp(-t*(12+j*3))
        }
      }
    }
    return buffer
  }
  let bass = 0, body = 0, spray = 0, phase = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate, u = i / data.length
    const noise = Math.random() * 2 - 1
    bass += .012 * (noise - bass)
    body += .077 * (noise - body)
    spray += .45 * (noise - spray)
    const low = body - bass, high = spray - body
    if (kind === 'tern') {
      // A quick upward catch, then a rough, falling whistle.
      const pitch = 1280 + 760 * (1 - Math.exp(-23*u)) - 980*u + 42*Math.sin(31*u)
      phase += tau * pitch / rate
      const call = Math.sin(phase + .27*Math.sin(49*u)) + .32*Math.sin(2*phase)
      data[i] = (call + .54*high) * (.8 + .2*Math.sin(57*u)) * Math.sin(Math.PI*u)**.65
    } else if (kind === 'breath') {
      // The low puff gives way to a longer plume of fine spray.
      const puff = (1 - Math.exp(-38*t)) * Math.exp(-4*t)
      const mist = (1 - Math.exp(-6*t)) * (1-u)**2
      data[i] = 1.65*low*puff + (.63*high + .14*(noise-spray))*mist*(1 + .13*Math.sin(23*t))
    } else {
      // Scale the impact and the slower wash independently. A diving bird
      // makes a high plip, a fluke displaces a much heavier sheet of water.
      const pitch = kind === 'dive' ? 265 : kind === 'splash' ? 118 : 65
      phase += tau * pitch * (1 + 1.7*Math.exp(-33*u)) / rate
      const impact = (1 - Math.exp(-190*u)) * Math.exp(-15*u)
      const wash = (1 - Math.exp(-22*u)) * (1-u)**3
      const slap = low*1.85 + .19*Math.sin(phase)
      data[i] = slap*impact + (.7*low + .64*high)*wash*(1 + .21*Math.sin(51*u))
    }
    data[i] *= Math.min(1, (1-u)*30)
  }
  return buffer
}

export class SeaAudio {
  private ctx?: AudioContext
  private master!: GainNode
  private wake!: GainNode
  private hull!: AudioBufferSourceNode
  private enabled = false
  private speed = -1
  private samples = new Map<SeaCue, AudioBuffer>()
  private nextCue = new Map<SeaCue, number>()
  private playing = new Map<AudioBufferSourceNode, SeaCue>()

  clearCues(kind?: SeaCue) {
    // Don't resume half a splash, or play a delayed cry after returning.
    for (const [source, cue] of this.playing) {
      if (kind && cue !== kind) continue
      source.stop()
      this.playing.delete(source)
    }
    if (kind) this.nextCue.delete(kind)
    else this.nextCue.clear()
  }

  private suspend(ctx: AudioContext) {
    this.clearCues()
    void ctx.suspend()
  }

  private init() {
    const ctx = new AudioContext()
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(ctx.destination)
    this.wake = ctx.createGain()
    this.wake.gain.value = 0
    this.wake.connect(this.master)
    waterLoop(ctx, false).connect(this.master)
    this.hull = waterLoop(ctx, true)
    this.hull.connect(this.wake)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.suspend(ctx)
      else if (this.enabled) void ctx.resume()
    })
    return ctx
  }

  async toggle(): Promise<boolean> {
    const ctx = this.ctx ??= this.init()
    this.enabled = !this.enabled
    this.master.gain.setTargetAtTime(this.enabled ? .46 : 0, ctx.currentTime, .045)
    if (this.enabled && !document.hidden) await ctx.resume()
    else window.setTimeout(() => {
      if (!this.enabled) this.suspend(ctx)
    }, 320)
    return this.enabled
  }

  cue(kind: SeaCue, dx: number, dz: number) {
    const ctx = this.ctx
    if (!this.enabled || !ctx || document.hidden || ctx.state !== 'running') return
    const distance = Math.hypot(dx, dz)
    if (distance > 75 || ctx.currentTime < (this.nextCue.get(kind) ?? 0)) return
    const { gap, gain } = cues[kind]
    this.nextCue.set(kind, ctx.currentTime + gap)
    const sample = this.samples.get(kind) ?? cueBuffer(ctx, kind)
    this.samples.set(kind, sample)

    const play = (delay: number, level: number) => {
      const source = ctx.createBufferSource()
      const pan = ctx.createStereoPanner(), volume = ctx.createGain()
      source.buffer = sample
      source.playbackRate.value = .92 + Math.random() * .16
      pan.pan.value = .82 * dx / Math.hypot(8, distance)
      volume.gain.value = gain * level / (1 + (distance/27)**2)
      source.connect(pan).connect(volume).connect(this.master)
      this.playing.set(source, kind)
      source.onended = () => {
        this.playing.delete(source)
        source.disconnect()
        pan.disconnect()
        volume.disconnect()
      }
      source.start(ctx.currentTime + delay)
    }
    play(0, 1)
    if (kind === 'tern' && Math.random() < .45) play(.32 + .16*Math.random(), .73)
  }

  update(speed: number) {
    if (!this.ctx || !this.enabled) return
    const value = Math.min(1, Math.abs(speed) / 10)
    if (value === this.speed || (value > 0 && Math.abs(this.speed - value) < .003)) return
    this.speed = value
    this.wake.gain.setTargetAtTime(1.45 * value, this.ctx.currentTime, .18)
    this.hull.playbackRate.setTargetAtTime(.77 + value * .42, this.ctx.currentTime, .22)
  }
}
