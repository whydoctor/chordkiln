import { Doc, Track, audible, barTicks, beatTicks, PPQ, songEnd, trackNotes } from './model';
import { DEFAULTS } from './presets';
import { Cursor, advance } from './schedule';

const AHEAD = 0.16;
interface Strip { input: GainNode; pan: StereoPannerNode; rev: GainNode; del: GainNode }
interface Voice { kill: GainNode; stop: number; srcs: AudioScheduledSourceNode[]; track: string }

/**
 * Notes are placed on the audio clock a fraction of a second ahead; a worker tick only decides when to look.
 * Every voice is given its stop time when it starts, so a note cannot hang.
 */
class Engine {
  ctx: AudioContext | null = null;
  private master!: GainNode; private revIn!: GainNode; private delIn!: GainNode; private delay!: DelayNode; private noise!: AudioBuffer;
  private strips = new Map<string, Strip>(); private voices = new Set<Voice>();
  private cur: Cursor = { tick: 0, time: 0 }; private marks: Cursor[] = []; private spt = 0.001; private fresh = true;
  private ticker: Worker | null = null; private getDoc: () => Doc = () => { throw new Error('no document'); };
  private onEnd: () => void = () => {}; private metro = () => false;
  playing = false; position = 0; volume = 0.8;

  connect(getDoc: () => Doc, metro: () => boolean, onEnd: () => void) { this.getDoc = getDoc; this.metro = metro; this.onEnd = onEnd; }

  /** Must first be called from a click or key press: browsers block sound until then. */
  start() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
      this.master = c.createGain(); this.master.gain.value = this.volume;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      const trim = c.createGain(); trim.gain.value = 0.8;
      this.master.connect(comp).connect(trim).connect(lim).connect(c.destination);
      const len = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * t); b[i] = lp * Math.pow(1 - t, 3); } }
      const conv = c.createConvolver(); conv.buffer = ir;
      this.revIn = c.createGain(); this.revIn.connect(conv).connect(this.master);
      this.delIn = c.createGain(); this.delay = c.createDelay(2); const fb = c.createGain(); fb.gain.value = 0.38; const tone = c.createBiquadFilter(); tone.frequency.value = 3200;
      this.delIn.connect(this.delay).connect(tone).connect(this.master); tone.connect(fb).connect(this.delay);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const nb = this.noise.getChannelData(0); for (let i = 0; i < nb.length; i++) nb[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    return this.ctx;
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }

  private strip(t: Track): Strip {
    const c = this.ctx!; let s = this.strips.get(t.id);
    if (!s) {
      s = { input: c.createGain(), pan: c.createStereoPanner(), rev: c.createGain(), del: c.createGain() };
      s.input.connect(s.pan).connect(this.master); s.pan.connect(s.rev).connect(this.revIn); s.pan.connect(s.del).connect(this.delIn);
      s.input.gain.value = 0; this.strips.set(t.id, s); this.mix(t, s, true);
    }
    return s;
  }
  private mix(t: Track, s: Strip, now = false) {
    const c = this.ctx!, put = (p: AudioParam, v: number) => (now ? p.setValueAtTime(v, c.currentTime) : p.setTargetAtTime(v, c.currentTime, 0.015));
    put(s.input.gain, Math.pow(10, t.vol / 20)); put(s.pan.pan, t.pan); put(s.rev.gain, t.params.rev); put(s.del.gain, t.params.del);
  }
  /** Applies mixer changes while sound is running. */
  sync(d: Doc) {
    if (!this.ctx) return;
    for (const t of d.tracks) { const s = this.strips.get(t.id); if (s) this.mix(t, s); if (this.playing && !audible(d, t)) this.silence(t.id); }
    for (const [id, s] of this.strips) if (!d.tracks.some((t) => t.id === id)) { this.silence(id); const old = s; setTimeout(() => { old.pan.disconnect(); old.rev.disconnect(); old.del.disconnect(); }, 200); this.strips.delete(id); }
    this.delay.delayTime.setTargetAtTime(Math.min(1.9, (60 / d.bpm) * 0.75), this.ctx.currentTime, 0.05);
    const spt = this.tickSec(d);
    if (this.playing && Math.abs(spt - this.spt) > 1e-9) { // tempo changed: re-anchor from what is heard now
      const now = this.ctx.currentTime; this.cur = { tick: this.now(), time: now + 0.02 }; this.marks = [this.cur]; this.spt = spt; this.silence();
    }
  }
  private tickSec = (d: Doc) => 60 / d.bpm / PPQ;

  play(from: number) {
    const c = this.start(), d = this.getDoc(); this.silence();
    if (d.loop.on && from >= d.loop.b) from = d.loop.a;
    if (!d.loop.on && from >= songEnd(d)) from = 0;
    this.spt = this.tickSec(d); this.cur = { tick: from, time: c.currentTime + 0.06 }; this.marks = [this.cur]; this.position = from; this.fresh = true; this.playing = true; this.sync(d);
    if (!this.ticker) { try { this.ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),30)'], { type: 'text/javascript' }))); this.ticker.onmessage = () => this.pump(); this.ticker.onerror = () => this.fallback(); } catch { this.fallback(); } }
    this.pump();
  }
  private fallbackOn = false;
  private fallback() { if (!this.fallbackOn) { this.fallbackOn = true; setInterval(() => this.pump(), 30); } }
  pause() { if (!this.playing) return; this.position = this.now(); this.playing = false; this.silence(); }
  seek(t: number) { if (this.playing) this.play(t); else this.position = t; }
  /** The tick being heard at this moment. */
  now(): number {
    if (!this.playing || !this.ctx) return this.position;
    const t = this.ctx.currentTime; let m = this.marks[0];
    for (const x of this.marks) if (x.time <= t) m = x;
    return Math.max(m.tick, m.tick + (t - m.time) / this.spt);
  }
  private pump() {
    if (!this.playing || !this.ctx) return;
    const d = this.getDoc(), c = this.ctx;
    if (this.cur.time < c.currentTime) this.cur = { tick: this.cur.tick, time: c.currentTime + 0.02 }; // after a stall, resume rather than rush
    const r = advance(this.cur, c.currentTime + AHEAD, this.spt, d.loop.on ? d.loop : null, songEnd(d));
    for (const s of r.slices) {
      if (s.jumped) this.marks = [...this.marks.slice(-3), { tick: s.from, time: s.time }];
      const held = this.fresh || s.jumped; this.fresh = false;
      for (const t of d.tracks) {
        if (!audible(d, t)) continue;
        for (const n of trackNotes(d, t)) {
          const starts = n.t >= s.from && n.t < s.to, rings = held && t.kind !== 'drums' && n.t < s.from && n.t + n.d > s.from + 30;
          if (!starts && !rings) continue;
          const at = Math.max(n.t, s.from), end = Math.min(n.t + n.d, s.limit);
          this.voice(t, n.p, s.time + (at - s.from) * this.spt, (end - at) * this.spt, n.v);
        }
      }
      if (this.metro()) { const b = beatTicks(d), bar = barTicks(d); for (let k = Math.ceil(s.from / b) * b; k < s.to; k += b) this.click(s.time + (k - s.from) * this.spt, k % bar === 0); }
    }
    this.cur = r.cur;
    if (r.ended && c.currentTime >= r.cur.time - 0.03) { this.playing = false; this.position = 0; this.onEnd(); }
  }
  /** Stops everything, including notes already queued a moment ahead. */
  silence(track?: string) {
    if (!this.ctx) return; const now = this.ctx.currentTime;
    for (const v of this.voices) if (!track || v.track === track) { v.kill.gain.setTargetAtTime(0, now, 0.012); for (const o of v.srcs) try { o.stop(now + 0.08); } catch { /* already ended */ } this.voices.delete(v); }
  }
  get sounding() { return this.voices.size; }
  preview(t: Track, notes: number[], v = 0.75, dur = 0.9) {
    const c = this.start(); if (!this.strips.size) this.strip(t);
    const id = 'preview'; this.silence(id);
    for (const p of notes) this.voice(t, p, c.currentTime + 0.01, t.kind === 'drums' ? 0.2 : dur, v, id);
  }
  private track(v: Voice) { this.voices.add(v); v.srcs[0].onended = () => { this.voices.delete(v); v.kill.disconnect(); }; }

  private voice(t: Track, p: number, at: number, dur: number, vel: number, tag = t.id) {
    const c = this.ctx!, out = this.strip(t); if (dur <= 0) return;
    if (t.kind === 'drums') return this.drum(t, p, at, vel, tag);
    const pre = DEFAULTS[t.inst], q = t.params, f = 440 * Math.pow(2, (p - 69) / 12), A = Math.max(0.002, q.a), D = Math.max(0.01, q.d) / 3, R = Math.max(0.01, q.r), off = at + dur;
    const peak = pre.gain * vel * vel * 0.9 + pre.gain * vel * 0.1;
    const amp = c.createGain(), kill = c.createGain(), flt = c.createBiquadFilter();
    amp.gain.setValueAtTime(0, at);
    let level: number;
    if (dur < A) { level = (peak * dur) / A; amp.gain.linearRampToValueAtTime(level, off); }
    else { amp.gain.linearRampToValueAtTime(peak, at + A); amp.gain.setTargetAtTime(peak * q.s, at + A, D); level = peak * q.s + peak * (1 - q.s) * Math.exp(-(dur - A) / D); amp.gain.setValueAtTime(level, off); }
    amp.gain.setTargetAtTime(0, off, R / 4);
    const stop = off + R * 1.6 + 0.02, top = (x: number) => Math.min(c.sampleRate / 2.2, Math.max(40, x));
    flt.type = 'lowpass'; flt.Q.value = q.q; const cut = q.cut * Math.pow(2, (p - 60) / 36);
    flt.frequency.setValueAtTime(top(cut * (1 + pre.sweep * vel)), at); flt.frequency.setTargetAtTime(top(cut), at + A, D);
    const srcs: AudioScheduledSourceNode[] = [];
    let mod: GainNode | null = null;
    if (pre.fm) { const m = c.createOscillator(); m.frequency.value = f * pre.fm[0]; mod = c.createGain(); mod.gain.setValueAtTime(f * pre.fm[0] * pre.fm[1] * vel, at); mod.gain.setTargetAtTime(0, at, pre.fm[2]); m.connect(mod); srcs.push(m); }
    const sum = pre.stack.reduce((a, s) => a + s[2], 0);
    for (const [ratio, det, lv] of pre.stack) { const o = c.createOscillator(), og = c.createGain(); o.type = q.wave; o.frequency.value = f * ratio; o.detune.value = det; og.gain.value = lv / sum; mod?.connect(o.frequency); o.connect(og).connect(flt); srcs.push(o); }
    flt.connect(amp).connect(kill).connect(out.input);
    for (const o of srcs) { o.start(at); o.stop(stop); }
    this.track({ kill, stop, srcs, track: tag });
  }
  private drum(t: Track, p: number, at: number, vel: number, tag: string) {
    const c = this.ctx!, out = this.strip(t), kill = c.createGain(), srcs: AudioScheduledSourceNode[] = []; kill.gain.value = vel * vel; let end = at;
    const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = t.params.cut; kill.connect(flt).connect(out.input);
    const env = (lv: number, d: number, s = at) => { const g = c.createGain(); g.gain.setValueAtTime(0, at); g.gain.setValueAtTime(lv, s); g.gain.exponentialRampToValueAtTime(0.0008, s + d); g.connect(kill); end = Math.max(end, s + d); return g; };
    const tone = (f0: number, f1: number, sweep: number, d: number, lv: number, type: OscillatorType = 'sine') => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + sweep); o.connect(env(lv, d)); srcs.push(o); };
    const hiss = (type: BiquadFilterType, f: number, q: number, d: number, lv: number, s = at) => { const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; n.connect(b).connect(env(lv, d, s)); srcs.push(n); };
    if (p <= 36) { tone(150, 46, 0.09, 0.42, 1.1); hiss('highpass', 2500, 0.5, 0.012, 0.25); }
    else if (p === 37) { tone(1700, 1500, 0.02, 0.05, 0.4, 'triangle'); hiss('bandpass', 2600, 3, 0.03, 0.4); }
    else if (p === 38 || p === 40) { tone(230, 165, 0.05, 0.16, 0.5, 'triangle'); hiss('highpass', 1400, 0.6, 0.2, 0.6); }
    else if (p === 39) { for (const o of [0, 0.011, 0.023]) hiss('bandpass', 1500, 1.4, o === 0.023 ? 0.2 : 0.02, 0.8, at + o); }
    else if (p === 42 || p === 44) hiss('highpass', 7800, 0.8, 0.055, 0.42);
    else if (p === 46) hiss('highpass', 7000, 0.8, 0.34, 0.4);
    else if (p === 49 || p === 57) hiss('highpass', 4200, 0.4, 1.4, 0.45);
    else if (p === 51 || p === 59) { hiss('bandpass', 8200, 2.5, 0.6, 0.35); tone(5200, 5200, 0.1, 0.3, 0.04, 'square'); }
    else { const f = 75 * Math.pow(2, (p - 41) / 12); tone(f * 1.7, f, 0.09, 0.32, 0.85); }
    for (const s of srcs) { s.start(at); s.stop(end + 0.03); }
    this.track({ kill, stop: end, srcs, track: tag });
  }
  private click(at: number, strong: boolean) {
    const c = this.ctx!, o = c.createOscillator(), kill = c.createGain(); o.frequency.value = strong ? 1760 : 1175;
    kill.gain.setValueAtTime(strong ? 0.3 : 0.18, at); kill.gain.exponentialRampToValueAtTime(0.001, at + 0.05); o.connect(kill).connect(this.master); o.start(at); o.stop(at + 0.06);
    this.track({ kill, stop: at + 0.06, srcs: [o], track: 'click' });
  }
}
export const engine = new Engine();
