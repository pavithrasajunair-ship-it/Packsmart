import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = true,
  onConfirm,
  onCancel,
}) => {
  return (
    <BottomSheet open={open} onClose={onCancel} title={title}>
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          {destructive && (
            <div className="w-10 h-10 rounded-2xl bg-[#FFCDB566] dark:bg-[#FCFAFD0f] text-[#1B1926] dark:text-[#FFCDB5] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          )}
          <p className="text-sm text-[#1B1926cc] dark:text-[#FCFAFDa8] leading-relaxed">
            {description}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] rounded-2xl bg-[#FCFAFD] dark:bg-[#1B1926] border border-[#1B19261f] dark:border-[#FCFAFD24] text-sm font-semibold text-[#1B1926cc] dark:text-[#FCFAFDa8]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[46px] rounded-2xl text-sm font-semibold text-white ${
              destructive
                ? 'bg-[#FFCDB5] hover:bg-[#FFCDB5]'
                : 'bg-[#1B1926] dark:bg-[#D9D0F7] dark:text-[#1B1926]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
