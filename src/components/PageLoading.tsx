import { Header } from './Header';

export function PageLoading({ backTo = '/' }: { backTo?: string }) {
  return (
    <>
      <Header title="" backTo={backTo} />
      <div className="page-content v3-page-content" role="status" aria-busy="true" aria-label="Loading">
        <div className="v3-form-card" style={{ padding: '24px', display: 'grid', gap: '14px' }}>
          <div style={{ height: '20px', width: '48%', borderRadius: '8px', background: 'var(--color-surface-muted)' }} />
          <div style={{ height: '44px', width: '100%', borderRadius: '10px', background: 'var(--color-surface-muted)' }} />
          <div style={{ height: '44px', width: '100%', borderRadius: '10px', background: 'var(--color-surface-muted)' }} />
        </div>
      </div>
    </>
  );
}
