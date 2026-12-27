import { APP_NAME } from '@wwt/shared';
import { useId, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import styles from './friends.module.css';
import { INVITE_PATH } from './pending-invite';
import { friendMessage, useCreateInvite } from './queries';

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' });

const Link = ({ token, expiresAt }: { token: string; expiresAt: string }) => {
    const url = `${window.location.origin}${INVITE_PATH}#${token}`;
    const [copied, setCopied] = useState<boolean | null>(null);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };
    const share = async () => {
        try {
            await navigator.share({
                text: `Join me on ${APP_NAME}`,
                url,
            });
        } catch {
            // Closed without sharing.
        }
    };

    return (
        <>
            <TextField
                label="Your invite link"
                hint={`Works for one person, until ${day.format(new Date(expiresAt))}. It’s shown only now.`}
                readOnly
                value={url}
                onFocus={(event) => event.target.select()}
            />
            <div className={styles.actions}>
                {/* Phones and some computers can pass it to another app. */}
                {'share' in navigator && (
                    <Button inline onClick={() => void share()}>
                        Share…
                    </Button>
                )}
                <Button variant="secondary" inline onClick={() => void copy()}>
                    Copy link
                </Button>
            </div>
            <p role="status" className={styles.note}>
                {copied === true && 'Copied.'}
                {copied === false && 'Couldn’t copy. Select the link instead.'}
            </p>
        </>
    );
};

/** Makes a link to text to a friend, with or without an account. */
const InviteFriend = () => {
    const headingId = useId();
    const create = useCreateInvite();
    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Invite someone</h2>
            <p>
                Text a friend a link. Once they open it and accept, you’re
                friends. They can sign up on the way if they’re new.
            </p>
            {create.data !== undefined && (
                // Keyed, so “Copied” never carries over to a new link.
                <Link key={create.data.token} {...create.data} />
            )}
            {create.error !== null && (
                <Alert tone="error">{friendMessage(create.error)}</Alert>
            )}
            <div className={styles.actions}>
                <Button
                    variant="secondary"
                    inline
                    busy={create.isPending}
                    busyText="Making a link…"
                    onClick={() => create.mutate()}
                >
                    {create.data === undefined
                        ? 'Make an invite link'
                        : 'Make another link'}
                </Button>
            </div>
        </section>
    );
};

export default InviteFriend;
