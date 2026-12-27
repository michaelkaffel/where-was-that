import type { AdminUser } from '@wwt/shared';
import styles from './admin.module.css';
import UserRow from './UserRow';

const HEADINGS = ['Name', 'Email', 'Plan', 'Places', 'Joined', 'Actions'];

/** Accounts in rows, or as cards where a row wouldn't fit. */
const UsersTable = ({ users }: { users: AdminUser[] }) => (
    <table role="table" aria-label="Accounts" className={styles.table}>
        <thead role="rowgroup" className={styles.headings}>
            <tr role="row">
                {HEADINGS.map((heading) => (
                    <th
                        key={heading}
                        role="columnheader"
                        scope="col"
                        className={styles.heading}
                    >
                        {heading}
                    </th>
                ))}
            </tr>
        </thead>
        {users.map((user) => (
            <UserRow key={user.id} user={user} />
        ))}
    </table>
);

export default UsersTable;
