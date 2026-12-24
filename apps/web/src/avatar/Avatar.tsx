import { useState } from 'react';
import styles from './Avatar.module.css';
import { avatarColor, avatarUrl, initials } from './person';

type Props = {
    id: string;
    name: string;
    avatarKey: string | null;
    size?: 'small' | 'large';
};

/**
 * A person in a circle: their photo, or their initials without one or when
 * it can't load. Hidden from screen readers, since their name, or what the
 * circle does, is always said beside it.
 */
const Avatar = ({ id, name, avatarKey, size = 'small' }: Props) => {
    const url = avatarUrl(id, avatarKey);
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    return (
        <span
            aria-hidden="true"
            className={styles[size]}
            style={{ background: avatarColor(id) }}
        >
            {url !== null && url !== failedUrl ? (
                <img
                    src={url}
                    alt=""
                    className={styles.photo}
                    onError={() => setFailedUrl(url)}
                />
            ) : (
                initials(name)
            )}
        </span>
    );
};

export default Avatar;
