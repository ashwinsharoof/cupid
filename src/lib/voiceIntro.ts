let currentAudio: HTMLAudioElement | null = null;

export function stopActiveVoiceIntro() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function playVoiceIntro(
  options: {
    audioData?: string;
    script?: string;
    displayName: string;
    city: string;
    onEnd: () => void;
    onError?: (message: string) => void;
  },
): () => void {
  stopActiveVoiceIntro();

  if (options.audioData && options.audioData.trim()) {
    const audio = new Audio(options.audioData);
    currentAudio = audio;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      options.onEnd();
    };
    audio.onerror = () => {
      if (currentAudio === audio) currentAudio = null;
      options.onError?.('Could not play voice intro.');
      options.onEnd();
    };
    audio.play().catch(() => {
      if (currentAudio === audio) currentAudio = null;
      options.onEnd();
    });
    return stopActiveVoiceIntro;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const text =
      options.script?.trim() ||
      `Hi, I am ${options.displayName} from ${options.city}. Lovely to meet you on Cupid!`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    utter.pitch = 1.02;
    utter.onend = options.onEnd;
    utter.onerror = options.onEnd;
    window.speechSynthesis.speak(utter);
    return stopActiveVoiceIntro;
  }

  options.onEnd();
  return () => {};
}

export async function recordVoiceClip(
  maxSeconds = 12,
): Promise<{ stop: () => void; promise: Promise<{ dataUrl: string; durationSec: number }> }> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : '';

  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    audioBitsPerSecond: 16000,
  });
  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let stopped = false;

  const promise = new Promise<{ dataUrl: string; durationSec: number }>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error('Recording failed.'));
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const durationSec = Math.max(1, Math.min(maxSeconds, Math.round((Date.now() - startedAt) / 1000)));
      const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not process audio clip.'));
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (dataUrl.length > 155000) {
          reject(new Error('Clip is slightly too long — try keeping it under 12 seconds.'));
          return;
        }
        resolve({ dataUrl, durationSec });
      };
      reader.readAsDataURL(blob);
    };
  });

  recorder.start();
  const autoStopTimer = window.setTimeout(() => {
    if (!stopped && recorder.state !== 'inactive') {
      stopped = true;
      recorder.stop();
    }
  }, maxSeconds * 1000);

  return {
    stop: () => {
      window.clearTimeout(autoStopTimer);
      if (!stopped && recorder.state !== 'inactive') {
        stopped = true;
        recorder.stop();
      }
    },
    promise,
  };
}
