export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoxDetection {
  box: BoundingBox;
  confidence: number;
}

export interface Track extends BoxDetection {
  id: number;
  missedFrames: number;
  observed: boolean;
}

export interface TrackingOptions {
  highConfidence?: number;
  lowConfidence?: number;
  minIoU?: number;
  maxMissedFrames?: number;
  maxTracks?: number;
}

export function intersectionOverUnion(a: BoundingBox, b: BoundingBox): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const intersection = width * height;
  const union = a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}

function validBox(box: BoundingBox): boolean {
  return [box.x, box.y, box.width, box.height].every(Number.isFinite) && box.width > 0 && box.height > 0 &&
    Number.isFinite(box.x + box.width) && Number.isFinite(box.y + box.height) && Number.isFinite(box.width * box.height);
}

/** Greedy IoU matching: high-confidence detections first, then low-confidence recovery. */
export class ByteTrackLite {
  private listId: string | undefined;
  private tracks: Track[] = [];
  private nextId = 1;
  private readonly high: number;
  private readonly low: number;
  private readonly minIoU: number;
  private readonly maxMissed: number;
  private readonly maxTracks: number;

  constructor(options: TrackingOptions = {}) {
    this.high = options.highConfidence ?? 0.6;
    this.low = options.lowConfidence ?? 0.1;
    this.minIoU = options.minIoU ?? 0.3;
    this.maxMissed = options.maxMissedFrames ?? 6;
    this.maxTracks = options.maxTracks ?? 128;
    if (![this.high, this.low, this.minIoU].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
        this.low > this.high || !Number.isInteger(this.maxMissed) || this.maxMissed < 0 ||
        !Number.isInteger(this.maxTracks) || this.maxTracks < 1) throw new Error('Invalid tracking options');
  }

  reset(): void {
    this.tracks = [];
    this.listId = undefined;
  }

  processFrame(listId: string, detections: readonly BoxDetection[]): Track[] {
    if (!listId.trim()) throw new Error('List ID is required');
    for (const detection of detections) {
      if (!validBox(detection.box) || !Number.isFinite(detection.confidence) ||
          detection.confidence < 0 || detection.confidence > 1) throw new Error('Invalid detection');
    }
    if (this.listId !== listId) {
      this.reset();
      this.listId = listId;
    }
    for (const track of this.tracks) track.observed = false;
    const unmatchedTracks = new Set(this.tracks.map((_, index) => index));
    const high = detections.map((detection, index) => ({ detection, index })).filter(({ detection }) => detection.confidence >= this.high);
    const low = detections.map((detection, index) => ({ detection, index })).filter(({ detection }) =>
      detection.confidence >= this.low && detection.confidence < this.high);
    const used = new Set<number>();
    const associate = (candidates: typeof high) => {
      const pairs: { track: number; detection: number; iou: number }[] = [];
      for (const track of unmatchedTracks) {
        for (const { detection, index } of candidates) {
          const iou = intersectionOverUnion(this.tracks[track].box, detection.box);
          if (iou > 0 && iou >= this.minIoU) pairs.push({ track, detection: index, iou });
        }
      }
      pairs.sort((a, b) => b.iou - a.iou || a.track - b.track || a.detection - b.detection);
      for (const pair of pairs) {
        if (!unmatchedTracks.has(pair.track) || used.has(pair.detection)) continue;
        const track = this.tracks[pair.track];
        const detection = detections[pair.detection];
        track.box = { ...detection.box };
        track.confidence = detection.confidence;
        track.missedFrames = 0;
        track.observed = true;
        unmatchedTracks.delete(pair.track);
        used.add(pair.detection);
      }
    };
    associate(high);
    associate(low);
    for (const index of unmatchedTracks) this.tracks[index].missedFrames++;
    this.tracks = this.tracks.filter((track) => track.missedFrames <= this.maxMissed);
    for (const { detection, index } of high) {
      if (!used.has(index) && this.tracks.length < this.maxTracks) {
        this.tracks.push({ id: this.nextId++, box: { ...detection.box }, confidence: detection.confidence, missedFrames: 0, observed: true });
      }
    }
    return this.snapshot();
  }

  snapshot(): Track[] {
    return this.tracks.map((track) => ({ ...track, box: { ...track.box } }));
  }
}
