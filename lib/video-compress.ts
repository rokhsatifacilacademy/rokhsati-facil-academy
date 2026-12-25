/**
 * Client-side video compression using HTMLVideoElement + Canvas + MediaRecorder
 * to target a maximum file size (default 48 MB so it safely fits under 50 MB).
 */

const DEFAULT_TARGET_MAX_BYTES = 48 * 1024 * 1024;
const AUDIO_BITRATE_BPS = 96_000;
const MIN_VIDEO_BITRATE_BPS = 250_000;

export async function compressVideoToMaxSize(
  file: File,
  maxBytes = DEFAULT_TARGET_MAX_BYTES,
  onProgress?: (percent: number) => void,
): Promise<File> {
  if (file.size <= maxBytes) {
    return file;
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Failed to load video metadata for compression."));
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 60;
    const targetTotalBps = Math.floor((maxBytes * 8) / duration);
    const videoBitsPerSecond = Math.max(MIN_VIDEO_BITRATE_BPS, targetTotalBps - AUDIO_BITRATE_BPS);

    // Scale down resolution if needed for very high-res videos
    const maxWidth = 1280;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const width = Math.max(2, Math.floor((video.videoWidth * scale) / 2) * 2);
    const height = Math.max(2, Math.floor((video.videoHeight * scale) / 2) * 2);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable.");
    }

    const canvasStream = canvas.captureStream(30);

    // Capture audio track if available
    const videoWithCapture = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const sourceStream = videoWithCapture.captureStream?.() ?? videoWithCapture.mozCaptureStream?.();
    if (sourceStream) {
      for (const audioTrack of sourceStream.getAudioTracks()) {
        canvasStream.addTrack(audioTrack);
      }
    }

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";

    const recorder = new MediaRecorder(canvasStream, {
      mimeType,
      videoBitsPerSecond,
      audioBitsPerSecond: AUDIO_BITRATE_BPS,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    const recordingDone = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
      recorder.onerror = () => reject(new Error("Video compression failed."));
    });

    recorder.start(1000);
    video.currentTime = 0;
    await video.play();

    let rafId = 0;
    const drawFrame = () => {
      if (video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, width, height);
      if (onProgress && duration > 0) {
        onProgress(Math.min(99, Math.round((video.currentTime / duration) * 100)));
      }
      rafId = requestAnimationFrame(drawFrame);
    };
    rafId = requestAnimationFrame(drawFrame);

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
    });

    cancelAnimationFrame(rafId);
    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    const compressedBlob = await recordingDone;
    onProgress?.(100);

    const baseName = file.name.replace(/\.[^/.]+$/, "");
    return new File([compressedBlob], `${baseName}.webm`, { type: "video/webm" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
