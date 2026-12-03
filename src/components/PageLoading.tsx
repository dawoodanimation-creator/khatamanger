import { Header } from './Header';
import { Card, CardContent, Skeleton } from '@/components/ui';

export function PageLoading({ backTo = '/' }: { backTo?: string }) {
  return (
    <>
      <Header title="" backTo={backTo} />
      <div className="page-content v3-page-content" role="status" aria-busy="true" aria-label="Loading">
        <Card className="tw-p-6">
          <CardContent className="tw-grid tw-gap-3.5 tw-p-0">
            <Skeleton className="tw-h-5 tw-w-1/2" />
            <Skeleton className="tw-h-11 tw-w-full" />
            <Skeleton className="tw-h-11 tw-w-full" />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
