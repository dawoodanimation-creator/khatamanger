import { useEffect, useRef, useState } from 'react';
import { X, Flashlight, Camera, AlertCircle, ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  title?: string;
}

export function BarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
  title,
}: BarcodeScannerModalProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const isScanningRef = useRef(false);

  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  // Audio & haptic feedback on successful detection
  const triggerSuccessFeedback = () => {
    try {
      if (typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.12, ctx.currentTime);
          osc.start();
          osc.stop(ctx.currentTime + 0.12);
        }
      }
    } catch {
      // Audio autoplay might be blocked
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(100);
      } catch {}
    }
  };

  const handleDetected = (barcode: string) => {
    if (!isScanningRef.current) return;
    isScanningRef.current = false;
    triggerSuccessFeedback();
    stopCamera();
    onScan(barcode.trim());
    onClose();
  };

  const stopCamera = () => {
    isScanningRef.current = false;
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {}
      controlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  };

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
      // Torch failed
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    isScanningRef.current = true;
    setCameraError(null);
    setTorchOn(false);

    let animationFrameId: number;

    async function startScanner() {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setCameraError(t('cameraUnavailable'));
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        streamRef.current = stream;

        // Check torch support
        const track = stream.getVideoTracks()[0];
        if (track && 'getCapabilities' in track) {
          const caps = (track as unknown as { getCapabilities: () => { torch?: boolean } }).getCapabilities() || {};
          if (caps.torch) {
            setHasTorch(true);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();

          // Native BarcodeDetector check
          if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
            try {
              const DetectorClass = (window as unknown as { BarcodeDetector: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
              const detector = new DetectorClass({
                formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
              });

              const scanFrame = async () => {
                if (!isScanningRef.current || !videoRef.current) return;
                try {
                  if (videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
                    const barcodes = await detector.detect(videoRef.current);
                    if (barcodes.length > 0 && barcodes[0].rawValue) {
                      handleDetected(barcodes[0].rawValue);
                      return;
                    }
                  }
                } catch {}
                if (isScanningRef.current) {
                  animationFrameId = requestAnimationFrame(scanFrame);
                }
              };
              scanFrame();
              return;
            } catch {
              // Fallback to zxing below
            }
          }

          // Fallback to @zxing/browser via dynamic import
          try {
            const { BrowserMultiFormatReader } = await import('@zxing/browser');
            const codeReader = new BrowserMultiFormatReader();

            const controls = await codeReader.decodeFromVideoElement(videoRef.current, (result) => {
              if (result && isScanningRef.current) {
                handleDetected(result.getText());
              }
            });
            controlsRef.current = controls;
          } catch {
            setCameraError(t('barcodeReaderError'));
          }
        }
      } catch {
        setCameraError(t('cameraPermissionDenied'));
      }
    }

    startScanner();

    return () => {
      cancelAnimationFrame(animationFrameId);
      stopCamera();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || t('scanBarcode') || 'Scan Barcode'}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.72)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        zIndex: 9999,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          height: '92vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          borderRadius: '24px 24px 0 0',
          overflow: 'hidden',
          padding: 0,
        }}
      >
        {/* Top Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            zIndex: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Camera size={20} className="text-white" />
            <h2 style={{ fontSize: '18px', fontWeight: 600, margin: 0, color: '#ffffff' }}>
              {title || t('scanBarcode')}
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {hasTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                style={{
                  background: torchOn ? '#f59e0b' : 'rgba(255,255,255,0.15)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '38px',
                  height: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
                aria-label="Toggle flashlight"
              >
                <Flashlight size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              style={{
                background: 'rgba(255,255,255,0.15)',
                border: 'none',
                borderRadius: '50%',
                width: '38px',
                height: '38px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                cursor: 'pointer',
              }}
              aria-label={t('close') || 'Close'}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Viewfinder Area */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#000000',
            overflow: 'hidden',
          }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />

          {/* Targeting reticle square */}
          {!cameraError && (
            <div
              style={{
                position: 'relative',
                width: '240px',
                height: '240px',
                border: '2px solid rgba(255,255,255,0.7)',
                borderRadius: '16px',
                boxShadow: '0 0 0 4000px rgba(0, 0, 0, 0.55)',
                pointerEvents: 'none',
              }}
            >
              {/* Corner accents */}
              <div
                style={{
                  position: 'absolute',
                  top: '-2px',
                  left: '-2px',
                  width: '24px',
                  height: '24px',
                  borderTop: '4px solid #3b82f6',
                  borderLeft: '4px solid #3b82f6',
                  borderTopLeftRadius: '16px',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: '-2px',
                  right: '-2px',
                  width: '24px',
                  height: '24px',
                  borderTop: '4px solid #3b82f6',
                  borderRight: '4px solid #3b82f6',
                  borderTopRightRadius: '16px',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  bottom: '-2px',
                  left: '-2px',
                  width: '24px',
                  height: '24px',
                  borderBottom: '4px solid #3b82f6',
                  borderLeft: '4px solid #3b82f6',
                  borderBottomLeftRadius: '16px',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  bottom: '-2px',
                  right: '-2px',
                  width: '24px',
                  height: '24px',
                  borderBottom: '4px solid #3b82f6',
                  borderRight: '4px solid #3b82f6',
                  borderBottomRightRadius: '16px',
                }}
              />
            </div>
          )}

          {cameraError && (
            <div
              style={{
                zIndex: 2,
                padding: '24px',
                textAlign: 'center',
                maxWidth: '320px',
                backgroundColor: 'rgba(15, 23, 42, 0.9)',
                borderRadius: '16px',
              }}
            >
              <AlertCircle size={40} className="text-amber-400" style={{ margin: '0 auto 12px' }} />
              <p style={{ margin: 0, fontSize: '14px', color: '#e2e8f0' }}>{cameraError}</p>
            </div>
          )}
        </div>

        {/* Manual Input Fallback */}
        <div
          style={{
            padding: '16px 20px 24px',
            backgroundColor: '#0f172a',
            borderTop: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <label
            htmlFor="manual-barcode-input"
            style={{
              display: 'block',
              fontSize: '12px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: '#94a3b8',
              marginBottom: '8px',
            }}
          >
            {t('manualBarcodeInput') || 'Enter barcode manually'}
          </label>
          <form
            onSubmit={e => {
              e.preventDefault();
              if (manualCode.trim()) {
                handleDetected(manualCode.trim());
              }
            }}
            style={{ display: 'flex', gap: '8px' }}
          >
            <input
              id="manual-barcode-input"
              type="text"
              className="form-control-input"
              value={manualCode}
              onChange={e => setManualCode(e.target.value)}
              placeholder="e.g. 896400012345"
              dir="ltr"
              style={{
                flex: 1,
                minHeight: '44px',
                backgroundColor: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
              }}
            />
            <button
              type="submit"
              className="button button-primary"
              disabled={!manualCode.trim()}
              aria-label={t('confirm') || 'Confirm'}
              style={{ width: 'auto', minWidth: '48px', padding: '0 16px', minHeight: '44px' }}
            >
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
