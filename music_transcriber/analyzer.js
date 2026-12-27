/**
 * 🎼 쌈뽕 오디오 채보 DSP 엔진 (Melody & Accompaniment Dual-Track Transcriber)
 * - 순수 JS Radix-2 FFT (N=4096) + Parabolic Peak Interpolation
 * - 멜로디 트랙: 고음역 Harmonic Salience + 연속성 스무딩 + 리듬 양자화
 * - 반주 트랙: 12-Chroma 벡터 + 36종 코드 템플릿(Major/Minor/7th) + 베이스 음 검출
 * - Krumhansl-Schmuckler 조성(Key) 자동 판별 & Autocorrelation BPM 추정
 * - Standard MIDI (.mid) 2-Track 생성기 & MusicXML (.musicxml) 내보내기
 * - 내장 테스트용 실제 폴리포닉 PCM 오디오 합성기 (반짝반짝 작은 별, 학교종, 캐논 변주곡)
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MusicAnalyzer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SOLFEGE_KO = ['도', '도#', '레', '레#', '미', '파', '파#', '솔', '솔#', '라', '라#', '시'];

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function freqToMidi(freq) {
    return 69 + 12 * Math.log2(freq / 440);
  }

  function midiToName(midi) {
    const pc = ((midi % 12) + 12) % 12;
    const oct = Math.floor(midi / 12) - 1;
    return NOTE_NAMES[pc] + oct;
  }

  function midiToKo(midi) {
    const pc = ((midi % 12) + 12) % 12;
    return SOLFEGE_KO[pc];
  }

  // =========================================================================
  // 1. FAST RADIX-2 COOLEY-TUKEY FFT (In-place, Power-of-2)
  // =========================================================================
  class FastFFT {
    constructor(size) {
      this.size = size;
      this.bits = Math.round(Math.log2(size));
      this.rev = new Uint32Array(size);
      for (let i = 0; i < size; i++) {
        let x = i, r = 0;
        for (let b = 0; b < this.bits; b++) {
          r = (r << 1) | (x & 1);
          x >>= 1;
        }
        this.rev[i] = r;
      }
      this.cos = new Float32Array(size >> 1);
      this.sin = new Float32Array(size >> 1);
      for (let i = 0; i < (size >> 1); i++) {
        const ang = (-2 * Math.PI * i) / size;
        this.cos[i] = Math.cos(ang);
        this.sin[i] = Math.sin(ang);
      }
      this.hann = new Float32Array(size);
      for (let i = 0; i < size; i++) {
        this.hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
      }
      this.re = new Float32Array(size);
      this.im = new Float32Array(size);
    }

    // Compute magnitude spectrum for a slice of mono samples starting at `offset`
    computeMagnitude(samples, offset, outMag) {
      const N = this.size;
      const re = this.re, im = this.im, hann = this.hann, rev = this.rev;
      const len = samples.length;

      for (let i = 0; i < N; i++) {
        const idx = offset + i;
        const val = idx < len ? samples[idx] * hann[i] : 0;
        const j = rev[i];
        re[j] = val;
        im[j] = 0;
      }

      for (let step = 2; step <= N; step <<= 1) {
        const half = step >> 1;
        const stride = N / step;
        for (let i = 0; i < N; i += step) {
          for (let k = 0; k < half; k++) {
            const twIdx = k * stride;
            const wr = this.cos[twIdx];
            const wi = this.sin[twIdx];
            const idx1 = i + k;
            const idx2 = idx1 + half;
            const tr = wr * re[idx2] - wi * im[idx2];
            const ti = wr * im[idx2] + wi * re[idx2];
            re[idx2] = re[idx1] - tr;
            im[idx2] = im[idx1] - ti;
            re[idx1] += tr;
            im[idx1] += ti;
          }
        }
      }

      const halfN = N >> 1;
      for (let i = 0; i < halfN; i++) {
        outMag[i] = Math.hypot(re[i], im[i]) / (N * 0.5);
      }
    }
  }

  // =========================================================================
  // 2. CHORD TEMPLATES & KEY PROFILES
  // =========================================================================
  const CHORD_TEMPLATES = (function () {
    const list = [];
    for (let root = 0; root < 12; root++) {
      // Major triad: root, +4, +7
      const maj = new Float32Array(12);
      maj[root] = 1.0;
      maj[(root + 4) % 12] = 0.85;
      maj[(root + 7) % 12] = 0.9;
      list.push({
        root,
        quality: '',
        name: NOTE_NAMES[root],
        intervals: [0, 4, 7],
        vec: maj
      });

      // Minor triad: root, +3, +7
      const min = new Float32Array(12);
      min[root] = 1.0;
      min[(root + 3) % 12] = 0.85;
      min[(root + 7) % 12] = 0.9;
      list.push({
        root,
        quality: 'm',
        name: NOTE_NAMES[root] + 'm',
        intervals: [0, 3, 7],
        vec: min
      });

      // Dominant 7th: root, +4, +7, +10
      const dom7 = new Float32Array(12);
      dom7[root] = 1.0;
      dom7[(root + 4) % 12] = 0.8;
      dom7[(root + 7) % 12] = 0.82;
      dom7[(root + 10) % 12] = 0.72;
      list.push({
        root,
        quality: '7',
        name: NOTE_NAMES[root] + '7',
        intervals: [0, 4, 7, 10],
        vec: dom7
      });
    }
    return list;
  })();

  const KRUMHANSL_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KRUMHANSL_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

  function cosineSim(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < 12; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return na > 1e-9 && nb > 1e-9 ? dot / Math.sqrt(na * nb) : 0;
  }

  function detectKey(globalChroma) {
    let bestName = 'C Major';
    let bestScore = -1;
    let bestRoot = 0;
    let bestMode = 'major';

    for (let root = 0; root < 12; root++) {
      const majRot = new Float32Array(12);
      const minRot = new Float32Array(12);
      for (let i = 0; i < 12; i++) {
        majRot[(root + i) % 12] = KRUMHANSL_MAJOR[i];
        minRot[(root + i) % 12] = KRUMHANSL_MINOR[i];
      }
      const sMaj = cosineSim(globalChroma, majRot);
      if (sMaj > bestScore) {
        bestScore = sMaj;
        bestRoot = root;
        bestMode = 'major';
        bestName = `${NOTE_NAMES[root]} Major (${SOLFEGE_KO[root]}장조)`;
      }
      const sMin = cosineSim(globalChroma, minRot);
      if (sMin > bestScore) {
        bestScore = sMin;
        bestRoot = root;
        bestMode = 'minor';
        bestName = `${NOTE_NAMES[root]} Minor (${SOLFEGE_KO[root]}단조)`;
      }
    }
    return { root: bestRoot, mode: bestMode, label: bestName };
  }

  function matchChord(chroma, bassPc = -1) {
    let best = CHORD_TEMPLATES[0];
    let bestScore = -1;
    for (const tpl of CHORD_TEMPLATES) {
      let score = cosineSim(chroma, tpl.vec);
      // Slight preference for triads over 7th unless 7th clearly stronger, and bonus if bass matches root!
      if (tpl.quality === '7') score -= 0.045;
      if (bassPc !== -1 && tpl.root === bassPc) score += 0.09;
      if (score > bestScore) {
        bestScore = score;
        best = tpl;
      }
    }
    return { chord: best, confidence: Math.max(0, Math.min(1, bestScore)) };
  }

  // =========================================================================
  // 3. REAL-TIME SINGLE-FRAME ANALYZER (Used for both Live Mic & File Analysis)
  // =========================================================================
  function analyzeFrameSpectrum(mag, sampleRate, fftSize, opts = {}) {
    const binHz = sampleRate / fftSize;
    const minMelMidi = opts.minMelMidi || 59; // B3 (247Hz)
    const maxMelMidi = opts.maxMelMidi || 91; // G6 (1568Hz)
    const halfN = mag.length;

    // Precise frequency amplitude lookup without semitone bleeding!
    // Uses exact interpolated bin energy (plus tight ±0.25-semitone search only when bins are well-separated)
    function ampAtFreq(freq) {
      if (freq <= 30 || freq >= sampleRate * 0.45) return 0;
      const exactBin = freq / binHz;
      const b0 = Math.floor(exactBin);
      if (b0 < 1 || b0 >= halfN - 2) return 0;
      const frac = exactBin - b0;
      const interp = mag[b0] * (1 - frac) + mag[b0 + 1] * frac;
      // Only check narrow ±0.28 semitone window if bin spacing allows staying strictly inside ±0.35 semitone
      const halfSemiBins = exactBin * 0.02;
      if (halfSemiBins < 1.0) return interp;
      const lo = Math.max(1, Math.round(exactBin - halfSemiBins));
      const hi = Math.min(halfN - 2, Math.round(exactBin + halfSemiBins));
      let best = interp;
      for (let b = lo; b <= hi; b++) {
        if (mag[b] > best) best = mag[b];
      }
      return best;
    }

    // 1. Compute Bass & Accompaniment Chroma (focused on C2..B4 where chord voicings live)
    const chroma = new Float32Array(12);
    let bassEnergy = 0;
    let bestBassMidi = -1;
    let bestBassScore = 0;

    for (let m = 36; m <= 67; m++) { // C2 .. G4 (accompaniment & bass register)
      const f0 = midiToFreq(m);
      const e1 = ampAtFreq(f0);
      const e2 = ampAtFreq(f0 * 2);
      const e3 = ampAtFreq(f0 * 3);
      // Require genuine fundamental presence (suppresses ghost harmonics of other notes)
      if (e1 < 0.002) continue;
      const weight = m <= 60 ? 1.0 : 0.6;
      const score = (e1 * 1.3 + 0.35 * e2 + 0.12 * e3) * weight;
      chroma[m % 12] += score;

      if (m <= 55) { // Bass register C2..G3
        const bScore = e1 * 1.4 + 0.3 * e2;
        if (bScore > bestBassScore) {
          bestBassScore = bScore;
          bestBassMidi = m;
        }
        bassEnergy += e1;
      }
    }

    // 2. Compute Melody Salience across Upper Register (minMelMidi .. maxMelMidi)
    let bestMelMidi = -1;
    let bestMelScore = 0;
    let melBandEnergy = 0;
    const melScores = new Float32Array(maxMelMidi - minMelMidi + 1);

    for (let m = minMelMidi; m <= maxMelMidi; m++) {
      const f0 = midiToFreq(m);
      const e1 = ampAtFreq(f0);
      const e2 = ampAtFreq(f0 * 2);
      const e3 = ampAtFreq(f0 * 3);
      const e4 = ampAtFreq(f0 * 4);
      const subOct = ampAtFreq(f0 * 0.5);

      melBandEnergy += e1;
      let sal = e1 * 1.25 + e2 * 0.65 + e3 * 0.35 + e4 * 0.18;
      const highBias = 1.0 + Math.max(0, (m - 60) * 0.02);
      sal *= highBias;
      if (subOct > e1 * 1.45) {
        sal *= 0.32; // Suppress pure overtone ghosts of bass notes
      }
      if (e1 < 0.0025) sal = 0;

      melScores[m - minMelMidi] = sal;
      if (sal > bestMelScore) {
        bestMelScore = sal;
        bestMelMidi = m;
      }
    }

    let totalEnergy = 0;
    for (let b = 2; b < Math.min(halfN, Math.floor(4000 / binHz)); b++) {
      totalEnergy += mag[b] * mag[b];
    }
    const rms = Math.sqrt(totalEnergy);

    return {
      melMidi: bestMelScore > 0.012 ? bestMelMidi : -1,
      melScore: bestMelScore,
      melScores,
      bassMidi: bestBassScore > 0.008 ? bestBassMidi : -1,
      bassScore: bestBassScore,
      chroma,
      rms,
      melBandEnergy,
      bassEnergy
    };
  }

  // =========================================================================
  // 4. FULL AUDIO BUFFER TRANSCRIPTION PIPELINE (Melody + Chords + Bass + BPM)
  // =========================================================================
  function estimateBPM(onsets, hopSec) {
    if (onsets.length < 16) return 110;
    const minBpm = 68, maxBpm = 168;
    const minLag = Math.max(1, Math.floor((60 / maxBpm) / hopSec));
    const maxLag = Math.min(Math.floor(onsets.length / 2), Math.ceil((60 / minBpm) / hopSec));

    let bestBpm = 110;
    let bestScore = -1;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let ac = 0;
      const count = onsets.length - lag;
      for (let i = 0; i < count; i++) {
        ac += onsets[i] * onsets[i + lag];
      }
      ac /= count;
      const bpm = 60 / (lag * hopSec);
      // Gentle musical tempo prior centered near 112 BPM (avoids half/double tempo confusion)
      const prior = Math.exp(-0.5 * Math.pow((Math.log2(bpm / 112)) / 0.55, 2));
      const score = ac * (0.6 + 0.4 * prior);
      if (score > bestScore) {
        bestScore = score;
        bestBpm = bpm;
      }
    }
    return Math.round(Math.max(65, Math.min(175, bestBpm)));
  }

  // Quantize beats cleanly to musical durations: 0.5, 1, 1.5, 2, 3, 4
  const VALID_DURS = [0.5, 1, 1.5, 2, 3, 4];
  function snapDuration(beats) {
    let best = 0.5, diff = 999;
    for (const d of VALID_DURS) {
      const df = Math.abs(beats - d);
      if (df < diff) { diff = df; best = d; }
    }
    return best;
  }

  function transcribePCM(monoSamples, sampleRate, options = {}) {
    const fftSize = 8192; // 5.38 Hz bin width at 44.1kHz -> crystal-clear chord & bass separation!
    const hopSize = 2048; // ~46ms at 44.1kHz
    const hopSec = hopSize / sampleRate;
    const fft = new FastFFT(fftSize);
    const halfN = fftSize >> 1;
    const mag = new Float32Array(halfN);
    const prevMag = new Float32Array(halfN);

    // Normalize input samples to peak ~0.92 so thresholds are consistent across quiet/loud songs
    let peak = 0;
    for (let i = 0; i < monoSamples.length; i++) {
      const a = Math.abs(monoSamples[i]);
      if (a > peak) peak = a;
    }
    const samples = new Float32Array(monoSamples.length);
    const normGain = peak > 1e-4 ? 0.92 / peak : 1.0;
    for (let i = 0; i < monoSamples.length; i++) samples[i] = monoSamples[i] * normGain;

    const maxDurationSec = options.maxDurationSec || 90;
    const maxSamples = Math.min(samples.length, Math.floor(maxDurationSec * sampleRate));
    const frames = [];
    const onsets = [];
    const globalChroma = new Float32Array(12);

    const minMelMidi = options.minMelMidi || 59;
    const maxMelMidi = options.maxMelMidi || 91;

    for (let pos = 0; pos + fftSize <= maxSamples; pos += hopSize) {
      fft.computeMagnitude(samples, pos, mag);

      // Spectral flux for onset detection
      let flux = 0;
      for (let b = 2; b < Math.min(halfN, 400); b++) {
        const d = mag[b] - prevMag[b];
        if (d > 0) flux += d;
        prevMag[b] = mag[b];
      }
      onsets.push(flux);

      const info = analyzeFrameSpectrum(mag, sampleRate, fftSize, { minMelMidi, maxMelMidi });
      info.time = (pos + fftSize * 0.5) / sampleRate;
      info.flux = flux;
      frames.push(info);

      for (let i = 0; i < 12; i++) globalChroma[i] += info.chroma[i];
    }

    if (frames.length === 0) {
      return {
        bpm: 110,
        key: { root: 0, mode: 'major', label: 'C Major (도장조)' },
        durationSec: 0,
        measures: 0,
        melodyNotes: [],
        accompanimentChords: []
      };
    }

    // 1. Estimate BPM & Key Signature
    const bpm = options.fixedBpm || estimateBPM(onsets, hopSec);
    const key = detectKey(globalChroma);
    const secPerBeat = 60 / bpm;

    // Adaptive silence threshold based on median/max RMS
    const rmsArr = frames.map(f => f.rms).sort((a, b) => a - b);
    const p90Rms = rmsArr[Math.floor(rmsArr.length * 0.9)] || 0.05;
    const melScoreArr = frames.map(f => f.melScore).sort((a, b) => a - b);
    const p85Mel = melScoreArr[Math.floor(melScoreArr.length * 0.85)] || 0.02;
    const melThresh = Math.max(0.012, p85Mel * 0.28);

    // 2. Median / Continuity Smoothing on Melody MIDI Track (eliminates 1-frame octave glitches!)
    const rawMel = frames.map(f => (f.melScore >= melThresh && f.rms >= p90Rms * 0.12 ? f.melMidi : -1));
    const smoothMel = rawMel.slice();
    for (let i = 1; i < rawMel.length - 1; i++) {
      if (rawMel[i - 1] === rawMel[i + 1] && rawMel[i] !== rawMel[i - 1]) {
        smoothMel[i] = rawMel[i - 1];
      }
    }

    // 3. Segment Melody Track into Discrete Notes (also split repeated same-pitch notes on strong onset!)
    const fluxSorted = onsets.slice().sort((a, b) => a - b);
    const onsetPeakThresh = (fluxSorted[Math.floor(fluxSorted.length * 0.85)] || 0.05) * 1.15;

    const rawNotes = [];
    let curMidi = -1, startIdx = 0;

    function pushNote(midi, i0, i1) {
      if (midi === -1) return;
      const durSec = (i1 - i0) * hopSec;
      if (durSec < 0.085) return; // Ignore tiny <85ms transient artifacts
      rawNotes.push({
        midi,
        startSec: i0 * hopSec,
        endSec: i1 * hopSec,
        durSec
      });
    }

    for (let i = 0; i < smoothMel.length; i++) {
      const m = smoothMel[i];
      const isStrongReAttack =
        m !== -1 &&
        m === curMidi &&
        (i - startIdx) * hopSec >= secPerBeat * 0.42 &&
        onsets[i] > onsetPeakThresh &&
        (i === 0 || onsets[i] > onsets[i - 1] * 1.45);

      if (m !== curMidi || isStrongReAttack) {
        pushNote(curMidi, startIdx, i);
        curMidi = m;
        startIdx = i;
      }
    }
    pushNote(curMidi, startIdx, smoothMel.length);

    // Align start time so first note starts near beat 0 (trim leading silence!)
    const firstSoundSec = rawNotes.length > 0 ? Math.max(0, rawNotes[0].startSec - 0.05) : 0;

    // 4. Quantize Melody Notes onto 8th-note (0.5 beat) Grid
    const melodyNotes = [];
    for (const rn of rawNotes) {
      const relStartBeats = Math.max(0, (rn.startSec - firstSoundSec) / secPerBeat);
      const qStart = Math.round(relStartBeats * 2) / 2; // snap to 0.5 beat
      const rawDurBeats = rn.durSec / secPerBeat;
      const qDur = snapDuration(Math.max(0.5, rawDurBeats));

      // Avoid overlapping previous melody note (monophonic lead line!)
      if (melodyNotes.length > 0) {
        const prev = melodyNotes[melodyNotes.length - 1];
        if (qStart < prev.startBeat + prev.durBeats) {
          const newPrevDur = Math.max(0.5, qStart - prev.startBeat);
          if (qStart === prev.startBeat) continue;
          prev.durBeats = snapDuration(newPrevDur);
        }
      }

      melodyNotes.push({
        midi: rn.midi,
        name: midiToName(rn.midi),
        ko: midiToKo(rn.midi),
        startBeat: qStart,
        durBeats: qDur
      });
    }

    // 5. Extract Accompaniment Chords & Bass per Half-Measure (every 2 beats)
    const totalDurSec = Math.max(0, (maxSamples / sampleRate) - firstSoundSec);
    const lastMelBeat = melodyNotes.length > 0
      ? melodyNotes[melodyNotes.length - 1].startBeat + melodyNotes[melodyNotes.length - 1].durBeats
      : 0;
    const totalBeats = Math.max(4, Math.ceil(Math.max(lastMelBeat, totalDurSec / secPerBeat) / 4) * 4);
    const totalMeasures = Math.ceil(totalBeats / 4);

    const chordStepBeats = options.chordStepBeats || 2; // 2 beats (half measure) resolution
    const rawChords = [];

    for (let b = 0; b < totalBeats; b += chordStepBeats) {
      const t0 = firstSoundSec + b * secPerBeat;
      const t1 = firstSoundSec + (b + chordStepBeats) * secPerBeat;
      const i0 = Math.max(0, Math.floor(t0 / hopSec));
      const i1 = Math.min(frames.length, Math.ceil(t1 / hopSec));

      const aggChroma = new Float32Array(12);
      const bassHist = new Float32Array(12);
      let avgRms = 0, cnt = 0;

      for (let i = i0; i < i1; i++) {
        const f = frames[i];
        avgRms += f.rms;
        cnt++;
        for (let k = 0; k < 12; k++) aggChroma[k] += f.chroma[k];
        if (f.bassMidi !== -1) bassHist[f.bassMidi % 12] += f.bassScore;
      }

      if (cnt === 0 || (avgRms / cnt) < p90Rms * 0.1) continue;

      let bestBassPc = -1, bestBassW = 0;
      for (let k = 0; k < 12; k++) {
        if (bassHist[k] > bestBassW) { bestBassW = bassHist[k]; bestBassPc = k; }
      }

      const { chord, confidence } = matchChord(aggChroma, bestBassPc);
      if (confidence < 0.35) continue;

      // Build playable piano left-hand voicing in Bass Clef (C3..G3)
      const rootMidi = 48 + chord.root; // C3..B3
      const voicedRoot = rootMidi > 55 ? rootMidi - 12 : rootMidi; // keep nicely inside Bass staff (F2..G3)
      const notes = chord.intervals.slice(0, 3).map(iv => voicedRoot + iv);

      rawChords.push({
        startBeat: b,
        durBeats: chordStepBeats,
        symbol: chord.name,
        root: chord.root,
        quality: chord.quality,
        notes, // MIDI array for Bass Clef rendering & playback!
        confidence
      });
    }

    // Merge identical consecutive chords within the same measure (4 beats) for cleaner sheet music!
    const accompanimentChords = [];
    for (const ch of rawChords) {
      const prev = accompanimentChords[accompanimentChords.length - 1];
      const sameBar = prev && Math.floor(prev.startBeat / 4) === Math.floor(ch.startBeat / 4);
      if (sameBar && prev.symbol === ch.symbol && prev.startBeat + prev.durBeats === ch.startBeat) {
        prev.durBeats += ch.durBeats;
      } else {
        accompanimentChords.push(ch);
      }
    }

    return {
      bpm,
      key,
      durationSec: totalBeats * secPerBeat,
      totalBeats,
      measures: totalMeasures,
      melodyNotes,
      accompanimentChords
    };
  }

  // =========================================================================
  // 5. BUILT-IN POLYPHONIC DEMO AUDIO SYNTHESIZER (Real PCM Audio for Testing!)
  // =========================================================================
  const DEMO_SONGS = {
    twinkle: {
      id: 'twinkle',
      title: '⭐ 반짝반짝 작은 별 (C Major)',
      bpm: 112,
      melody: [
        [72, 0, 1], [72, 1, 1], [79, 2, 1], [79, 3, 1],
        [81, 4, 1], [81, 5, 1], [79, 6, 2],
        [77, 8, 1], [77, 9, 1], [76, 10, 1], [76, 11, 1],
        [74, 12, 1], [74, 13, 1], [72, 14, 2]
      ],
      chords: [
        [[48, 52, 55], 0, 4], // C
        [[53, 57, 60], 4, 2], // F
        [[48, 52, 55], 6, 2], // C
        [[53, 57, 60], 8, 2], // F
        [[48, 52, 55], 10, 2], // C
        [[43, 47, 50], 12, 2], // G
        [[48, 52, 55], 14, 2]  // C
      ]
    },
    schoolbell: {
      id: 'schoolbell',
      title: '🔔 학교종이 땡땡땡 (G Major)',
      bpm: 116,
      melody: [
        [74, 0, 1], [74, 1, 1], [76, 2, 1], [76, 3, 1],
        [74, 4, 1], [74, 5, 1], [71, 6, 2],
        [74, 8, 1], [74, 9, 1], [71, 10, 1], [71, 11, 1],
        [69, 12, 3]
      ],
      chords: [
        [[43, 47, 50], 0, 2], // G
        [[48, 52, 55], 2, 2], // C
        [[43, 47, 50], 4, 4], // G
        [[43, 47, 50], 8, 2], // G
        [[52, 55, 59], 10, 2], // Em
        [[50, 54, 57], 12, 4]  // D
      ]
    },
    canon: {
      id: 'canon',
      title: '🎹 캐논 변주곡 테마 (D Major)',
      bpm: 100,
      melody: [
        [78, 0, 2], [76, 2, 2],
        [74, 4, 2], [73, 6, 2],
        [71, 8, 2], [69, 10, 2],
        [71, 12, 2], [73, 14, 2]
      ],
      chords: [
        [[50, 54, 57], 0, 2], // D
        [[45, 49, 52], 2, 2], // A
        [[47, 50, 54], 4, 2], // Bm
        [[42, 45, 49], 6, 2], // F#m
        [[43, 47, 50], 8, 2], // G
        [[50, 54, 57], 10, 2], // D
        [[43, 47, 50], 12, 2], // G
        [[45, 49, 52], 14, 2]  // A
      ]
    }
  };

  // Synthesize genuine polyphonic PCM audio (electric-piano melody + warm accompaniment chords)
  function synthesizeDemoPCM(songId, sampleRate = 44100) {
    const song = DEMO_SONGS[songId] || DEMO_SONGS.twinkle;
    const secPerBeat = 60 / song.bpm;
    const totalBeats = 16;
    const totalSamples = Math.ceil((totalBeats * secPerBeat + 0.3) * sampleRate);
    const buf = new Float32Array(totalSamples);

    function addTone(midi, startBeat, durBeats, amp, isLead) {
      const f0 = midiToFreq(midi);
      const s0 = Math.floor(startBeat * secPerBeat * sampleRate);
      const len = Math.floor(durBeats * secPerBeat * sampleRate);
      const decay = isLead ? 2.2 : 1.6;
      for (let i = 0; i < len && s0 + i < totalSamples; i++) {
        const t = i / sampleRate;
        const env = Math.min(1, t / 0.015) * Math.exp(-t * decay) * Math.min(1, (len - i) / (0.04 * sampleRate));
        const w = 2 * Math.PI * f0 * t;
        const sig = isLead
          ? Math.sin(w) + 0.38 * Math.sin(2 * w) + 0.18 * Math.sin(3 * w) + 0.08 * Math.sin(4 * w)
          : Math.sin(w) + 0.25 * Math.sin(2 * w) + 0.08 * Math.sin(3 * w);
        buf[s0 + i] += sig * amp * env;
      }
    }

    for (const [m, sb, db] of song.melody) addTone(m, sb, db * 0.92, 0.42, true);
    for (const [notes, sb, db] of song.chords) {
      for (const n of notes) addTone(n, sb, db * 0.96, 0.14, false);
    }

    return { samples: buf, sampleRate, song };
  }

  // =========================================================================
  // 6. STANDARD 2-TRACK MIDI (.mid) & MUSICXML (.musicxml) EXPORTERS
  // =========================================================================
  function writeVarLen(val) {
    const bytes = [val & 0x7f];
    val >>= 7;
    while (val > 0) {
      bytes.unshift((val & 0x7f) | 0x80);
      val >>= 7;
    }
    return bytes;
  }

  function buildMidiTrack(events) {
    // Sort by absolute tick (note-off before note-on on same tick)
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const bytes = [];
    let lastTick = 0;
    for (const ev of events) {
      const dt = Math.max(0, ev.tick - lastTick);
      lastTick = ev.tick;
      bytes.push(...writeVarLen(dt), ...ev.data);
    }
    // End of track meta event
    bytes.push(0x00, 0xff, 0x2f, 0x00);
    const len = bytes.length;
    return [
      0x4d, 0x54, 0x72, 0x6b, // 'MTrk'
      (len >> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff,
      ...bytes
    ];
  }

  function exportMIDI(result) {
    const ppq = 480;
    const tempoUs = Math.round(60000000 / (result.bpm || 110));

    // Track 1: Tempo + Melody (Channel 0, Acoustic Grand Piano)
    const tr1 = [
      { tick: 0, order: 0, data: [0xff, 0x51, 0x03, (tempoUs >> 16) & 0xff, (tempoUs >> 8) & 0xff, tempoUs & 0xff] },
      { tick: 0, order: 1, data: [0xc0, 0x00] }
    ];
    for (const n of result.melodyNotes) {
      const t0 = Math.round(n.startBeat * ppq);
      const t1 = Math.round((n.startBeat + n.durBeats * 0.95) * ppq);
      tr1.push({ tick: t0, order: 2, data: [0x90, n.midi & 0x7f, 96] });
      tr1.push({ tick: t1, order: 1, data: [0x80, n.midi & 0x7f, 0] });
    }

    // Track 2: Accompaniment Chords (Channel 1, Electric Piano)
    const tr2 = [{ tick: 0, order: 1, data: [0xc1, 0x04] }];
    for (const ch of result.accompanimentChords) {
      const t0 = Math.round(ch.startBeat * ppq);
      const t1 = Math.round((ch.startBeat + ch.durBeats * 0.96) * ppq);
      for (const m of ch.notes) {
        tr2.push({ tick: t0, order: 2, data: [0x91, m & 0x7f, 68] });
        tr2.push({ tick: t1, order: 1, data: [0x81, m & 0x7f, 0] });
      }
    }

    const header = [
      0x4d, 0x54, 0x68, 0x64, // 'MThd'
      0x00, 0x00, 0x00, 0x06,
      0x00, 0x01,             // Format 1 (multi-track)
      0x00, 0x02,             // 2 tracks
      (ppq >> 8) & 0xff, ppq & 0xff
    ];

    return new Uint8Array([...header, ...buildMidiTrack(tr1), ...buildMidiTrack(tr2)]);
  }

  function exportMusicXML(result, title = 'SsamPong Transcription') {
    const divs = 2; // 2 divisions per quarter note (supports 8th notes cleanly)
    const pitchXML = (midi) => {
      const pc = ((midi % 12) + 12) % 12;
      const oct = Math.floor(midi / 12) - 1;
      const stepMap = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
      const alterMap = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
      return `<pitch><step>${stepMap[pc]}</step>${alterMap[pc] ? '<alter>1</alter>' : ''}<octave>${oct}</octave></pitch>`;
    };
    const typeFromBeats = (b) => b >= 4 ? 'whole' : b >= 2 ? 'half' : b >= 1 ? 'quarter' : 'eighth';

    let measuresXML = '';
    const numM = Math.max(1, result.measures);

    for (let m = 0; m < numM; m++) {
      const bStart = m * 4, bEnd = bStart + 4;
      measuresXML += `    <measure number="${m + 1}">\n`;
      if (m === 0) {
        measuresXML += `      <attributes><divisions>${divs}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>\n`;
      }

      // Melody notes in this measure (Staff 1)
      const mNotes = result.melodyNotes.filter(n => n.startBeat >= bStart && n.startBeat < bEnd);
      let cursor = bStart;
      for (const n of mNotes) {
        if (n.startBeat > cursor) {
          const rDur = Math.round((n.startBeat - cursor) * divs);
          measuresXML += `      <note><rest/><duration>${rDur}</duration><staff>1</staff></note>\n`;
        }
        const clipped = Math.min(n.durBeats, bEnd - n.startBeat);
        const dur = Math.max(1, Math.round(clipped * divs));
        measuresXML += `      <note>${pitchXML(n.midi)}<duration>${dur}</duration><type>${typeFromBeats(clipped)}</type><staff>1</staff></note>\n`;
        cursor = n.startBeat + clipped;
      }
      if (cursor < bEnd) {
        measuresXML += `      <note><rest/><duration>${Math.round((bEnd - cursor) * divs)}</duration><staff>1</staff></note>\n`;
      }

      // Backup 4 beats to write Staff 2 (Accompaniment Chords)
      measuresXML += `      <backup><duration>${4 * divs}</duration></backup>\n`;
      const cList = result.accompanimentChords.filter(c => c.startBeat >= bStart && c.startBeat < bEnd);
      let cCur = bStart;
      for (const ch of cList) {
        if (ch.startBeat > cCur) {
          measuresXML += `      <note><rest/><duration>${Math.round((ch.startBeat - cCur) * divs)}</duration><staff>2</staff></note>\n`;
        }
        const clipped = Math.min(ch.durBeats, bEnd - ch.startBeat);
        const dur = Math.max(1, Math.round(clipped * divs));
        ch.notes.forEach((midi, idx) => {
          measuresXML += `      <note>${idx > 0 ? '<chord/>' : ''}${pitchXML(midi)}<duration>${dur}</duration><type>${typeFromBeats(clipped)}</type><staff>2</staff></note>\n`;
        });
        cCur = ch.startBeat + clipped;
      }
      if (cCur < bEnd) {
        measuresXML += `      <note><rest/><duration>${Math.round((bEnd - cCur) * divs)}</duration><staff>2</staff></note>\n`;
      }
      measuresXML += `    </measure>\n`;
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>${title}</work-title></work>
  <part-list><score-part id="P1"><part-name>Piano (Melody + Chords)</part-name></score-part></part-list>
  <part id="P1">
${measuresXML}  </part>
</score-partwise>`;
  }

  return {
    NOTE_NAMES,
    SOLFEGE_KO,
    DEMO_SONGS,
    FastFFT,
    midiToFreq,
    freqToMidi,
    midiToName,
    midiToKo,
    analyzeFrameSpectrum,
    matchChord,
    transcribePCM,
    synthesizeDemoPCM,
    exportMIDI,
    exportMusicXML
  };
});
