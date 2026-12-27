import type { UserSummary } from '@wwt/shared';
import ConfirmDelete from '../components/ConfirmDelete';
import { friendMessage, useFriendChange } from './queries';

type Props = {
    change: 'unfriend' | 'block';
    user: UserSummary;
    /** The account everyone starts with, which can't be added back. */
    isWelcome?: boolean;
    onCancel: () => void;
};

/** Asks before unfriending or blocking, and says what each one ends. */
const ConfirmChange = ({
    change,
    user,
    isWelcome = false,
    onCancel,
}: Props) => {
    const mutation = useFriendChange(change, user.id);
    const name = user.displayName;
    return (
        <ConfirmDelete
            question={
                isWelcome
                    ? `${change === 'unfriend' ? 'Unfriend' : 'Block'} ${name}? You’ll lose the places shared with you, and you can’t add ${name} back.`
                    : change === 'unfriend'
                      ? `Unfriend ${name}? You’ll both stop seeing the places you’ve shared with each other. They won’t be told.`
                      : `Block ${name}? You’ll both stop seeing any places you’ve shared with each other, and they can’t send you requests. They won’t be told. You can unblock them in settings.`
            }
            confirmText={change === 'unfriend' ? 'Unfriend' : 'Block'}
            busyText={change === 'unfriend' ? 'Unfriending…' : 'Blocking…'}
            error={
                mutation.error === null ? null : friendMessage(mutation.error)
            }
            busy={mutation.isPending}
            onConfirm={() => mutation.mutate()}
            onCancel={onCancel}
        />
    );
};

export default ConfirmChange;
