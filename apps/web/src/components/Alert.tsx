import type { ReactNode } from 'react';
import styles from './Alert.module.css';

type Props = { tone: 'error' | 'success' | 'info'; children: ReactNode };

/** A message for the whole form; errors are announced as they appear. */
const Alert = ({ tone, children }: Props) => (
    <div className={styles[tone]} role={tone === 'error' ? 'alert' : 'status'}>
        {children}
    </div>
);

export default Alert;
