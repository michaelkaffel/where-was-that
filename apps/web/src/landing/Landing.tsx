import { PLAN_LIMITS } from '@wwt/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import Avatar from '../avatar/Avatar';
import Badge from '../brand/Badge';
import Logo from '../brand/Logo';
import SiteFooter from '../footer/SiteFooter';
import Ask from './Ask';
import { FRIENDS, MAP_PLACES, NOTES, NOTES_DATE, NOTES_PHOTO } from './content';
import MapPicture from './MapPicture';
import { NORTH_AMERICA, pointOn } from './maps';
import PicturedPin from './PicturedPin';
import StartLinks from './StartLinks';
import WebDesigner from './WebDesigner';
import styles from './Landing.module.css';

/** The demo's map, as a picture: nothing on it can be clicked. */
const PicturedMap = () => (
    <div
        role="img"
        aria-label="A map of North America, with pins on campsites, hikes, overlooks and swimming holes"
        className={styles.map}
    >
        <div>
            <MapPicture />
            {MAP_PLACES.map(({ lat, lng, color, friend }) => {
                const { x, y } = pointOn(NORTH_AMERICA, { lat, lng });
                return (
                    <span
                        key={`${lat},${lng}`}
                        className={styles.pin}
                        style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
                    >
                        <PicturedPin color={color} friend={friend} />
                    </span>
                );
            })}
        </div>
    </div>
);

/** Sharing a place, as a picture of the form that does it. */
const PicturedSharing = () => (
    <ul className={styles.friends} aria-label="An example of sharing a place">
        {FRIENDS.map(({ id, name, access, ticked }) => (
            <li key={id}>
                <Avatar id={id} name={name} avatarKey={null} />
                <span className={styles.access}>
                    <strong>{name}</strong>
                    <span>{access}</span>
                </span>
                <span
                    aria-hidden="true"
                    className={ticked ? styles.ticked : styles.unticked}
                >
                    {ticked && (
                        <svg viewBox="0 0 16 16" width="16" height="16">
                            <path d="m3 8.5 3.5 3.5L13 4.5" />
                        </svg>
                    )}
                </span>
            </li>
        ))}
    </ul>
);

type Props = {
    /** Above everything else, such as that an account was deleted. */
    notice?: ReactNode;
};

/** The home page for signed-out visitors (DESIGN.md, Brand kit, Pages). */
const Landing = ({ notice }: Props) => (
    <div className={styles.page}>
        <header className={styles.header}>
            <span className={styles.brand}>
                <Logo />
            </span>
            <Link to="/sign-in" className={styles.signIn}>
                Sign in
            </Link>
        </header>
        <main>
            <Ask>
                {notice}
                <p className={styles.lead}>
                    Save the places you camp, hike and swim, with a photo, a pin
                    and your notes. Next time someone asks, you’ll know.
                </p>
                <StartLinks />
                <p className={styles.fine}>
                    The demo needs no account. It’s your own private copy, with
                    sample places to play with.
                </p>
            </Ask>
            <section className={styles.everyPlace}>
                <PicturedMap />
                <div className={styles.over}>
                    <h2>Every place on one map</h2>
                    <p>
                        Sort them into campsites, hikes, overlooks, or
                        categories you make up. Star your favorites.
                    </p>
                </div>
            </section>
            <section className={styles.two}>
                <div className={styles.text}>
                    <h2>Write down what you’ll want to know next time</h2>
                    <p>
                        Which site to book, what to bring, when the light is
                        good.
                    </p>
                    <ul className={styles.notes} aria-label="Example notes">
                        {NOTES.map((note) => (
                            <li key={note}>
                                {note}
                                <span>{NOTES_DATE}</span>
                            </li>
                        ))}
                    </ul>
                </div>
                <img
                    src={NOTES_PHOTO}
                    alt="Granite boulders around the Jumbo Rocks campground"
                    loading="lazy"
                    className={styles.photo}
                />
            </section>
            <section className={styles.tinted}>
                <div className={styles.two}>
                    <PicturedSharing />
                    <div className={styles.text}>
                        <h2>Your spots stay yours</h2>
                        <p>
                            Only you can see a place until you share it. Pick
                            which friends get it, and whether they see your
                            notes.
                        </p>
                    </div>
                </div>
            </section>
            <section className={styles.end}>
                <Badge />
                <h2>Remember the next one</h2>
                <p>Free for up to {PLAN_LIMITS.free.places} places.</p>
                <StartLinks />
            </section>
            <WebDesigner />
        </main>
        <SiteFooter />
    </div>
);

export default Landing;
