import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '../i18n';

interface Props {
  children: ReactNode;
  resetKey?: string;
}

interface State {
  hasError: boolean;
}

function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const { language } = useI18n();
  const isUr = language === 'ur';
  return (
    <div className="page-content v3-page-content" role="alert">
      <Card className="tw-p-6 tw-text-center">
        <h1 style={{ fontSize: '18px', marginBottom: '8px' }}>
          {isUr ? 'صفحہ لوڈ نہیں ہو سکا' : 'Could not load this screen'}
        </h1>
        <p className="muted-copy" style={{ marginBottom: '16px' }}>
          {isUr
            ? 'انٹرنیٹ چیک کریں یا دوبارہ کوشش کریں۔ آپ کا مقامی ڈیٹا محفوظ ہے۔'
            : 'Check your connection or try again. Your local data is safe.'}
        </p>
        <div className="flex justify-center gap-2">
          <Button onClick={onRetry}>{isUr ? 'دوبارہ کوشش کریں' : 'Retry'}</Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {isUr ? 'ریفریش کریں' : 'Reload'}
          </Button>
        </div>
      </Card>
    </div>
  );
}

export class LazyErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled via UI fallback
  }

  render() {
    if (this.state.hasError) {
      return <ErrorFallback onRetry={() => this.setState({ hasError: false })} />;
    }
    return this.props.children;
  }
}
