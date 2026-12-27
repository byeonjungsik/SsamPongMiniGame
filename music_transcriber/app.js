/**
 * 🎼 쌈뽕 AI 악보 채보 스튜디오 컨트롤러
 * - 실시간 마이크 녹음 + 듀얼 대역 FFT 스펙트럼 시각화 + 실시간 음정/코드 캐치
 * - 오디오 파일 업로드(MP3/WAV/OGG/M4A) & 드래그 앤 드롭 분석
 * - 내장 테스트 곡 (실제 폴리포닉 PCM 오디오 합성 → DSP 분석)
 * - Web Audio 그랜드 피아노(멜로디) + 일렉 피아노(반주) 독립 재생 & 원음 비교
 * - MIDI (.mid), PNG 이미지, MusicXML (.musicxml) 원클릭 내보내기
 */

(function () {
  'use strict';

  const Analyzer = window.MusicAnalyzer;
  const SheetRenderer = window.SheetRenderer;

  class MusicTranscriberApp {
    constructor() {
      this.audioCtx = null;
      this.sheet = new SheetRenderer(document.getElementById('sheetCanvas'));
      this.specCanvas = document.getElementById('spectrumCanvas');
      this.specCtx = this.specCanvas.getContext('2d');

      this.currentScore = null;
      this.currentTitle = '새 악보';
      this.originalAudioBuffer = null;
      this.origSource = null;

      // Playback state
      this.isPlaying = false;
      this.playMelody = true;
      this.playAccomp = true;
      this.playbackSpeed = 1.0;
      this.playRaf = null;
      this.activeNodes = [];

      // Live Mic Recording state
      this.isRecording = false;
      this.micStream = null;
      this.micAnalyser = null;
      this.micProcessor = null;
      this.recordedChunks = [];
      this.recordedSampleRate = 44100;
      this.recStartTime = 0;
      this.recTimerInterval = null;
      this.liveSpecData = null;

      this.cacheDOM();
      this.bindEvents();
      this.resizeSpectrum();
      this.sheet.render();
      this.startVisualizerLoop();
    }

    cacheDOM() {
      this.elStatus = document.getElementById('engine-status');
      this.elRecTimer = document.getElementById('rec-timer');
      this.btnMic = document.getElementById('btn-mic-toggle');
      this.elDropZone = document.getElementById('drop-zone');
      this.elFileInput = document.getElementById('audio-file-input');

      this.elLiveMel = document.getElementById('live-melody-val');
      this.elLiveMelKo = document.getElementById('live-melody-ko');
      this.elLiveChord = document.getElementById('live-chord-val');
      this.elLiveChordSub = document.getElementById('live-chord-sub');
      this.elBpmVal = document.getElementById('detected-bpm-val');
      this.elKeyVal = document.getElementById('detected-key-val');

      this.elChordsStrip = document.getElementById('chords-strip');
      this.elChordPills = document.getElementById('chord-pills');

      this.btnPlaySheet = document.getElementById('btn-play-sheet');
      this.btnStopSheet = document.getElementById('btn-stop-sheet');
      this.btnPlayOrig = document.getElementById('btn-play-orig');
      this.btnToggleMel = document.getElementById('toggle-melody');
      this.btnToggleAcc = document.getElementById('toggle-accomp');
      this.elSpeed = document.getElementById('playback-speed');
      this.elSpeedVal = document.getElementById('playback-speed-val');
      this.elLabelMode = document.getElementById('label-mode-select');
      this.btnTheme = document.getElementById('btn-theme-toggle');
      this.elSheetStage = document.getElementById('sheet-stage');

      this.btnMidi = document.getElementById('btn-export-midi');
      this.btnPng = document.getElementById('btn-export-png');
      this.btnXml = document.getElementById('btn-export-xml');
    }

    ensureAudioCtx() {
      if (!this.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AC();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      return this.audioCtx;
    }

    bindEvents() {
      window.addEventListener('resize', () => {
        this.resizeSpectrum();
        this.sheet.render();
      });

      // Live Mic Toggle
      this.btnMic.addEventListener('click', () => {
        if (this.isRecording) this.stopMicAndTranscribe();
        else this.startMicListening();
      });

      // File Picker & Drag-and-Drop
      this.elFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) this.handleAudioFile(file);
        e.target.value = '';
      });

      this.elDropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        this.elDropZone.classList.add('drag-over');
      });
      this.elDropZone.addEventListener('dragleave', () => {
        this.elDropZone.classList.remove('drag-over');
      });
      this.elDropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        this.elDropZone.classList.remove('drag-over');
        const file = e.dataTransfer && e.dataTransfer.files[0];
        if (file) this.handleAudioFile(file);
      });

      // Built-in Demo Audio Buttons
      document.querySelectorAll('.demo-btn').forEach(btn => {
        btn.addEventListener('click', () => this.runDemoSong(btn.dataset.demo));
      });

      // Playback & Mixer Controls
      this.btnPlaySheet.addEventListener('click', () => this.playSheetMusic());
      this.btnStopSheet.addEventListener('click', () => this.stopPlayback());
      this.btnPlayOrig.addEventListener('click', () => this.playOriginalAudio());

      this.btnToggleMel.addEventListener('click', () => {
        this.playMelody = !this.playMelody;
        this.btnToggleMel.classList.toggle('active', this.playMelody);
        this.btnToggleMel.innerText = this.playMelody ? '🎵 멜로디 ON' : '🎵 멜로디 OFF';
        this.sheet.showMelody = this.playMelody;
        this.sheet.render();
      });

      this.btnToggleAcc.addEventListener('click', () => {
        this.playAccomp = !this.playAccomp;
        this.btnToggleAcc.classList.toggle('active', this.playAccomp);
        this.btnToggleAcc.innerText = this.playAccomp ? '🎹 반주 ON' : '🎹 반주 OFF';
        this.sheet.showAccomp = this.playAccomp;
        this.sheet.render();
      });

      this.elSpeed.addEventListener('input', (e) => {
        this.playbackSpeed = parseFloat(e.target.value);
        this.elSpeedVal.innerText = `${this.playbackSpeed.toFixed(2)}x`;
      });

      this.elLabelMode.addEventListener('change', (e) => {
        this.sheet.labelMode = e.target.value;
        this.sheet.render();
      });

      this.btnTheme.addEventListener('click', () => {
        const next = this.sheet.paperTheme === 'paper' ? 'dark' : 'paper';
        this.sheet.paperTheme = next;
        this.elSheetStage.classList.toggle('dark-stage', next === 'dark');
        this.btnTheme.innerText = next === 'paper' ? '📄 백지 악보' : '🌙 다크 악보';
        this.sheet.render();
      });

      // Exporters
      this.btnMidi.addEventListener('click', () => this.downloadMIDI());
      this.btnPng.addEventListener('click', () => this.downloadPNG());
      this.btnXml.addEventListener('click', () => this.downloadMusicXML());
    }

    setStatus(text, isRecording = false) {
      this.elStatus.innerText = text;
      this.elStatus.classList.toggle('recording', isRecording);
    }

    // =========================================================================
    // 1. LIVE MIC LISTENING & RECORDING
    // =========================================================================
    async startMicListening() {
      this.stopPlayback();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: true
          }
        });

        const ctx = this.ensureAudioCtx();
        this.micStream = stream;
        this.recordedSampleRate = ctx.sampleRate;
        this.recordedChunks = [];

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 4096;
        analyser.smoothingTimeConstant = 0.65;

        // Capture raw PCM chunks for full-quality Grand Staff transcription on stop
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (ev) => {
          if (!this.isRecording) return;
          const ch = ev.inputBuffer.getChannelData(0);
          this.recordedChunks.push(new Float32Array(ch));
        };

        source.connect(analyser);
        source.connect(processor);
        processor.connect(ctx.destination);

        this.micAnalyser = analyser;
        this.micProcessor = processor;
        this.micSource = source;
        this.liveSpecData = new Float32Array(analyser.frequencyBinCount);
        this.isRecording = true;
        this.recStartTime = Date.now();

        this.btnMic.innerText = '⏹ 정지 & 악보 생성';
        this.btnMic.classList.add('listening');
        this.setStatus('🎙️ 실시간 듣는 중... 노래를 들려준 뒤 [정지 & 악보 생성]을 누르세요!', true);

        this.recTimerInterval = setInterval(() => {
          const sec = Math.floor((Date.now() - this.recStartTime) / 1000);
          const mm = String(Math.floor(sec / 60)).padStart(2, '0');
          const ss = String(sec % 60).padStart(2, '0');
          this.elRecTimer.innerText = `${mm}:${ss}`;
        }, 250);
      } catch (err) {
        alert('❌ 마이크 권한을 가져올 수 없습니다.\n브라우저 주소창의 마이크 권한을 허용하거나 음원 파일 업로드 / 테스트 곡을 이용해 주세요!\n\n(' + err.message + ')');
      }
    }

    stopMicAndTranscribe() {
      if (!this.isRecording) return;
      this.isRecording = false;
      clearInterval(this.recTimerInterval);

      if (this.micProcessor) { this.micProcessor.disconnect(); this.micProcessor = null; }
      if (this.micSource) { this.micSource.disconnect(); this.micSource = null; }
      if (this.micStream) {
        this.micStream.getTracks().forEach(t => t.stop());
        this.micStream = null;
      }
      this.micAnalyser = null;

      this.btnMic.innerText = '🎙️ 듣기 시작';
      this.btnMic.classList.remove('listening');

      // Merge recorded Float32Array chunks
      const totalLen = this.recordedChunks.reduce((s, c) => s + c.length, 0);
      if (totalLen < this.recordedSampleRate * 0.4) {
        this.setStatus('⚠️ 녹음 길이가 너무 짧습니다. 1초 이상 소리를 들려주세요.');
        return;
      }

      const merged = new Float32Array(totalLen);
      let off = 0;
      for (const ch of this.recordedChunks) {
        merged.set(ch, off);
        off += ch.length;
      }

      // Store original AudioBuffer for playback comparison
      const ctx = this.ensureAudioCtx();
      const ab = ctx.createBuffer(1, merged.length, this.recordedSampleRate);
      ab.getChannelData(0).set(merged);
      this.originalAudioBuffer = ab;

      const nowStr = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      this.runTranscription(merged, this.recordedSampleRate, `🎙️ 라이브 채보 악보 (${nowStr})`);
    }

    // =========================================================================
    // 2. AUDIO FILE UPLOAD (MP3 / WAV / OGG / M4A)
    // =========================================================================
    async handleAudioFile(file) {
      this.stopPlayback();
      this.setStatus(`⏳ "${file.name}" 오디오 디코딩 중...`);

      try {
        const ctx = this.ensureAudioCtx();
        const arrBuf = await file.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(arrBuf);
        this.originalAudioBuffer = audioBuf;

        // Mix down to mono Float32Array
        const len = audioBuf.length;
        const mono = new Float32Array(len);
        const numCh = audioBuf.numberOfChannels;
        for (let c = 0; c < numCh; c++) {
          const chData = audioBuf.getChannelData(c);
          for (let i = 0; i < len; i++) mono[i] += chData[i] / numCh;
        }

        const cleanName = file.name.replace(/\.[^.]+$/, '');
        this.runTranscription(mono, audioBuf.sampleRate, `🎵 ${cleanName}`);
      } catch (err) {
        this.setStatus('❌ 오디오 파일 디코딩 실패');
        alert('❌ 지원하지 않거나 손상된 오디오 파일입니다.\nMP3, WAV, OGG, M4A 파일을 사용해 주세요.\n(' + err.message + ')');
      }
    }

    // =========================================================================
    // 3. BUILT-IN POLYPHONIC AUDIO DEMO (Genuine PCM -> DSP Transcription!)
    // =========================================================================
    runDemoSong(songId) {
      this.stopPlayback();
      const ctx = this.ensureAudioCtx();
      const sr = ctx.sampleRate || 44100;
      this.setStatus('🎹 폴리포닉 원음 오디오 합성 및 DSP 분석 중...');

      setTimeout(() => {
        const { samples, sampleRate, song } = Analyzer.synthesizeDemoPCM(songId, sr);
        const ab = ctx.createBuffer(1, samples.length, sampleRate);
        ab.getChannelData(0).set(samples);
        this.originalAudioBuffer = ab;
        this.runTranscription(samples, sampleRate, song.title);
      }, 20);
    }

    // =========================================================================
    // 4. CORE DSP TRANSCRIPTION RUNNER
    // =========================================================================
    runTranscription(monoSamples, sampleRate, title) {
      this.setStatus('🔬 FFT 주파수 분리 & 멜로디·반주 코드 추출 중...');

      setTimeout(() => {
        const t0 = performance.now();
        const result = Analyzer.transcribePCM(monoSamples, sampleRate);
        const dt = Math.round(performance.now() - t0);

        this.currentScore = result;
        this.currentTitle = title;

        // Update Readout UI
        this.elBpmVal.innerText = `${result.bpm} BPM`;
        this.elKeyVal.innerText = result.key.label;

        if (result.melodyNotes.length > 0) {
          const first = result.melodyNotes[0];
          this.elLiveMel.innerText = first.name;
          this.elLiveMelKo.innerText = `총 ${result.melodyNotes.length}개 음표`;
        } else {
          this.elLiveMel.innerText = '—';
          this.elLiveMelKo.innerText = '감지된 음 없음';
        }

        if (result.accompanimentChords.length > 0) {
          this.elLiveChord.innerText = result.accompanimentChords[0].symbol;
          this.elLiveChordSub.innerText = `총 ${result.accompanimentChords.length}개 코드`;
          this.renderChordStrip(result.accompanimentChords);
        } else {
          this.elLiveChord.innerText = '—';
          this.elLiveChordSub.innerText = '반주 없음';
          this.elChordsStrip.classList.add('hidden');
        }

        // Enable controls
        const hasData = result.melodyNotes.length > 0 || result.accompanimentChords.length > 0;
        this.btnPlaySheet.disabled = !hasData;
        this.btnStopSheet.disabled = !hasData;
        this.btnPlayOrig.disabled = !this.originalAudioBuffer;
        this.btnMidi.disabled = !hasData;
        this.btnPng.disabled = !hasData;
        this.btnXml.disabled = !hasData;

        // Render Grand Staff Sheet Music!
        this.sheet.setPlayhead(-1);
        this.sheet.setScore(result, title);

        this.setStatus(`✅ 채보 완료 (${dt}ms) — 멜로디 ${result.melodyNotes.length}음 · 반주 ${result.accompanimentChords.length}코드 추출!`);
      }, 25);
    }

    renderChordStrip(chords) {
      this.elChordsStrip.classList.remove('hidden');
      this.elChordPills.innerHTML = '';
      // Collapse consecutive duplicates for concise chord progression preview
      const compact = [];
      for (const ch of chords) {
        if (compact.length === 0 || compact[compact.length - 1] !== ch.symbol) {
          compact.push(ch.symbol);
        }
      }
      compact.slice(0, 24).forEach((sym, i) => {
        if (i > 0) {
          const arr = document.createElement('span');
          arr.className = 'chord-arrow';
          arr.innerText = '→';
          this.elChordPills.appendChild(arr);
        }
        const pill = document.createElement('span');
        pill.className = 'chord-pill';
        pill.innerText = sym;
        this.elChordPills.appendChild(pill);
      });
    }

    // =========================================================================
    // 5. DUAL-TRACK SHEET MUSIC PLAYBACK (Piano Melody + Warm Chord Accomp)
    // =========================================================================
    schedulePianoNote(ctx, midi, startTime, durSec, gainVal, isMelody) {
      const freq = Analyzer.midiToFreq(midi);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = isMelody ? 'triangle' : 'sine';
      osc2.type = isMelody ? 'sine' : 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(isMelody ? 0.25 : 0.12, startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isMelody ? 2800 : 1200, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(gainVal, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(gainVal * 0.45, startTime + Math.min(durSec, 0.4));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durSec + 0.06);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + durSec + 0.08);
      osc2.stop(startTime + durSec + 0.08);

      this.activeNodes.push(osc1, osc2);
    }

    playSheetMusic() {
      if (!this.currentScore) return;
      this.stopPlayback();

      const ctx = this.ensureAudioCtx();
      const score = this.currentScore;
      const effBpm = score.bpm * this.playbackSpeed;
      const secPerBeat = 60 / effBpm;
      const startAt = ctx.currentTime + 0.08;

      if (this.playMelody) {
        for (const n of score.melodyNotes) {
          const t0 = startAt + n.startBeat * secPerBeat;
          const dur = Math.max(0.12, n.durBeats * secPerBeat * 0.92);
          this.schedulePianoNote(ctx, n.midi, t0, dur, 0.24, true);
        }
      }

      if (this.playAccomp) {
        for (const ch of score.accompanimentChords) {
          const t0 = startAt + ch.startBeat * secPerBeat;
          const dur = Math.max(0.2, ch.durBeats * secPerBeat * 0.95);
          for (const m of ch.notes) {
            this.schedulePianoNote(ctx, m, t0, dur, 0.095, false);
          }
        }
      }

      this.isPlaying = true;
      this.btnPlaySheet.innerText = '🔊 재생 중...';
      const totalBeats = score.totalBeats || (score.measures * 4);

      const tickPlayhead = () => {
        if (!this.isPlaying) return;
        const elapsed = ctx.currentTime - startAt;
        const beat = elapsed / secPerBeat;
        if (beat >= totalBeats + 0.5) {
          this.stopPlayback();
          return;
        }
        if (beat >= 0) {
          this.sheet.setPlayhead(beat);
          // Update live readout boxes with currently playing note & chord!
          const curMel = score.melodyNotes.find(n => beat >= n.startBeat && beat < n.startBeat + n.durBeats);
          if (curMel) {
            this.elLiveMel.innerText = curMel.name;
            this.elLiveMelKo.innerText = curMel.ko;
          }
          const curCh = score.accompanimentChords.find(c => beat >= c.startBeat && beat < c.startBeat + c.durBeats);
          if (curCh) {
            this.elLiveChord.innerText = curCh.symbol;
            this.elLiveChordSub.innerText = curCh.notes.map(Analyzer.midiToKo).join('·');
          }
        }
        this.playRaf = requestAnimationFrame(tickPlayhead);
      };
      this.playRaf = requestAnimationFrame(tickPlayhead);
    }

    playOriginalAudio() {
      if (!this.originalAudioBuffer) return;
      this.stopPlayback();
      const ctx = this.ensureAudioCtx();
      const src = ctx.createBufferSource();
      src.buffer = this.originalAudioBuffer;
      src.connect(ctx.destination);
      src.onended = () => {
        this.origSource = null;
        this.btnPlayOrig.innerText = '🔊 원음 듣기';
      };
      src.start();
      this.origSource = src;
      this.btnPlayOrig.innerText = '⏹ 원음 정지';
    }

    stopPlayback() {
      this.isPlaying = false;
      if (this.playRaf) {
        cancelAnimationFrame(this.playRaf);
        this.playRaf = null;
      }
      for (const node of this.activeNodes) {
        try { node.stop(); } catch (_) {}
      }
      this.activeNodes = [];
      if (this.origSource) {
        try { this.origSource.stop(); } catch (_) {}
        this.origSource = null;
        this.btnPlayOrig.innerText = '🔊 원음 듣기';
      }
      this.btnPlaySheet.innerText = '▶ 악보 재생';
      this.sheet.setPlayhead(-1);
    }

    // =========================================================================
    // 6. DUAL-BAND REAL-TIME SPECTRUM VISUALIZER
    // =========================================================================
    resizeSpectrum() {
      const parent = this.specCanvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.specW = parent.clientWidth;
      this.specH = parent.clientHeight;
      this.specCanvas.width = Math.floor(this.specW * dpr);
      this.specCanvas.height = Math.floor(this.specH * dpr);
      this.specDpr = dpr;
    }

    startVisualizerLoop() {
      let frameTick = 0;
      const draw = () => {
        const ctx = this.specCtx;
        const w = this.specW, h = this.specH;
        ctx.save();
        ctx.scale(this.specDpr || 1, this.specDpr || 1);
        ctx.clearRect(0, 0, w, h);

        // Background subtle grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let y = 30; y < h; y += 30) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }

        const bars = 64;
        const barW = (w - 24) / bars;
        const splitBar = 22; // Left = Accompaniment (65..320Hz), Right = Melody (320..2200Hz)

        if (this.isRecording && this.micAnalyser && this.liveSpecData) {
          const byteFreq = new Uint8Array(this.micAnalyser.frequencyBinCount);
          this.micAnalyser.getByteFrequencyData(byteFreq);

          // Convert to linear magnitude for live note/chord readout every 4 frames
          if ((frameTick++ & 3) === 0) {
            const mag = new Float32Array(byteFreq.length);
            for (let i = 0; i < byteFreq.length; i++) mag[i] = byteFreq[i] / 255;
            const info = Analyzer.analyzeFrameSpectrum(mag, this.recordedSampleRate, this.micAnalyser.fftSize);
            if (info.melMidi !== -1) {
              this.elLiveMel.innerText = Analyzer.midiToName(info.melMidi);
              this.elLiveMelKo.innerText = Analyzer.midiToKo(info.melMidi);
            }
            if (info.rms > 0.08) {
              const { chord } = Analyzer.matchChord(info.chroma, info.bassMidi !== -1 ? info.bassMidi % 12 : -1);
              this.elLiveChord.innerText = chord.name;
              this.elLiveChordSub.innerText = '실시간 코드';
            }
          }

          // Log-spaced frequency bars (60Hz .. 2400Hz)
          const binHz = this.recordedSampleRate / this.micAnalyser.fftSize;
          for (let i = 0; i < bars; i++) {
            const freq = 60 * Math.pow(40, i / bars);
            const bin = Math.min(byteFreq.length - 1, Math.round(freq / binHz));
            const val = byteFreq[bin] / 255;
            const bh = Math.max(3, val * (h - 32));
            ctx.fillStyle = i < splitBar ? 'rgba(167, 139, 250, 0.85)' : 'rgba(56, 189, 248, 0.9)';
            ctx.fillRect(12 + i * barW, h - bh - 6, barW - 2, bh);
          }
        } else {
          // Calm ambient animated equalizer wave when idle or playing back
          const t = performance.now() * 0.003;
          const amp = this.isPlaying ? 0.52 : 0.14;
          for (let i = 0; i < bars; i++) {
            const wave = Math.abs(Math.sin(t + i * 0.28) * Math.cos(t * 0.7 - i * 0.15));
            const bh = Math.max(4, wave * amp * (h - 34));
            ctx.fillStyle = i < splitBar ? 'rgba(167, 139, 250, 0.55)' : 'rgba(56, 189, 248, 0.65)';
            ctx.fillRect(12 + i * barW, h - bh - 6, barW - 2, bh);
          }
        }

        // Divider line between Accompaniment & Melody frequency bands
        const splitX = 12 + splitBar * barW;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(splitX, 24); ctx.lineTo(splitX, h - 6); ctx.stroke();
        ctx.setLineDash([]);

        ctx.restore();
        requestAnimationFrame(draw);
      };
      requestAnimationFrame(draw);
    }

    // =========================================================================
    // 7. EXPORTS (MIDI / PNG / MusicXML)
    // =========================================================================
    triggerDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    safeFileBase() {
      return (this.currentTitle || 'ssampong_sheet').replace(/[^\w가-힣\s-]/g, '').trim().replace(/\s+/g, '_') || 'ssampong_sheet';
    }

    downloadMIDI() {
      if (!this.currentScore) return;
      const bytes = Analyzer.exportMIDI(this.currentScore);
      this.triggerDownload(new Blob([bytes], { type: 'audio/midi' }), `${this.safeFileBase()}.mid`);
    }

    downloadPNG() {
      if (!this.currentScore) return;
      const dataUrl = this.sheet.exportPNGDataURL();
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${this.safeFileBase()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    downloadMusicXML() {
      if (!this.currentScore) return;
      const xml = Analyzer.exportMusicXML(this.currentScore, this.currentTitle);
      this.triggerDownload(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }), `${this.safeFileBase()}.musicxml`);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.musicTranscriberApp = new MusicTranscriberApp();
  });
})();
