import React from 'react';
import { Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import Modal from './Modal';

/**
 * Reusable themed confirmation dialog replacing native browser confirm() popups.
 */
const ConfirmModal = ({
    isOpen,
    onClose,
    onConfirm,
    title = 'Confirm Delete',
    subjectName,
    subjectDetail,
    message = 'This action cannot be undone.',
    confirmText = 'Delete Permanently',
    loadingText = 'Deleting...',
    loading = false,
    variant = 'danger',
    icon: CustomIcon,
}) => {
    const isPrimary = variant === 'primary';
    const Icon = CustomIcon || (isPrimary ? CheckCircle2 : Trash2);
    const NoticeIcon = isPrimary ? CheckCircle2 : AlertTriangle;

    return (
        <Modal isOpen={isOpen} onClose={() => !loading && onClose()} title={title} size="sm">
            <div className="confirm-modal-body">
                <div className={`confirm-modal-icon ${isPrimary ? 'primary' : ''}`} aria-hidden="true">
                    <Icon size={24} strokeWidth={2.2} />
                </div>

                {subjectName && (
                    <div className="confirm-modal-target">
                        <div className="confirm-modal-name">{subjectName}</div>
                        {subjectDetail && <div className="confirm-modal-detail">{subjectDetail}</div>}
                    </div>
                )}

                <div className={`confirm-modal-warning ${isPrimary ? 'primary' : ''}`}>
                    <NoticeIcon size={15} className="confirm-modal-warn-icon" />
                    <span>{message}</span>
                </div>

                <div className="confirm-modal-actions">
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={onClose}
                        disabled={loading}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className={`btn ${isPrimary ? 'btn-primary' : 'btn-danger'}`}
                        onClick={onConfirm}
                        disabled={loading}
                    >
                        <Icon size={15} />
                        {loading ? loadingText : confirmText}
                    </button>
                </div>
            </div>
        </Modal>
    );
};

export default ConfirmModal;
