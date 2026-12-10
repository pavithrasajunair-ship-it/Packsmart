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
            <div className="w-10 h-10 rounded-2xl bg-[#243C9A66] text-[#E6ECFB] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          )}
          <p className="text-sm text-[#E6ECFBcc] leading-relaxed">
            {description}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] rounded-2xl bg-[#0B1536] border border-[#E6ECFB1f] text-sm font-semibold text-[#E6ECFBcc] "
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[46px] rounded-2xl text-sm font-semibold text-white ${
              destructive
                ? 'bg-[#243C9A] hover:bg-[#243C9A]'
                : 'bg-[#2547E0] '
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
};
