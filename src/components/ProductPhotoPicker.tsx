import React, { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Trash2, RefreshCw } from 'lucide-react';
import { resizeImageToMax480 } from '../utils/imageResize';
import { useLedger } from '../state/LedgerContext';
import { useI18n } from '../i18n';
import { BottomSheet } from './BottomSheet';

interface ProductPhotoPickerProps {
  photoId?: string;
  category?: string;
  onChange: (blob: Blob | null, previewUrl?: string) => void;
}

export function ProductPhotoPicker({ photoId, onChange }: ProductPhotoPickerProps) {
  const { t } = useI18n();
  const { getProductPhoto } = useLedger();

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Load existing photo from IndexedDB if photoId is provided
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadExistingPhoto() {
      if (!photoId) {
        setPreviewUrl(null);
        return;
      }

      try {
        const blob = await getProductPhoto(photoId);
        if (blob && active) {
          objectUrl = URL.createObjectURL(blob);
          setPreviewUrl(objectUrl);
        }
      } catch {
        // Fallback placeholder
      }
    }

    loadExistingPhoto();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId, getProductPhoto]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsProcessing(true);
      const resized = await resizeImageToMax480(file);
      const newUrl = URL.createObjectURL(resized);
      setPreviewUrl(newUrl);
      setShowOptions(false);
      onChange(resized, newUrl);
    } catch {
      // Error resizing
    } finally {
      setIsProcessing(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPreviewUrl(null);
    onChange(null);
  };

  return (
    <div className="form-field">
      <span style={{ fontWeight: 'var(--type-weight-medium)', fontSize: 'var(--type-size-label)' }}>
        {t('productPhoto') || 'Product Photo'}
      </span>

      {/* Hidden file inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label={t('takePhoto') || 'Take photo'}
        onChange={handleFileSelected}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label={t('chooseFromGallery') || 'Choose from gallery'}
        onChange={handleFileSelected}
      />

      {previewUrl ? (
        <div
          style={{
            width: '100%',
            height: '150px',
            borderRadius: '16px',
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-surface)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <img
            src={previewUrl}
            alt={t('productPhoto') || 'Product preview'}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: '8px',
              insetInlineEnd: '8px',
              display: 'flex',
              gap: '8px',
            }}
          >
            <button
              type="button"
              onClick={() => setShowOptions(true)}
              style={{
                minHeight: '44px',
                padding: '0 14px',
                backgroundColor: 'rgba(15, 23, 42, 0.85)',
                color: '#ffffff',
                borderRadius: '22px',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '13px',
                fontWeight: 600,
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{t('change') || 'Change'}</span>
            </button>
            <button
              type="button"
              onClick={handleRemove}
              style={{
                minHeight: '44px',
                minWidth: '44px',
                padding: 0,
                backgroundColor: 'rgba(185, 28, 28, 0.92)',
                color: '#ffffff',
                borderRadius: '50%',
                border: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              aria-label={t('delete') || 'Remove photo'}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowOptions(true)}
          style={{
            width: '100%',
            minHeight: '132px',
            padding: '16px',
            borderRadius: '16px',
            border: '2px dashed var(--color-border)',
            backgroundColor: 'var(--color-surface)',
            color: 'var(--color-text)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            cursor: 'pointer',
          }}
        >
          <span className="v3-cat-circle-40 v3-tint-blue" aria-hidden="true">
            <Camera size={20} />
          </span>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text)' }}>
            {isProcessing ? t('processing') || 'Processing...' : t('addPhoto') || 'Add Photo'}
          </span>
          <span style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
            {t('tapToTakeOrChoose') || 'Tap to take photo or choose from gallery'}
          </span>
        </button>
      )}

      {/* Action sheet for camera vs gallery */}
      {showOptions && (
        <BottomSheet
          title={t('selectPhotoSource') || 'Select Photo Source'}
          onDismiss={() => setShowOptions(false)}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <button
              type="button"
              onClick={() => {
                setShowOptions(false);
                cameraInputRef.current?.click();
              }}
              className="button button-secondary"
              style={{
                minHeight: '84px',
                flexDirection: 'column',
                gap: '8px',
                borderRadius: '16px',
              }}
            >
              <Camera size={24} color="var(--color-primary)" aria-hidden="true" />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{t('takePhoto') || 'Take photo'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowOptions(false);
                galleryInputRef.current?.click();
              }}
              className="button button-secondary"
              style={{
                minHeight: '84px',
                flexDirection: 'column',
                gap: '8px',
                borderRadius: '16px',
              }}
            >
              <ImageIcon size={24} color="var(--color-primary)" aria-hidden="true" />
              <span style={{ fontSize: '13px', fontWeight: 600 }}>{t('chooseFromGallery') || 'Gallery'}</span>
            </button>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
