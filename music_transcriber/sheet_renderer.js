/**
 * 🎼 쌈뽕 큰보표 (Grand Staff) 고해상도 악보 렌더러
 * - 높은음자리표(멜로디) + 낮은음자리표(반주 화음) + 코드 기호 + 마디 번호
 * - 온음표/점2분/2분/점4분/4분/8분음표, 덧줄(Ledger Lines), #(올림표) 완벽 렌더링
 * - 계이름(도레미 / CDE) 토글 표시 & 재생 커서(Playhead) 실시간 하이라이트
 * - 고해상도 PNG 악보 이미지 내보내기 지원
 */

(function (root, factory) {
  root.SheetRenderer = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Diatonic step from C0 (0=C, 1=D, 2=E, 3=F, 4=G, 5=A, 6=B)
  const PC_TO_DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const PC_IS_SHARP    = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];

  function midiToDiatonic(midi) {
    const oct = Math.floor(midi / 12) - 1;
    const pc = ((midi % 12) + 12) % 12;
    return {
      step: oct * 7 + PC_TO_DIATONIC[pc],
      sharp: PC_IS_SHARP[pc] === 1
    };
  }

  // Reference diatonic steps for the BOTTOM line of each staff:
  // Treble bottom line = E4 (oct 4 * 7 + 2 = 30), top line = F5 (38), middle line = B4 (34)
  // Bass bottom line   = G2 (oct 2 * 7 + 4 = 18), top line = A3 (26), middle line = D3 (22)
  const TREBLE_BOTTOM = 30; // E4
  const BASS_BOTTOM   = 18; // G2

  class SheetRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.score = null;
      this.title = '새 악보';
      this.labelMode = 'ko'; // 'ko' (도레미) | 'en' (C5) | 'none'
      this.paperTheme = 'paper'; // 'paper' (백지 악보) | 'dark' (다크 스튜디오)
      this.showMelody = true;
      this.showAccomp = true;
      this.playheadBeat = -1; // >= 0 during playback
      this.measuresPerLine = 4;

      // Layout metrics
      this.lineGap = 11;        // vertical pixels between staff lines
      this.halfGap = 5.5;       // 1 diatonic step = half lineGap
      this.systemHeight = 250;  // total height per grand staff system
      this.headerHeight = 82;
      this.padX = 36;
      this.clefAreaW = 74;
    }

    setScore(score, title) {
      this.score = score;
      if (title) this.title = title;
      this.render();
    }

    setPlayhead(beat) {
      this.playheadBeat = beat;
      this.render();
    }

    getPalette() {
      if (this.paperTheme === 'dark') {
        return {
          bg: '#0d1424',
          ink: '#e2e8f0',
          staff: 'rgba(148, 163, 184, 0.42)',
          barline: 'rgba(148, 163, 184, 0.55)',
          melody: '#38bdf8',
          accomp: '#a78bfa',
          chord: '#fbbf24',
          label: '#94a3b8',
          active: '#f43f5e',
          playhead: 'rgba(56, 189, 248, 0.85)',
          playheadGlow: 'rgba(56, 189, 248, 0.16)',
          meta: '#94a3b8'
        };
      }
      return {
        bg: '#fcfbf7',
        ink: '#1e293b',
        staff: '#475569',
        barline: '#334155',
        melody: '#0f172a',
        accomp: '#334155',
        chord: '#2563eb',
        label: '#0284c7',
        active: '#e11d48',
        playhead: 'rgba(225, 29, 72, 0.85)',
        playheadGlow: 'rgba(225, 29, 72, 0.11)',
        meta: '#64748b'
      };
    }

    render(targetCanvas = null, forcePaper = false) {
      const canvas = targetCanvas || this.canvas;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const dpr = targetCanvas ? 2 : Math.min(window.devicePixelRatio || 1, 2);

      const containerW = targetCanvas
        ? 1060
        : Math.max(660, (canvas.parentElement ? canvas.parentElement.clientWidth - 4 : 920));

      const numMeasures = this.score ? Math.max(4, this.score.measures) : 4;
      const numSystems = Math.ceil(numMeasures / this.measuresPerLine);
      const totalH = this.headerHeight + numSystems * this.systemHeight + 36;

      canvas.width = Math.floor(containerW * dpr);
      canvas.height = Math.floor(totalH * dpr);
      if (!targetCanvas) {
        canvas.style.width = containerW + 'px';
        canvas.style.height = totalH + 'px';
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const savedTheme = this.paperTheme;
      if (forcePaper) this.paperTheme = 'paper';
      const P = this.getPalette();
      if (forcePaper) this.paperTheme = savedTheme;

      // Background
      ctx.fillStyle = P.bg;
      ctx.fillRect(0, 0, containerW, totalH);

      // Header: Title + BPM + Key
      ctx.fillStyle = P.ink;
      ctx.font = '800 22px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(this.title || '쌈뽕 AI 채보 악보', containerW * 0.5, 18);

      if (this.score) {
        ctx.fillStyle = P.meta;
        ctx.font = '600 13px Pretendard, sans-serif';
        const keyStr = this.score.key ? this.score.key.label : 'C Major';
        ctx.fillText(`♩ = ${this.score.bpm} BPM   |   조성: ${keyStr}   |   박자: 4/4   |   멜로디 ${this.score.melodyNotes.length}음 · 반주 ${this.score.accompanimentChords.length}코드`, containerW * 0.5, 48);
      } else {
        ctx.fillStyle = P.meta;
        ctx.font = '500 13px Pretendard, sans-serif';
        ctx.fillText('노래 파일을 올리거나, 마이크로 들려주거나, 테스트 곡을 선택하면 멜로디와 반주 악보가 생성됩니다.', containerW * 0.5, 50);
      }

      // Draw each Grand Staff system
      const usableW = containerW - this.padX * 2;

      for (let sys = 0; sys < numSystems; sys++) {
        const mStart = sys * this.measuresPerLine;
        const mCount = Math.min(this.measuresPerLine, numMeasures - mStart);
        const sysTop = this.headerHeight + sys * this.systemHeight;
        const trebleTop = sysTop + 44;         // Top line of Treble staff (F5)
        const trebleBot = trebleTop + 4 * this.lineGap; // Bottom line (E4)
        const bassTop   = trebleBot + 58;      // Top line of Bass staff (A3)
        const bassBot   = bassTop + 4 * this.lineGap;   // Bottom line (G2)

        const xLeft = this.padX;
        const xRight = this.padX + usableW;
        const firstMeasureX = xLeft + this.clefAreaW;
        const measureW = (usableW - this.clefAreaW) / this.measuresPerLine;

        // 1. Staff Lines (5 Treble + 5 Bass)
        ctx.strokeStyle = P.staff;
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 5; i++) {
          const yt = trebleTop + i * this.lineGap;
          ctx.beginPath(); ctx.moveTo(xLeft, yt); ctx.lineTo(xRight, yt); ctx.stroke();
          const yb = bassTop + i * this.lineGap;
          ctx.beginPath(); ctx.moveTo(xLeft, yb); ctx.lineTo(xRight, yb); ctx.stroke();
        }

        // Left Grand Staff Connector Bar + Curly Brace
        ctx.strokeStyle = P.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(xLeft, trebleTop);
        ctx.lineTo(xLeft, bassBot);
        ctx.stroke();

        this.drawBrace(ctx, xLeft - 4, trebleTop, bassBot, P.ink);

        // Track Labels ("멜로디" / "반주") on first system
        if (sys === 0) {
          ctx.fillStyle = P.meta;
          ctx.font = '700 10px Pretendard, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText('멜로디', xLeft - 10, trebleTop + 18);
          ctx.fillText('반주', xLeft - 10, bassTop + 18);
        }

        // Clefs (Unicode musical glyphs rendered cleanly with fallback)
        ctx.fillStyle = P.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '56px "Segoe UI Symbol", "Apple Symbols", serif';
        ctx.fillText('𝄞', xLeft + 6, trebleBot + 6);
        ctx.font = '42px "Segoe UI Symbol", "Apple Symbols", serif';
        ctx.fillText('𝄢', xLeft + 9, bassTop + 34);

        // 4/4 Time Signature on first system
        if (sys === 0) {
          ctx.font = '800 20px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText('4', xLeft + 55, trebleTop + 20);
          ctx.fillText('4', xLeft + 55, trebleTop + 40);
          ctx.fillText('4', xLeft + 55, bassTop + 20);
          ctx.fillText('4', xLeft + 55, bassTop + 40);
        }

        // Measure Barlines & Measure Numbers
        for (let mi = 0; mi < mCount; mi++) {
          const mNum = mStart + mi;
          const mx0 = firstMeasureX + mi * measureW;
          const mx1 = mx0 + measureW;

          // Measure number
          ctx.fillStyle = P.meta;
          ctx.font = '600 10px Pretendard, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`${mNum + 1}`, mx0 + 4, trebleTop - 22);

          // End barline (double final bar on very last measure!)
          ctx.strokeStyle = P.barline;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(mx1, trebleTop);
          ctx.lineTo(mx1, bassBot);
          ctx.stroke();

          if (mNum === numMeasures - 1) {
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(mx1 - 5, trebleTop);
            ctx.lineTo(mx1 - 5, bassBot);
            ctx.stroke();
          }

          // Playhead Highlight Band & Vertical Cursor inside active measure!
          if (this.playheadBeat >= mNum * 4 && this.playheadBeat < (mNum + 1) * 4) {
            const frac = (this.playheadBeat - mNum * 4) / 4;
            const px = mx0 + 14 + frac * (measureW - 22);
            ctx.fillStyle = P.playheadGlow;
            ctx.fillRect(px - 10, trebleTop - 24, 20, bassBot - trebleTop + 42);
            ctx.strokeStyle = P.playhead;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px, trebleTop - 24);
            ctx.lineTo(px, bassBot + 18);
            ctx.stroke();
          }

          if (!this.score) continue;

          const bStart = mNum * 4;
          const bEnd = bStart + 4;
          const beatToX = (beat) => mx0 + 16 + ((beat - bStart) / 4) * (measureW - 24);

          // 2. Draw Accompaniment Chord Symbols (above Treble) & Chord Notes (in Bass)
          const barChords = this.score.accompanimentChords.filter(c => c.startBeat >= bStart && c.startBeat < bEnd);
          for (const ch of barChords) {
            const cx = beatToX(ch.startBeat);
            const isActive = this.playheadBeat >= ch.startBeat && this.playheadBeat < ch.startBeat + ch.durBeats;

            // Bold Chord Symbol above Treble Staff
            if (this.showAccomp) {
              ctx.fillStyle = isActive ? P.active : P.chord;
              ctx.font = '800 14px Pretendard, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.fillText(ch.symbol, cx, trebleTop - 10);

              // Stacked Bass Clef Chord Notes
              const bassYs = ch.notes.map(midi => {
                const { step, sharp } = midiToDiatonic(midi);
                return { midi, step, sharp, y: bassBot - (step - BASS_BOTTOM) * this.halfGap };
              });
              this.drawChordStack(ctx, cx, bassYs, ch.durBeats, bassTop, bassBot, isActive ? P.active : P.accomp, P);
            }
          }

          // 3. Draw Melody Notes in Treble Staff
          if (this.showMelody) {
            const barMel = this.score.melodyNotes.filter(n => n.startBeat >= bStart && n.startBeat < bEnd);
            for (const n of barMel) {
              const nx = beatToX(n.startBeat);
              const isActive = this.playheadBeat >= n.startBeat && this.playheadBeat < n.startBeat + n.durBeats;
              const { step, sharp } = midiToDiatonic(n.midi);
              const ny = trebleBot - (step - TREBLE_BOTTOM) * this.halfGap;

              this.drawSingleNote(ctx, nx, ny, step, sharp, n.durBeats, trebleTop, trebleBot, TREBLE_BOTTOM, isActive ? P.active : P.melody, P);

              // Note label underneath Treble staff (도레미 or C5)
              if (this.labelMode !== 'none') {
                ctx.fillStyle = isActive ? P.active : P.label;
                ctx.font = isActive ? '800 11px Pretendard, sans-serif' : '700 10px Pretendard, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                const lbl = this.labelMode === 'ko' ? n.ko : n.name;
                ctx.fillText(lbl, nx, Math.max(trebleBot + 10, ny + 10));
              }
            }
          }
        }
      }

      ctx.restore();
    }

    drawBrace(ctx, x, yTop, yBot, color) {
      const mid = (yTop + yBot) * 0.5;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.bezierCurveTo(x - 10, yTop + 14, x - 2, mid - 12, x - 9, mid);
      ctx.bezierCurveTo(x - 2, mid + 12, x - 10, yBot - 14, x, yBot);
      ctx.stroke();
      ctx.restore();
    }

    drawLedgerLines(ctx, x, step, staffBottomStep, staffBotY, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      // Below bottom line (steps: bottom-2, bottom-4, ...)
      for (let s = staffBottomStep - 2; s >= step; s -= 2) {
        const ly = staffBotY - (s - staffBottomStep) * this.halfGap;
        ctx.beginPath(); ctx.moveTo(x - 10, ly); ctx.lineTo(x + 10, ly); ctx.stroke();
      }
      // Above top line (top = bottom + 8; steps: bottom+10, bottom+12, ...)
      for (let s = staffBottomStep + 10; s <= step; s += 2) {
        const ly = staffBotY - (s - staffBottomStep) * this.halfGap;
        ctx.beginPath(); ctx.moveTo(x - 10, ly); ctx.lineTo(x + 10, ly); ctx.stroke();
      }
    }

    drawSingleNote(ctx, x, y, step, sharp, durBeats, staffTop, staffBot, bottomStep, color, P) {
      this.drawLedgerLines(ctx, x, step, bottomStep, staffBot, P.staff);

      const isHollow = durBeats >= 2;
      const isWhole = durBeats >= 4;
      const isDotted = durBeats === 1.5 || durBeats === 3;
      const isEighth = durBeats <= 0.5;

      // Sharp accidental (#)
      if (sharp) {
        ctx.fillStyle = color;
        ctx.font = '700 14px serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('♯', x - 8, y + 1);
      }

      // Notehead (tilted ellipse)
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.2, 4.6, 0, 0, Math.PI * 2);
      if (isHollow) {
        ctx.fillStyle = P.bg;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.0;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.restore();

      // Augmentation dot
      if (isDotted) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + 10.5, y - 1, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stem & Flag (if not whole note)
      if (!isWhole) {
        const stemUp = step < bottomStep + 4; // below middle line -> stem up
        const stemX = stemUp ? x + 5.5 : x - 5.5;
        const stemEndY = stemUp ? y - 30 : y + 30;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(stemX, y);
        ctx.lineTo(stemX, stemEndY);
        ctx.stroke();

        // Eighth-note flag
        if (isEighth) {
          ctx.beginPath();
          ctx.moveTo(stemX, stemEndY);
          if (stemUp) {
            ctx.quadraticCurveTo(stemX + 10, stemEndY + 7, stemX + 7, stemEndY + 18);
          } else {
            ctx.quadraticCurveTo(stemX + 10, stemEndY - 7, stemX + 7, stemEndY - 18);
          }
          ctx.stroke();
        }
      }
    }

    drawChordStack(ctx, x, notesInfo, durBeats, staffTop, staffBot, color, P) {
      if (notesInfo.length === 0) return;
      notesInfo.sort((a, b) => a.step - b.step);

      const isHollow = durBeats >= 2;
      const isWhole = durBeats >= 4;
      const avgStep = notesInfo.reduce((s, n) => s + n.step, 0) / notesInfo.length;
      const stemUp = avgStep < BASS_BOTTOM + 4;

      for (let i = 0; i < notesInfo.length; i++) {
        const n = notesInfo[i];
        this.drawLedgerLines(ctx, x, n.step, BASS_BOTTOM, staffBot, P.staff);

        if (n.sharp) {
          ctx.fillStyle = color;
          ctx.font = '700 13px serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText('♯', x - 8 - (i % 2) * 7, n.y + 1);
        }

        ctx.save();
        ctx.translate(x, n.y);
        ctx.rotate(-0.32);
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.8, 4.3, 0, 0, Math.PI * 2);
        if (isHollow) {
          ctx.fillStyle = P.bg;
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          ctx.fill();
        }
        ctx.restore();
      }

      if (!isWhole) {
        const lowest = notesInfo[0];
        const highest = notesInfo[notesInfo.length - 1];
        const stemX = stemUp ? x + 5.2 : x - 5.2;
        const y0 = stemUp ? lowest.y : highest.y;
        const y1 = stemUp ? highest.y - 26 : lowest.y + 26;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(stemX, y0);
        ctx.lineTo(stemX, y1);
        ctx.stroke();
      }
    }

    exportPNGDataURL() {
      const off = document.createElement('canvas');
      this.render(off, true);
      return off.toDataURL('image/png');
    }
  }

  return SheetRenderer;
});
