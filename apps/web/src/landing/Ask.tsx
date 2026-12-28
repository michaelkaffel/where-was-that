import { type ReactNode, useState } from 'react';
import { QUESTIONS } from './content';
import MapPicture from './MapPicture';
import { NORTH_AMERICA, pointOn } from './maps';
import PicturedPin from './PicturedPin';
import styles from './Ask.module.css';

const percent = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

/**
 * The page's opening: the question the app is named after, asked about a
 * photo and answered by its pin. Picking another photo asks another.
 */
const Ask = ({ children }: { children: ReactNode }) => {
    const [picked, setPicked] = useState(0);
    // The last picked photo that has loaded, so there's never a gap.
    const [shown, setShown] = useState(0);
    const [loaded, setLoaded] = useState<ReadonlySet<number>>(new Set());
    // The other photos wait until someone reaches for them.
    const [near, setNear] = useState(false);
    const question = QUESTIONS[picked] ?? QUESTIONS[0];
    const { x, y } = pointOn(NORTH_AMERICA, question);

    return (
        <section className={styles.ask}>
            <div className={styles.text}>
                <h1 aria-live="polite" className={styles.question}>
                    Where was that {question.what}?
                </h1>
                {children}
                <div
                    role="group"
                    aria-label="Pick a photo to ask about"
                    onPointerEnter={() => setNear(true)}
                    onFocus={() => setNear(true)}
                    className={styles.photos}
                >
                    {QUESTIONS.map(({ what, thumbnail }, index) => (
                        <button
                            key={what}
                            type="button"
                            aria-label={what}
                            aria-pressed={index === picked}
                            onClick={() => {
                                setPicked(index);
                                if (loaded.has(index)) setShown(index);
                            }}
                        >
                            <img src={thumbnail} alt="" />
                        </button>
                    ))}
                </div>
            </div>
            <div className={styles.answer}>
                {QUESTIONS.map(
                    ({ what, answer, photo }, index) =>
                        (near || index === picked || index === shown) && (
                            <img
                                key={what}
                                src={photo}
                                alt={
                                    index === shown ? `Photo of ${answer}` : ''
                                }
                                fetchPriority={index === 0 ? 'high' : 'auto'}
                                onLoad={() => {
                                    setLoaded(new Set([...loaded, index]));
                                    if (index === picked) setShown(index);
                                }}
                                className={
                                    index === shown
                                        ? styles.shown
                                        : styles.hidden
                                }
                            />
                        ),
                )}
                <div className={styles.card}>
                    <div className={styles.miniMap}>
                        <div
                            style={{
                                translate: `-${percent(x)} -${percent(y)}`,
                            }}
                        >
                            <MapPicture />
                        </div>
                        {/* Keyed, so each answer drops its own. */}
                        <span key={picked}>
                            <PicturedPin color={question.color} />
                        </span>
                    </div>
                    <p>
                        <strong>{question.answer}</strong>
                        <span>{question.when}</span>
                    </p>
                </div>
            </div>
        </section>
    );
};

export default Ask;
