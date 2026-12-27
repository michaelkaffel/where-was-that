import type { AdminUser } from '@wwt/shared';
import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from './admin.module.css';
import { adminMessage, useSendPasswordReset } from './queries';

/** Emails someone a link to set a new password, once confirmed. */
const ResetPassword = ({
    user,
    onClose,
}: {
    user: AdminUser;
    onClose: () => void;
}) => {
    const send = useSendPasswordReset(user.id);
    if (send.isSuccess) {
        return (
            <div className={styles.confirm}>
                <Alert tone="info">
                    Sent to {user.email}. The link works for 30 minutes.
                </Alert>
                <div>
                    <Button
                        variant="secondary"
                        inline
                        autoFocus
                        onClick={onClose}
                    >
                        Done
                    </Button>
                </div>
            </div>
        );
    }
    return (
        <div className={styles.confirm}>
            {send.error !== null && (
                <Alert tone="error">{adminMessage(send.error)}</Alert>
            )}
            <p>
                Email {user.email} a link to set a new password? Their current
                one keeps working until they use it.
            </p>
            <div className={styles.actions}>
                <Button
                    inline
                    // The button that opened this is gone.
                    autoFocus
                    busy={send.isPending}
                    busyText="Sending…"
                    onClick={() => send.mutate()}
                >
                    Send reset link
                </Button>
                <Button variant="secondary" inline onClick={onClose}>
                    Cancel
                </Button>
            </div>
        </div>
    );
};

export default ResetPassword;
