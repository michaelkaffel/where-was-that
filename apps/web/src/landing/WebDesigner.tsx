import PicturedPin from './PicturedPin';
import styles from './WebDesigner.module.css';

/** Who made the app, and how to hire them (DESIGN.md, Brand kit, Pages). */
const WebDesigner = () => (
    <section className={styles.section}>
        <div className={styles.text}>
            <h2>Where was that web designer?</h2>
            <p>
                Right here. Hi, I’m Michael, and I designed and built this app.
                I also make custom websites, and help small businesses with
                branding and website management. You’ll always talk to the
                person doing the work.
            </p>
            <div className={styles.links}>
                <a
                    href="https://cal.com/downbyriverdev/30min"
                    target="_blank"
                    rel="noopener"
                    className={styles.book}
                >
                    Book a free consultation
                </a>
                <a
                    href="https://downbyriverdev.com"
                    target="_blank"
                    rel="noopener"
                >
                    See my work
                </a>
            </div>
        </div>
        <div className={styles.map}>
            <img src="/landing/port-angeles.webp" alt="" loading="lazy" />
            <span className={styles.pin}>
                <PicturedPin color="var(--color-accent)" />
            </span>
            <p>
                <strong>Down By The River Development</strong>
                <span>Port Angeles, Washington</span>
            </p>
        </div>
    </section>
);

export default WebDesigner;
