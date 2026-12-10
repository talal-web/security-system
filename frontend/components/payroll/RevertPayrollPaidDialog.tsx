"use client";

import { toast } from "sonner";
import ConfirmationModal from "@/components/ui/ConfirmationModal";
import { useRevertPayrollToUnpaid } from "@/hooks/payroll/usePayroll";

export default function RevertPayrollPaidDialog({
  open,
  payrollId,
  onClose,
}: {
  open: boolean;
  payrollId: string;
  onClose: () => void;
}) {
  const mutation = useRevertPayrollToUnpaid();
  const confirm = () =>
    mutation.mutate(payrollId, {
      onSuccess: () => {
        toast.success("Payroll reverted to unpaid.");
        onClose();
      },
      onError: (error) => toast.error(error.message),
    });
  return (
    <ConfirmationModal
      open={open}
      title="Revert to unpaid"
      description="This sets the payroll back to finalized, clears the payment details, and removes its salary entry from the bank. Use this only if it was marked paid by mistake."
      confirmText="Revert to unpaid"
      isLoading={mutation.isPending}
      onConfirm={confirm}
      onCancel={onClose}
    />
  );
}
