import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles } from 'lucide-react';

const Modal = ({ isOpen, onClose, title, children, size = 'md', hideBadge = false }) => {
    useEffect(() => {
        if (!isOpen) {
            document.body.style.overflow = '';
            return undefined;
        }
        document.body.style.overflow = 'hidden';
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return createPortal(
        <div
            className="modal-overlay"
            onClick={(e) => e.target === e.currentTarget && onClose()}
            style={{ alignItems: 'center', justifyContent: 'center' }}
        >
            <div className={`modal modal-${size}`} role="dialog" aria-modal="true">
                <div className="modal-header">
                    <div className="modal-header-left">
                        {!hideBadge && (
                            <span className="modal-title-badge" aria-hidden="true">
                                <Sparkles size={15} />
                            </span>
                        )}
                        <h3 className="modal-title">{title}</h3>
                    </div>
                    <button className="modal-close" onClick={onClose} aria-label="Close">
                        <X size={17} strokeWidth={2.4} />
                    </button>
                </div>
                <div className="modal-body">{children}</div>
            </div>
        </div>,
        document.body
    );
};

export default Modal;
