import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary';
    /** Disables the button and shows this text while work is under way. */
    busyText?: string;
    busy?: boolean;
};

const Button = ({
    variant = 'primary',
    busy = false,
    busyText,
    children,
    disabled,
    type = 'button',
    ...rest
}: Props) => (
    <button
        type={type}
        className={styles[variant]}
        disabled={disabled === true || busy}
        aria-busy={busy || undefined}
        {...rest}
    >
        {busy && busyText !== undefined ? busyText : children}
    </button>
);

export default Button;
