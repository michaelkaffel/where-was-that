import { CONTACT_EMAIL } from '../contact';
import styles from './places.module.css';

/** What the basemap covers, since it's blank beyond (DESIGN.md, Maps). */
const MapCoverage = () => (
    <p className={styles.note}>
        The map covers North and Central America. Want another continent? Email{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
    </p>
);

export default MapCoverage;
