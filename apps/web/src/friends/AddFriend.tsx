import { sendFriendRequestSchema } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import styles from './friends.module.css';
import { friendMessage, useSendRequest } from './queries';

/**
 * Sends a request by exact username or email. The answer never says whether
 * anyone has it, so this can't be used to check for accounts.
 */
const AddFriend = () => {
    const send = useSendRequest();
    const [to, setTo] = useState('');
    const [invalid, setInvalid] = useState(false);

    const submit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        const parsed = sendFriendRequestSchema.safeParse({
            to: to.trim().replace(/^@/, ''),
        });
        setInvalid(!parsed.success);
        if (!parsed.success) {
            send.reset();
            return;
        }
        send.mutate(parsed.data.to, { onSuccess: () => setTo('') });
    };

    return (
        <form className={styles.form} noValidate onSubmit={submit}>
            <TextField
                label="Add a friend"
                hint="Their exact username or email."
                error={
                    invalid
                        ? 'Enter a username or an email address.'
                        : send.error === null
                          ? undefined
                          : friendMessage(send.error)
                }
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={254}
                value={to}
                onChange={(event) => {
                    setTo(event.target.value);
                    setInvalid(false);
                    if (!send.isPending) send.reset();
                }}
            />
            <div className={styles.actions}>
                <Button
                    type="submit"
                    inline
                    busy={send.isPending}
                    busyText="Sending…"
                >
                    Send request
                </Button>
            </div>
            {send.isSuccess && (
                <Alert tone="success">
                    {send.data.status === 'accepted'
                        ? 'They had already asked you, so you’re friends now.'
                        : `Sent to ${send.variables}. If they’re on Where Was That, they’ll see your request.`}
                </Alert>
            )}
        </form>
    );
};

export default AddFriend;
