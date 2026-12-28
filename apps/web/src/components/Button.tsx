import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?:
        | 'primary'
        | 'secondary'
        | 'outline'
        | 'danger'
        | 'quiet'
        | 'quietDanger';
    /** As wide as its text, instead of the full width of its form. */
    inline?: boolean;
    /** Disables the button and shows this text while work is under way. */
    busyText?: string;
    busy?: boolean;
};

const Button = ({
    variant = 'primary',
    inline = false,
    busy = false,
    busyText,
    children,
    disabled,
    type = 'button',
    ...rest
}: Props) => (
    <button
        type={type}
        className={
            inline ? `${styles[variant]} ${styles.inline}` : styles[variant]
        }
        disabled={disabled === true || busy}
        aria-busy={busy || undefined}
        {...rest}
    >
        {busy && busyText !== undefined ? busyText : children}
    </button>
);

export default Button;
