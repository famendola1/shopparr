import { useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Sheet } from '../components/Sheet';
import { useApp } from '../state';
import { useItemsItemEditor } from './ItemsItemEditor';
import { ItemsNameField } from './ItemsNameField';
import { ItemsStoreLinks } from './ItemsStoreLinks';

export interface ItemsItemSheetProps {
  /** Item to edit, or null while the sheet is closed. */
  itemId: number | null;
  onClose: () => void;
}

/**
 * The item sheet: rename, stores and prices, delete. Every change saves by
 * itself, so there is no Save button for the sheet, only Done.
 *
 * This wrapper keeps the last item mounted while its sheet animates out, and
 * gives every opening a fresh panel, so typed drafts and "Saved" marks never
 * leak from one visit to the next.
 */
export function ItemsItemSheet({ itemId, onClose }: ItemsItemSheetProps) {
  const [visit, setVisit] = useState({ prop: itemId, id: itemId, count: 0 });
  if (itemId !== visit.prop) {
    setVisit({
      prop: itemId,
      id: itemId ?? visit.id,
      count: itemId === null ? visit.count : visit.count + 1,
    });
  }
  if (visit.id === null) {
    return null;
  }
  return (
    <ItemsItemPanel key={visit.count} itemId={visit.id} open={itemId !== null} onClose={onClose} />
  );
}

interface ItemsItemPanelProps {
  itemId: number;
  open: boolean;
  onClose: () => void;
}

function ItemsItemPanel({ itemId, open, onClose }: ItemsItemPanelProps) {
  const { itemById, entries, toast } = useApp();
  // Read on every render, so the sheet always shows what the server last said.
  const item = itemById(itemId);
  const editor = useItemsItemEditor(itemId);
  const [closing, setClosing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // The item is gone (deleted here, or in another tab): nothing left to edit.
  useEffect(() => {
    if (open && !item) {
      onClose();
    }
  }, [open, item, onClose]);

  // Closing never loses a typed name or price: what is still waiting is saved
  // first, and the sheet stays open when that fails.
  const close = () => {
    const saving = item ? editor.flush(item) : null;
    if (!saving) {
      onClose();
      return;
    }
    setClosing(true);
    void saving.then((saved) => {
      setClosing(false);
      if (saved) {
        onClose();
      }
    });
  };

  const remove = async () => {
    if (!item) {
      return;
    }
    setDeleting(true);
    const deleted = await editor.deleteItem();
    setDeleting(false);
    if (deleted) {
      setConfirming(false);
      toast(`Deleted ${item.name}`, { kind: 'success' });
    }
  };

  const onList = entries.reduce((count, entry) => count + (entry.itemId === itemId ? 1 : 0), 0);

  return (
    <>
      <Sheet
        id="items-sheet"
        open={open && item !== undefined}
        onClose={close}
        title={item?.name ?? ''}
        description="Changes save as you make them."
        busy={closing || deleting}
        footer={
          <>
            <Button
              id="items-sheet-delete"
              variant="danger-ghost"
              icon="trash"
              disabled={closing}
              onClick={() => setConfirming(true)}
            >
              Delete item
            </Button>
            <Button id="items-sheet-done" variant="primary" busy={closing} onClick={close}>
              Done
            </Button>
          </>
        }
      >
        {item ? (
          <>
            <ItemsNameField
              item={item}
              draft={editor.nameDraft}
              status={editor.nameStatus}
              onEdit={editor.editName}
              onDiscard={editor.discardName}
              onSave={(name) => void editor.saveName(item, name)}
            />
            <ItemsStoreLinks item={item} editor={editor} />
          </>
        ) : null}
      </Sheet>

      <ConfirmDialog
        id="items-delete"
        open={confirming && item !== undefined}
        title={`Delete ${item?.name ?? 'this item'}?`}
        message={
          <>
            <p>It leaves your items, along with its stores and remembered prices.</p>
            <p>
              {onList > 0 ? (
                <>
                  <strong className="num">{onList === 1 ? '1 entry' : `${onList} entries`}</strong>{' '}
                  already on your shopping list {onList === 1 ? 'stays' : 'stay'} there.
                </>
              ) : (
                'Entries already on your shopping list stay there.'
              )}
            </p>
          </>
        }
        confirmLabel="Delete item"
        danger
        busy={deleting}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
