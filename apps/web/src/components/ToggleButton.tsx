import type { ReactNode } from 'react';
import Button from './Button';
import styles from './Button.module.css';

type Props = {
    on: boolean;
    onClick: () => void;
    children: ReactNode;
};

/** A button that stays switched on, with a tick while it is and a ring while not. */
const ToggleButton = ({ on, onClick, children }: Props) => (
    <Button variant="secondary" inline aria-pressed={on} onClick={onClick}>
        {/* The same size either way, so nothing moves when it's switched. */}
        <span aria-hidden="true" className={on ? styles.on : styles.off}>
            {on && '✓'}
        </span>
        {children}
    </Button>
);

export default ToggleButton;
