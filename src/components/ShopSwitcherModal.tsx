import { useState } from 'react';
import { Check, Plus, Store, Trash2, Edit2, X, AlertTriangle } from 'lucide-react';
import { useLedger } from '../state/LedgerContext';
import { useI18n } from '../i18n';
import { getActiveShop } from '../utils/shops';
import type { Shop } from '../models/ledger';

interface ShopSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShopSwitcherModal({ isOpen, onClose }: ShopSwitcherModalProps) {
  const { ledger, switchActiveShop, saveShop, deleteShop } = useLedger();
  const { t } = useI18n();

  const [isAdding, setIsAdding] = useState(false);
  const [newShopName, setNewShopName] = useState('');
  const [editingShopId, setEditingShopId] = useState<string | null>(null);
  const [editingShopName, setEditingShopName] = useState('');
  const [deletingShop, setDeletingShop] = useState<Shop | null>(null);
  const [typedConfirmation, setTypedConfirmation] = useState('');

  if (!isOpen) return null;

  const shops = ledger.shops && ledger.shops.length > 0 ? ledger.shops : [getActiveShop(ledger)];
  const activeShop = getActiveShop(ledger);

  async function handleAddShop(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newShopName.trim();
    if (!trimmed) return;
    const newId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `shop_${Date.now()}`;
    const newShop: Shop = {
      id: newId,
      name: trimmed,
      createdAt: new Date().toISOString(),
    };
    await saveShop(newShop);
    await switchActiveShop(newId);
    setNewShopName('');
    setIsAdding(false);
    onClose();
  }

  async function handleRenameShop(e: React.FormEvent, shop: Shop) {
    e.preventDefault();
    const trimmed = editingShopName.trim();
    if (!trimmed) return;
    const updated: Shop = {
      ...shop,
      name: trimmed,
      profile: shop.profile ? { ...shop.profile, shopName: trimmed } : undefined,
    };
    await saveShop(updated);
    setEditingShopId(null);
    setEditingShopName('');
  }

  async function handleDeleteConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!deletingShop) return;
    if (typedConfirmation.trim().toLowerCase() !== deletingShop.name.trim().toLowerCase()) return;
    await deleteShop(deletingShop.id);
    setDeletingShop(null);
    setTypedConfirmation('');
    if (shops.length <= 2) {
      onClose();
    }
  }

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="bottom-sheet v3-sheet-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-switcher-title"
        onClick={e => e.stopPropagation()}
        style={{ maxHeight: '85vh', overflowY: 'auto' }}
      >
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Store size={20} className="text-primary" aria-hidden="true" />
            <h2 id="shop-switcher-title" className="text-lg font-semibold text-text">
              {t('shops')}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t('cancel')}
            onClick={onClose}
            style={{ minHeight: '44px', minWidth: '44px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Delete Confirmation Sub-view */}
        {deletingShop ? (
          <form onSubmit={handleDeleteConfirm} className="py-4 space-y-4">
            <div className="flex items-center gap-2 text-danger">
              <AlertTriangle size={20} aria-hidden="true" />
              <h3 className="font-semibold text-base">{t('deleteShop')}</h3>
            </div>
            <p className="text-sm text-text">
              {t('confirmDeleteShop', { name: deletingShop.name })}
            </p>
            <input
              type="text"
              value={typedConfirmation}
              onChange={e => setTypedConfirmation(e.target.value)}
              placeholder={deletingShop.name}
              className="w-full p-3 rounded-lg border border-border bg-surface text-text"
              style={{ minHeight: '44px' }}
              autoFocus
            />
            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: '44px' }}
                onClick={() => {
                  setDeletingShop(null);
                  setTypedConfirmation('');
                }}
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                style={{ minHeight: '44px' }}
                disabled={
                  typedConfirmation.trim().toLowerCase() !== deletingShop.name.trim().toLowerCase()
                }
              >
                {t('delete')}
              </button>
            </div>
          </form>
        ) : (
          <div className="py-3 space-y-2">
            {/* List of Shops */}
            {shops.map(s => {
              const isActive = s.id === activeShop.id;
              const isEditing = editingShopId === s.id;

              if (isEditing) {
                return (
                  <form
                    key={s.id}
                    onSubmit={e => handleRenameShop(e, s)}
                    className="flex items-center gap-2 p-2 rounded-xl bg-surface border border-primary"
                  >
                    <input
                      type="text"
                      value={editingShopName}
                      onChange={e => setEditingShopName(e.target.value)}
                      className="flex-1 p-2 bg-transparent text-text border-none outline-none font-medium"
                      style={{ minHeight: '44px' }}
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="btn btn-primary px-3 py-1.5"
                      style={{ minHeight: '44px' }}
                    >
                      {t('save')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary px-3 py-1.5"
                      style={{ minHeight: '44px' }}
                      onClick={() => setEditingShopId(null)}
                    >
                      {t('cancel')}
                    </button>
                  </form>
                );
              }

              return (
                <div
                  key={s.id}
                  className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                    isActive
                      ? 'border-primary bg-primary/10 text-primary font-semibold'
                      : 'border-border bg-surface hover:bg-surface-hover text-text'
                  }`}
                  style={{ minHeight: '52px' }}
                >
                  <button
                    type="button"
                    className="flex items-center gap-3 flex-1 text-left rtl:text-right"
                    style={{ minHeight: '44px', background: 'none', border: 'none', padding: 0 }}
                    onClick={() => {
                      switchActiveShop(s.id);
                      onClose();
                    }}
                  >
                    <Store size={18} aria-hidden="true" />
                    <span className="truncate flex-1">{s.name}</span>
                    {isActive && <Check size={18} className="text-primary shrink-0" />}
                  </button>

                  <div className="flex items-center gap-1 shrink-0 ml-2 rtl:ml-0 rtl:mr-2">
                    <button
                      type="button"
                      className="icon-button"
                      title={t('renameShop')}
                      aria-label={t('renameShop')}
                      style={{ minHeight: '44px', minWidth: '44px' }}
                      onClick={() => {
                        setEditingShopId(s.id);
                        setEditingShopName(s.name);
                      }}
                    >
                      <Edit2 size={16} />
                    </button>

                    {shops.length > 1 && (
                      <button
                        type="button"
                        className="icon-button text-danger hover:text-danger"
                        title={t('deleteShop')}
                        aria-label={t('deleteShop')}
                        style={{ minHeight: '44px', minWidth: '44px' }}
                        onClick={() => {
                          setDeletingShop(s);
                          setTypedConfirmation('');
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Add Shop Form or Button */}
            {isAdding ? (
              <form onSubmit={handleAddShop} className="pt-3 space-y-3">
                <input
                  id="new-shop-name"
                  type="text"
                  placeholder={t('shopName')}
                  value={newShopName}
                  onChange={e => setNewShopName(e.target.value)}
                  className="w-full p-3 rounded-xl border border-border bg-surface text-text"
                  style={{ minHeight: '44px' }}
                  autoFocus
                />
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: '44px' }}
                    onClick={() => {
                      setIsAdding(false);
                      setNewShopName('');
                    }}
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ minHeight: '44px' }}
                    disabled={!newShopName.trim()}
                  >
                    {t('addShop')}
                  </button>
                </div>
              </form>
            ) : (
              <div className="pt-2">
                <button
                  type="button"
                  className="w-full flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-border hover:border-primary text-text hover:text-primary transition-colors"
                  style={{ minHeight: '44px' }}
                  onClick={() => setIsAdding(true)}
                >
                  <Plus size={18} />
                  <span>{t('addAnotherShop')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
