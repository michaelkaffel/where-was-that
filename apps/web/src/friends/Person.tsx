import type { UserSummary } from '@wwt/shared';
import type { ReactNode } from 'react';
import Avatar from '../avatar/Avatar';
import styles from './friends.module.css';

type Props = {
    user: UserSummary;
    /** Buttons, or a question in their place. */
    children: ReactNode;
};

/** One person in a list, with what can be done about them. */
const Person = ({ user, children }: Props) => (
    <li className={styles.item}>
        <div className={styles.person}>
            <Avatar
                id={user.id}
                name={user.displayName}
                avatarKey={user.avatarKey}
            />
            <div className={styles.names}>
                <span className={styles.name}>{user.displayName}</span>
                <span className={styles.note}>@{user.username}</span>
            </div>
        </div>
        {children}
    </li>
);

export default Person;
