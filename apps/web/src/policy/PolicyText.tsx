import { FRIEND_REQUEST_DAYS, INVITE_DAYS } from '@wwt/shared';
import { CONTACT_EMAIL, POLICY_UPDATED } from './policy';
import styles from './Policy.module.css';
import PolicyTable from './PolicyTable';

const Contact = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

/**
 * The privacy and accessibility policy, for its page and the pop-up
 * (DESIGN.md, Brand kit, Pages). It says what the code does, so a new
 * service, cookie or kind of data changes it in the same PR, with its date.
 */
const PolicyText = () => (
    <div className={styles.text}>
        <p className={styles.muted}>Last updated {POLICY_UPDATED}</p>

        <h2 id="privacy">Privacy</h2>
        <ul className={styles.short}>
            <li>
                Only you can see your places, until you share one with a friend.
            </li>
            <li>We don’t sell your data, or show ads.</li>
            <li>
                The only cookies are for signing in and security. There are no
                analytics.
            </li>
            <li>
                You can delete your account, and everything in it, at any time.
            </li>
        </ul>

        <h3>Who we are</h3>
        <p>
            Where Was That is run by Down By The River Development. For anything
            about your privacy, write to <Contact />.
        </p>

        <h3>What we keep</h3>
        <ul>
            <li>
                <strong>Your account:</strong> name, username, email address,
                and a profile photo if you add one. Passwords are stored
                scrambled (hashed), so we can’t read them. If you sign in with
                Google, we keep the ID Google gives your account.
            </li>
            <li>
                <strong>What you add:</strong> places with their exact pins,
                addresses, dates, photos and notes, and your categories and
                favorites.
            </li>
            <li>
                <strong>Friends:</strong> your friends, requests, invite links
                and blocks, what you share with whom, your activity and
                notifications. If you send a friend request to an email address,
                we keep that address with the request.
            </li>
            <li>
                <strong>Your sign-ins:</strong> the IP address and browser of
                each device you’re signed in on, to keep your account safe.
            </li>
            <li>
                <strong>Technical logs:</strong> requests and errors, with the
                IP address and browser they came from, so we can fix problems
                and stop abuse. Search text isn’t kept in them.
            </li>
            <li>
                <strong>Messages:</strong> if you write to us, your message and
                email address, so we can answer.
            </li>
        </ul>
        <p>
            Photos lose their hidden details, such as the camera’s own GPS
            location, before they leave your device.
        </p>
        <p>
            Your location is used only if you tap “Use my location”. It’s sent
            to find the address there, and saved only as part of a place you
            save.
        </p>

        <h3>Who can see it</h3>
        <p>
            Your places are private. When you share one, the friends you pick
            see its name, category, photo, description, date and exact pin, and
            your notes only if you include them. A friend can save their own
            copy, which stays theirs if you later stop sharing or delete your
            account.
        </p>
        <p>
            People can find you only by your exact username or email address, or
            through an invite link you send them. Your friends, and anyone you
            send a request or an invite link, see your name, username and
            profile photo.
        </p>
        <p>
            We run the service, so we can reach the data on it. We look at it
            only to fix a problem, answer a request from you, or stop abuse, or
            if the law requires it.
        </p>

        <h3>Companies that help us</h3>
        <p>Each one gets only what its job needs.</p>
        <PolicyTable
            head={['Company', 'What it does', 'What it gets']}
            rows={[
                [
                    'Cloudflare',
                    'Runs the site and stores its data, and checks that demo visitors are people',
                    'Everything stored here, and your IP address and browser details',
                ],
                [
                    'Resend',
                    'Sends emails, such as password resets',
                    'Your email address and the message',
                ],
                [
                    'Geoapify',
                    'Finds addresses',
                    'The text you search or the point you pick, not who you are',
                ],
                [
                    'Google',
                    'Signs you in, if you choose Google',
                    'That you signed in here. We get your name and email address, and use them only for your account',
                ],
            ]}
        />
        <p>
            These companies may handle data in the United States and other
            countries.
        </p>

        <h3>Cookies and storage</h3>
        <p>
            We don’t use analytics or advertising cookies, so there’s no cookie
            banner. These are the only things kept in your browser.
        </p>
        <PolicyTable
            head={['What', 'Why', 'How long']}
            rows={[
                [
                    'Sign-in cookie',
                    'Keeps you signed in',
                    '30 days after you last used the site, or up to 24 hours in the demo',
                ],
                [
                    'Google sign-in cookie',
                    'Makes sure the sign-in you started is the one that finishes',
                    '10 minutes',
                ],
                [
                    'Cloudflare security cookie',
                    'Tells people from bots. Cloudflare sets it only when it needs to',
                    '30 minutes after you last used the site',
                ],
                [
                    'Saved in your browser',
                    'Remembers an invite you opened, or an email change you’re confirming',
                    `Until it’s used, or it stops working: ${INVITE_DAYS} days for an invite, 24 hours for an email change`,
                ],
            ]}
        />

        <h3>How long we keep it</h3>
        <ul>
            <li>
                <strong>Your account and places:</strong> until you delete them.
            </li>
            <li>
                <strong>After you delete:</strong> they’re gone from the app
                right away. Database backups that could restore them last 30
                days.
            </li>
            <li>
                <strong>Friend requests nobody accepts:</strong>{' '}
                {FRIEND_REQUEST_DAYS} days.
            </li>
            <li>
                <strong>Old sign-ins:</strong> deleted within about an hour of
                ending.
            </li>
            <li>
                <strong>Demos:</strong> deleted within about an hour of ending,
                24 hours after they start, unless you turn yours into an
                account.
            </li>
            <li>
                <strong>Technical logs:</strong> 7 days.
            </li>
        </ul>

        <h3>Your choices</h3>
        <p>
            You can change or delete your places and profile in the app, and
            delete your account in Settings. To get a copy of your data, or to
            ask or object to anything about how we use it, write to <Contact />.
            We’ll answer within 30 days.
        </p>
        <p>
            We offer this to everyone, wherever you live. In the UK or EU, you
            can also complain to your data protection authority. We use your
            data there to provide the service you signed up for, and for our
            legitimate interest in keeping it safe and working.
        </p>

        <h3>Age</h3>
        <p>
            You must be 18 or older to have an account, and we don’t knowingly
            keep data from anyone younger. If you think someone under 18 has an
            account, tell us and we’ll delete it.
        </p>

        <h3>Changes</h3>
        <p>
            If we change something important, we’ll email you before it takes
            effect.
        </p>

        <h2 id="accessibility">Accessibility</h2>
        <p>
            Everyone should be able to save a place and find it again. If
            something here doesn’t work for you, tell us at <Contact /> and
            we’ll help. We’ll reply within 30 days.
        </p>

        <h3>What we aim for</h3>
        <p>
            Our goal is level AA of the Web Content Accessibility Guidelines
            (WCAG) 2.2. We test the site ourselves. It hasn’t been checked by an
            outside expert, so we don’t claim that it meets every point.
        </p>

        <h3>What we do</h3>
        <ul>
            <li>
                The colors of text, borders and focus outlines are checked for
                contrast, in light and dark mode, each time we change the site.
            </li>
            <li>
                We use Atkinson Hyperlegible, a font made by the Braille
                Institute for readers with low vision.
            </li>
            <li>
                You can set a place’s pin by typing its coordinates, without
                using the map.
            </li>
            <li>
                Light or dark mode follows your device, and so does your setting
                for less motion.
            </li>
        </ul>

        <h3>What we know falls short</h3>
        <ul>
            <li>
                <strong>The map</strong> is hard to use with a screen reader.
                Every place on it is also in a list.
            </li>
            <li>
                <strong>Photos people add</strong> are described only by their
                place’s name, because we don’t ask for a description.
            </li>
        </ul>

        <h3>Report a problem</h3>
        <p>
            Write to <Contact />. It helps to know the page, what you were
            trying to do, and the browser or assistive technology you use.
        </p>
    </div>
);

export default PolicyText;
