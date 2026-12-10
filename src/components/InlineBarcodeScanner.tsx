import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Camera,
  Flashlight,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
  Plus,
  Search,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';

interface InlineBarcodeScannerProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  notFoundCode: string | null;
  onSearchNotFound: (code: string) => void;
  onDismissNotFound: () => void;
  lastAddedLabel?: string | null;
}

const DEDUP_MS = 1200;

export function InlineBarcodeScanner({
  isOpen,
  onClose,
  onScan,
  notFoundCode,
  onSearchNotFound,
  onDismissNotFound,
  lastAddedLabel,
}: InlineBarcodeScannerProps) {
  const { t } = useI18n();
  // useI18n() returns a new `t` every render; keep it in a ref so the camera
  // effect does not restart (and re-request the camera) on every re-render.
  const tRef = useRef(t);
  tRef.current = t;
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const activeRef = useRef(false);
  const lastScanRef = useRef<{ code: string; time: number } | null>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  const playFeedback = useCallback(() => {
    if (soundOnRef.current) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          // reuse one context: phones cap how many can exist at once
          const ctx = audioCtxRef.current ?? (audioCtxRef.current = new AudioCtx());
          if (ctx.state === 'suspended') void ctx.resume();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.12, ctx.currentTime);
          osc.start();
          osc.stop(ctx.currentTime + 0.1);
        }
      } catch {
        // AudioContext may be blocked before user gesture
      }
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(70);
      } catch {
        // Ignore unsupported vibration
      }
    }
  }, []);

  const acceptDetection = useCallback(
    (rawCode: string, bypassDedup = false) => {
      const code = rawCode.trim();
      if (!code) return;
      const now = Date.now();
      if (
        !bypassDedup &&
        lastScanRef.current &&
        lastScanRef.current.code === code &&
        now - lastScanRef.current.time < DEDUP_MS
      ) {
        return;
      }
      lastScanRef.current = { code, time: now };
      playFeedback();
      onScanRef.current(code);
    },
    [playFeedback]
  );

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop error
      }
      controlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch {
          // Ignore track stop error
        }
      });
      streamRef.current = null;
    }
  }, []);

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;
    try {
      const nextState = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: nextState } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(nextState);
    } catch {
      // Torch unsupported
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    // per-run flag: an old run must never keep a stream alive after a newer run started
    let cancelled = false;
    activeRef.current = true;
    setCameraError(null);
    setTorchOn(false);
    setHasTorch(false);
    let rafId = 0;
    let localStream: MediaStream | null = null;

    const fail = (err: unknown, fallbackKey: 'barcodeReaderError' | 'cameraPermissionDenied') => {
      if (cancelled) return;
      const name = (err as { name?: string } | null)?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') setCameraError(tRef.current('cameraPermissionDenied'));
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') setCameraError(tRef.current('cameraUnavailable'));
      else if (name === 'NotReadableError') setCameraError(tRef.current('cameraInUse'));
      else setCameraError(tRef.current(fallbackKey));
    };

    async function startCamera() {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraError(tRef.current('cameraUnavailable'));
          return;
        }
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          });
        } catch (err) {
          const n = (err as { name?: string } | null)?.name;
          if (n !== 'OverconstrainedError' && n !== 'NotFoundError') throw err;
          // some phones reject the facingMode hint: retry with any camera
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          stream.getTracks().forEach(tr => tr.stop());
          return;
        }
        localStream = stream;
        streamRef.current = stream;

        const track = stream.getVideoTracks()[0];
        if (track && 'getCapabilities' in track) {
          const caps =
            (track as unknown as { getCapabilities: () => { torch?: boolean } }).getCapabilities() || {};
          if (caps.torch) setHasTorch(true);
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        try {
          await video.play();
        } catch (err) {
          // play() is aborted when the element is replaced/unmounted: not a camera failure
          if ((err as { name?: string } | null)?.name === 'AbortError' || cancelled) return;
          throw err;
        }
        if (cancelled) return;

        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          try {
            const DetectorClass = (
              window as unknown as {
                BarcodeDetector: new (opts: { formats: string[] }) => {
                  detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
                };
              }
            ).BarcodeDetector;
            const detector = new DetectorClass({
              formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
            });

            let last = 0;
            let busy = false;
            const loop = (ts: number) => {
              if (cancelled) return;
              // ~8 detections/second is plenty and keeps phones cool and the UI smooth
              if (!busy && ts - last > 120 && video.readyState === video.HAVE_ENOUGH_DATA) {
                last = ts;
                busy = true;
                detector
                  .detect(video)
                  .then(found => {
                    if (!cancelled && found.length > 0 && found[0].rawValue) acceptDetection(found[0].rawValue);
                  })
                  .catch(() => {
                    // ignore frame error
                  })
                  .finally(() => {
                    busy = false;
                  });
              }
              rafId = requestAnimationFrame(loop);
            };
            rafId = requestAnimationFrame(loop);
            return;
          } catch {
            // fall through to @zxing/browser
          }
        }

        try {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          if (cancelled) return;
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoElement(video, result => {
            if (result && !cancelled) acceptDetection(result.getText());
          });
          if (cancelled) {
            try {
              controls.stop();
            } catch {
              // ignore
            }
            return;
          }
          controlsRef.current = controls;
        } catch (err) {
          fail(err, 'barcodeReaderError');
        }
      } catch (err) {
        fail(err, 'cameraPermissionDenied');
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      localStream?.getTracks().forEach(tr => {
        try {
          tr.stop();
        } catch {
          // ignore
        }
      });
      stopCamera();
    };
  }, [isOpen, acceptDetection, stopCamera]);

  // release the audio context when the scanner goes away
  useEffect(
    () => () => {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
    },
    []
  );

  if (!isOpen) return null;

  return (
    <section
      aria-label={t('scanMode')}
      className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-p-3 tw-mb-3 tw-shadow-sm"
    >
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2 tw-mb-2">
        <div className="tw-flex tw-items-center tw-gap-2 tw-min-w-0">
          <Badge variant="default" className="tw-shrink-0">
            <Camera size={14} aria-hidden="true" className="tw-me-1" />
            <span>{t('scanModeActive')}</span>
          </Badge>
          {lastAddedLabel && (
            <span className="tw-text-xs tw-font-medium tw-text-primary tw-truncate tw-flex tw-items-center tw-gap-1">
              <CheckCircle2 size={13} aria-hidden="true" />
              {t('lastScanned')}: {lastAddedLabel}
            </span>
          )}
        </div>
        <div className="tw-flex tw-items-center tw-gap-1.5 tw-shrink-0">
          {hasTorch && (
            <Button
              type="button"
              variant={torchOn ? 'default' : 'outline'}
              size="sm"
              onClick={() => void toggleTorch()}
              aria-label="Flashlight"
            >
              <Flashlight size={16} aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSoundOn(s => !s)}
            aria-label={soundOn ? t('soundOn') : t('soundOff')}
            title={soundOn ? t('soundOn') : t('soundOff')}
          >
            {soundOn ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={t('close')}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Live viewfinder strip */}
      {!cameraError ? (
        <div className="tw-relative tw-h-28 tw-w-full tw-overflow-hidden tw-rounded-lg tw-bg-black tw-mb-2">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="tw-h-full tw-w-full tw-object-cover"
          />
          <div
            aria-hidden="true"
            className="tw-pointer-events-none tw-absolute tw-inset-x-6 tw-top-1/2 tw-h-0.5 tw--translate-y-1/2 tw-bg-emerald-400/80"
          />
        </div>
      ) : (
        <div className="tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-bg-muted/40 tw-px-3 tw-py-2 tw-text-xs tw-text-muted-foreground tw-mb-2">
          <AlertCircle size={15} aria-hidden="true" className="tw-shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Manual / fallback barcode input */}
      <form
        className="tw-flex tw-items-center tw-gap-2"
        onSubmit={e => {
          e.preventDefault();
          if (manualCode.trim()) {
            acceptDetection(manualCode, true);
            setManualCode('');
          }
        }}
      >
        <Input
          value={manualCode}
          onChange={e => setManualCode(e.target.value)}
          placeholder={t('typeBarcodeHint')}
          aria-label={t('typeBarcodeHint')}
          dir="ltr"
          className="tw-flex-1"
        />
        <Button type="submit" size="sm" aria-label={t('scanBarcode')}>
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </form>

      {/* Inline Not Found Banner */}
      {notFoundCode && (
        <div
          role="status"
          className="tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-border tw-border-amber-300 tw-bg-amber-50 dark:tw-bg-amber-950/30 tw-px-3 tw-py-2 tw-text-xs"
        >
          <span className="tw-font-medium">
            {t('notFoundAddOrSearch')}: <code dir="ltr">{notFoundCode}</code>
          </span>
          <div className="tw-flex tw-items-center tw-gap-1.5">
            <Link
              to={`/items/new?barcode=${encodeURIComponent(notFoundCode)}`}
              className="tw-inline-flex tw-items-center tw-gap-1 tw-rounded-md tw-bg-primary tw-px-2.5 tw-py-1.5 tw-text-xs tw-font-medium tw-text-primary-foreground"
            >
              <Plus size={14} aria-hidden="true" />
              <span>{t('addProduct')}</span>
            </Link>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onSearchNotFound(notFoundCode);
                onDismissNotFound();
              }}
            >
              <Search size={14} aria-hidden="true" />
              <span>{t('search')}</span>
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onDismissNotFound} aria-label={t('close')}>
              <X size={14} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
