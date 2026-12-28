import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { POLICY_TITLE, type PolicySection } from './policy';
import styles from './PolicyDialog.module.css';
import PolicyText from './PolicyText';

type Props = { section: PolicySection; onClose: () => void };

/**
 * The policy over the page, so that reading it doesn't lose a half-filled
 * form. The browser's own dialog: it keeps the keyboard inside, closes on
 * Escape and gives the focus back to the link.
 */
const PolicyDialog = ({ section, onClose }: Props) => {
    const dialog = useRef<HTMLDialogElement>(null);
    const text = useRef<HTMLDivElement>(null);

    useEffect(() => {
        dialog.current?.showModal();
        // The first half starts at the top, with its date.
        if (section !== 'privacy') {
            text.current?.querySelector(`#${section}`)?.scrollIntoView();
        }
    }, [section]);

    // Outside whatever holds the link, such as a paragraph or a form.
    return createPortal(
        <dialog
            ref={dialog}
            aria-labelledby="policy-title"
            onClose={onClose}
            onClick={(event) => {
                // Only the backdrop is the dialog itself: the rest is in it.
                if (event.target === dialog.current) dialog.current.close();
            }}
            className={styles.dialog}
        >
            <div className={styles.top}>
                <h1 id="policy-title">{POLICY_TITLE}</h1>
                <button
                    type="button"
                    aria-label="Close"
                    onClick={() => dialog.current?.close()}
                >
                    <svg viewBox="0 0 24 24" width="24" aria-hidden="true">
                        <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                </button>
            </div>
            {/* Focusable, so the arrow keys can scroll it. */}
            <div
                ref={text}
                role="region"
                aria-labelledby="policy-title"
                tabIndex={0}
                className={styles.body}
            >
                <PolicyText />
            </div>
        </dialog>,
        document.body,
    );
};

export default PolicyDialog;
