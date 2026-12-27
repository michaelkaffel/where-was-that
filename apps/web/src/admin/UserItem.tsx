import type { AdminUser, Plan } from '@wwt/shared';
import { useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from './admin.module.css';
import DeleteUser from './DeleteUser';
import { adminMessage, useSetPlan } from './queries';

const PLAN_NAMES: Record<Plan, string> = { free: 'Free', paid: 'Paid' };

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

/** One account, with what an admin can change about it. */
const UserItem = ({ user }: { user: AdminUser }) => {
    const setPlan = useSetPlan(user.id);
    const [deleting, setDeleting] = useState(false);
    const { displayName, placeCount, plan } = user;
    const other: Plan = plan === 'free' ? 'paid' : 'free';
    return (
        <li className={styles.item}>
            <div className={styles.details}>
                <span className={styles.name}>
                    {displayName}
                    {user.isAdmin && ' (admin)'}
                </span>
                <span>@{user.username}</span>
                <span>
                    {user.email}
                    {!user.emailVerified && ' (not confirmed)'}
                </span>
                <span className={styles.note}>
                    {PLAN_NAMES[plan]} plan · {placeCount}{' '}
                    {placeCount === 1 ? 'place' : 'places'} · Joined{' '}
                    {day.format(new Date(user.createdAt))}
                </span>
            </div>
            {setPlan.error !== null && (
                <Alert tone="error">{adminMessage(setPlan.error)}</Alert>
            )}
            {deleting ? (
                <DeleteUser user={user} onCancel={() => setDeleting(false)} />
            ) : (
                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        inline
                        busy={setPlan.isPending}
                        busyText="Saving…"
                        aria-label={`Move ${displayName} to the ${other} plan`}
                        onClick={() => setPlan.mutate(other)}
                    >
                        Move to {other} plan
                    </Button>
                    {!user.isAdmin && (
                        <Button
                            variant="secondary"
                            inline
                            aria-label={`Delete ${displayName}…`}
                            onClick={() => setDeleting(true)}
                        >
                            Delete…
                        </Button>
                    )}
                </div>
            )}
        </li>
    );
};

export default UserItem;
