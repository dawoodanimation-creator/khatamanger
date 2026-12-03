import { Link } from 'react-router';
import { Header } from './Header';
import { buttonVariants } from './ui/button';
import { useI18n } from '../i18n';
export function MissingCustomer() {
  const { t } = useI18n();
  return <><Header title={t('customers')} backTo="/"/><div className="empty-state text-center"><p>{t('customerMissing')}</p><Link className={buttonVariants({ variant: 'outline' })} to="/">{t('home')}</Link></div></>;
}
