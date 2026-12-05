import { useParams, useSearchParams } from 'react-router';
import { BookOpen, Package } from 'lucide-react';
import { useI18n } from '../i18n';
import { useMediaQuery } from '../utils/useMediaQuery';
import { CustomersDesktopTable } from '../components/CustomersDesktopTable';
import { ItemsDesktopTable } from '../components/ItemsDesktopTable';
import { CustomerDetail } from './CustomerDetail';
import { ProductDetail } from './ProductDetail';
import { Items } from './Items';

export function CustomersWorkspace() {
  const { customerId } = useParams();
  const { t } = useI18n();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  if (!isDesktop) {
    return <CustomerDetail />;
  }

  return (
    <div className="desktop-split-workspace">
      <div className="desktop-split-master">
        <CustomersDesktopTable selectedCustomerId={customerId} />
      </div>
      <div className="desktop-split-detail">
        {customerId ? (
          <CustomerDetail />
        ) : (
          <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-empty-detail">
            <span className="desktop-empty-icon" aria-hidden="true">
              <BookOpen size={36} />
            </span>
            <h2>{t('selectCustomerPrompt')}</h2>
            <p className="text-muted text-sm">{t('keyboardNavHint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export function ItemsWorkspace({ detailMode = false }: { detailMode?: boolean }) {
  const { productId } = useParams();
  const [searchParams] = useSearchParams();
  const { t } = useI18n();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  if (!isDesktop) {
    return detailMode ? <ProductDetail /> : <Items />;
  }

  return (
    <div className="desktop-split-workspace">
      <div className="desktop-split-master">
        <ItemsDesktopTable
          selectedProductId={productId}
          initialLowStockOnly={searchParams.get('filter') === 'low_stock'}
        />
      </div>
      <div className="desktop-split-detail">
        {productId ? (
          <ProductDetail />
        ) : (
          <div className="tw-rounded-xl tw-border tw-border-border tw-bg-card tw-text-card-foreground tw-shadow-sm desktop-empty-detail">
            <span className="desktop-empty-icon" aria-hidden="true">
              <Package size={36} />
            </span>
            <h2>{t('selectProductPrompt')}</h2>
            <p className="text-muted text-sm">{t('keyboardNavHint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
