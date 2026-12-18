// طبقة تتبع اليد — محلية بالكامل (MediaPipe Tasks Vision مرفق مع الأداة، بدون إنترنت)
import { FilesetResolver, HandLandmarker } from './vision_bundle.mjs';

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class HandTracker {
  constructor({ numHands = 2, mirror = true } = {}) {
    this.numHands = numHands;
    this.mirror = mirror;
    this.landmarker = null;
    this.delegate = null;
    this.lastVideoTime = -1;
    this.lastResult = null;
    this.smooth = new Map(); // slot -> {x,y}
    this.scratch = document.createElement('canvas');
    this.sctx = this.scratch.getContext('2d', { willReadFrequently: false });
  }

  async init({ wasmDir, modelPath, onStatus = () => {} }) {
    onStatus('جاري تحميل محرك تتبع اليد…');
    const fileset = await FilesetResolver.forVisionTasks(wasmDir);
    let lm = null;
    for (const delegate of ['GPU', 'CPU']) {
      try {
        lm = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: modelPath, delegate },
          runningMode: 'VIDEO',
          numHands: this.numHands,
          minHandDetectionConfidence: 0.4,
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4
        });
        this.delegate = delegate;
        break;
      } catch (err) {
        console.warn('تعذر تشغيل المحرك على', delegate, err);
      }
    }
    if (!lm) throw new Error('تعذر تشغيل محرك تتبع اليد على هذا المتصفح');
    this.landmarker = lm;
    onStatus('المحرك جاهز (' + this.delegate + ')');
  }

  // يستقبل عنصر فيديو ويرجع نتيجة MediaPipe الخام (أو آخر نتيجة لو نفس الإطار)
  // maxW: أقصى عرض لمعالجة التتبع (الموبايل) — الرسم بيفضل بالدقة الكاملة
  detect(video, tsMs, maxW = 0) {
    if (!this.landmarker || !video || video.readyState < 2) return null;
    if (video.currentTime === this.lastVideoTime) return this.lastResult;
    this.lastVideoTime = video.currentTime;
    let src = video;
    if (maxW && video.videoWidth > maxW) {
      const k = maxW / video.videoWidth;
      const w = Math.max(2, Math.round(video.videoWidth * k));
      const h = Math.max(2, Math.round(video.videoHeight * k));
      if (this.scratch.width !== w || this.scratch.height !== h) { this.scratch.width = w; this.scratch.height = h; }
      this.sctx.drawImage(video, 0, 0, w, h);
      src = this.scratch;
    }
    try {
      this.lastResult = this.landmarker.detectForVideo(src, tsMs);
    } catch (err) {
      return this.lastResult;
    }
    return this.lastResult;
  }

  // يحوّل النتيجة الخام إلى أيدي مبسّطة مع حساب القرصة
  read(result) {
    if (!result || !result.landmarks) return [];
    const hands = [];
    for (let i = 0; i < result.landmarks.length; i++) {
      const pts = result.landmarks[i].map(p => ({
        x: this.mirror ? 1 - p.x : p.x,
        y: p.y,
        z: p.z || 0
      }));
      const wrist = pts[0], middleMcp = pts[9], thumb = pts[4], index = pts[8];
      const span = Math.max(1e-4, dist(wrist, middleMcp));
      const pinchRatio = dist(thumb, index) / span;
      const palm = { x: (wrist.x + middleMcp.x) / 2, y: (wrist.y + middleMcp.y) / 2 };
      const label = result.handedness?.[i]?.[0]?.categoryName || ('hand' + i);
      hands.push({
        slot: label,
        pts, palm, thumb, index, span, pinchRatio,
        cursor: { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 }
      });
    }
    hands.sort((a, b) => a.cursor.x - b.cursor.x);
    return hands;
  }
}

// يرسم الهيكل العظمي على كانفس بنفس مقاس الفيديو المعروض
export function drawHands(ctx, hands, { w, h, color = '#5ee7ff', grabbed = false } = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const hand of hands) {
    const px = p => ({ x: p.x * w, y: p.y * h });
    const c = grabbed ? '#ffd166' : color;
    ctx.strokeStyle = c;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(2, w * 0.004);
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      const p1 = px(hand.pts[a]), p2 = px(hand.pts[b]);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const p of hand.pts) {
      const q = px(p);
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(1.6, w * 0.0028), 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    }
    // دائرة القرصة بين الإبهام والسبابة
    const t = px(hand.thumb), ix = px(hand.index);
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(ix.x, ix.y);
    ctx.strokeStyle = hand.pinching ? '#7CFFB2' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1.5, w * 0.0022);
    ctx.stroke();
    const c0 = px(hand.cursor);
    ctx.beginPath();
    ctx.arc(c0.x, c0.y, Math.max(8, w * 0.016), 0, Math.PI * 2);
    ctx.strokeStyle = hand.pinching ? '#7CFFB2' : 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(2, w * 0.005);
    ctx.stroke();
    if (hand.pinching) {
      ctx.beginPath();
      ctx.arc(c0.x, c0.y, Math.max(3, w * 0.005), 0, Math.PI * 2);
      ctx.fillStyle = '#7CFFB2';
      ctx.fill();
    }
  }
  ctx.restore();
}
