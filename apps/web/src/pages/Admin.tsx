import { type SubmitEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import styles from '../admin/admin.module.css';
import { adminMessage, useUsers } from '../admin/queries';
import UserItem from '../admin/UserItem';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import Alert from '../components/Alert';
import Button from '../components/Button';
import PageLayout from '../components/PageLayout';
import ShowOlder from '../components/ShowOlder';
import TextField from '../components/TextField';
import NotFound from './NotFound';

const Users = ({ search }: { search: string }) => {
    const list = useUsers(search);
    const users = list.data?.pages.flatMap((page) => page.items);
    if (users === undefined) {
        return list.error === null ? (
            <p>Loading accounts…</p>
        ) : (
            <>
                <Alert tone="error">{adminMessage(list.error)}</Alert>
                <div>
                    <Button inline onClick={() => void list.refetch()}>
                        Try again
                    </Button>
                </div>
            </>
        );
    }
    if (users.length === 0) return <p>No accounts match.</p>;
    return (
        <>
            <ul className={styles.list} aria-label="Accounts">
                {users.map((user) => (
                    <UserItem key={user.id} user={user} />
                ))}
            </ul>
            <ShowOlder list={list} />
        </>
    );
};

const AdminView = () => {
    // In the address, so it's still there after signing in again.
    const [params, setParams] = useSearchParams();
    const search = params.get('q') ?? '';
    const [typed, setTyped] = useState(search);
    return (
        <PageLayout title="Admin">
            <form
                role="search"
                className={styles.search}
                onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
                    event.preventDefault();
                    const q = typed.trim();
                    setParams(q === '' ? {} : { q });
                }}
            >
                <TextField
                    label="Name, username or email"
                    type="search"
                    maxLength={100}
                    autoCapitalize="none"
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                />
                <Button type="submit" inline>
                    Search
                </Button>
            </form>
            <Users search={search} />
        </PageLayout>
    );
};

/**
 * Accounts, for admins (DESIGN.md, Admin panel). Anyone else is told there's
 * no such page; it's the API that keeps them out.
 */
const Admin = () => {
    const { user } = useSession();
    if (user === null) return <SignInGate title="Admin" />;
    return user.isAdmin === true ? <AdminView /> : <NotFound />;
};

export default Admin;
