import { Link } from 'react-router';
import DemoButton from '../demo/DemoButton';
import styles from './StartLinks.module.css';

/** The two ways in: the demo, or an account. */
const StartLinks = () => (
    <div className={styles.links}>
        <DemoButton variant="primary" inline />
        <Link to="/sign-up">Create a free account</Link>
    </div>
);

export default StartLinks;
