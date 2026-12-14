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

export class SeaAudio {
  private ctx?: AudioContext
  private master!: GainNode
  private wake!: GainNode
  private hull!: AudioBufferSourceNode
  private enabled = false
  private speed = -1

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
      if (document.hidden) void ctx.suspend()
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
      if (!this.enabled) void ctx.suspend()
    }, 320)
    return this.enabled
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
