import { Link, type LinkProps } from 'react-router';
import styles from './Button.module.css';

type Props = Omit<LinkProps, 'className'>;

/** A link to another page that looks like an inline primary button. */
const ButtonLink = (props: Props) => (
    <Link className={`${styles.primary} ${styles.inline}`} {...props} />
);

export default ButtonLink;
