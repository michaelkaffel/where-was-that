import type { AdminUser, Plan } from '@wwt/shared';
import { type ReactNode, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from './admin.module.css';
import DeleteUser from './DeleteUser';
import { adminMessage, useSetPlan } from './queries';
import ResetPassword from './ResetPassword';

const PLAN_NAMES: Record<Plan, string> = { free: 'Free', paid: 'Paid' };

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

// A card's rows aren't laid out as a table, and some browsers then stop
// telling screen readers it is one, so the roles are spelled out.

/** One value, named beside it on a card, where there are no headings. */
const Cell = ({ label, children }: { label?: string; children: ReactNode }) => (
    <td
        role="cell"
        className={label === undefined ? styles.cell : styles.short}
    >
        {label !== undefined && <span className={styles.label}>{label}: </span>}
        {children}
    </td>
);

/** One account, with what an admin can do about it. */
const UserRow = ({ user }: { user: AdminUser }) => {
    const setPlan = useSetPlan(user.id);
    const [asking, setAsking] = useState<'reset' | 'delete' | null>(null);
    const { displayName, plan } = user;
    const other: Plan = plan === 'free' ? 'paid' : 'free';
    const close = () => setAsking(null);
    return (
        <tbody role="rowgroup" className={styles.account}>
            <tr role="row" className={styles.row}>
                <Cell>
                    <span className={styles.name}>
                        {displayName}
                        {user.isAdmin && ' (admin)'}
                    </span>
                    <span className={styles.note}>@{user.username}</span>
                </Cell>
                <Cell>
                    {user.email}
                    {!user.emailVerified && (
                        <span className={styles.note}>Not confirmed</span>
                    )}
                </Cell>
                <Cell label="Plan">{PLAN_NAMES[plan]}</Cell>
                <Cell label="Places">{user.placeCount}</Cell>
                <Cell label="Joined">
                    {day.format(new Date(user.createdAt))}
                </Cell>
                <Cell>
                    <div className={styles.actions}>
                        <Button
                            variant="secondary"
                            inline
                            busy={setPlan.isPending}
                            busyText="Saving…"
                            aria-label={`Make ${displayName} ${other}`}
                            onClick={() => setPlan.mutate(other)}
                        >
                            Make {other}
                        </Button>
                        <Button
                            variant="secondary"
                            inline
                            aria-expanded={asking === 'reset'}
                            aria-label={`Reset password for ${displayName}…`}
                            onClick={() => setAsking('reset')}
                        >
                            Reset password…
                        </Button>
                        {!user.isAdmin && (
                            <Button
                                variant="secondary"
                                inline
                                aria-expanded={asking === 'delete'}
                                aria-label={`Delete ${displayName}…`}
                                onClick={() => setAsking('delete')}
                            >
                                Delete…
                            </Button>
                        )}
                    </div>
                </Cell>
            </tr>
            {(setPlan.error !== null || asking !== null) && (
                <tr role="row" className={styles.row}>
                    <td role="cell" colSpan={6} className={styles.cell}>
                        {setPlan.error !== null && (
                            <Alert tone="error">
                                {adminMessage(setPlan.error)}
                            </Alert>
                        )}
                        {asking === 'reset' && (
                            <ResetPassword user={user} onClose={close} />
                        )}
                        {asking === 'delete' && (
                            <DeleteUser user={user} onCancel={close} />
                        )}
                    </td>
                </tr>
            )}
        </tbody>
    );
};

export default UserRow;
