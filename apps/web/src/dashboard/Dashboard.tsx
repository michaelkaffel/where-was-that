import * as Tabs from '@radix-ui/react-tabs';
import { DEMO_HOURS } from '@wwt/shared';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import ActivityTab from '../activity/ActivityTab';
import { KEEP_DEMO_PATH, type SessionUser } from '../auth/api';
import { useCategoryFilter } from '../categories/useCategoryFilter';
import Alert from '../components/Alert';
import FriendsTab from '../friends/FriendsTab';
import PanelLayout from '../layout/PanelLayout';
import Map from '../map/Map';
import { addPlacePath } from '../places/paths';
import AccountDeleted from './AccountDeleted';
import styles from './Dashboard.module.css';
import MapFilters from './MapFilters';
import PlaceCard from './PlaceCard';
import PlacesTab from './PlacesTab';
import { type DashboardTab, TABS, useDashboardTab } from './useDashboardTab';
import { usePlacesShown } from './usePlacesShown';
import { useSelectedPlace } from './useSelectedPlace';

const NAMES: Record<DashboardTab, string> = {
    places: 'Places',
    friends: 'Friends',
    activity: 'Activity',
};

type Props = {
    user: SessionUser;
    /** They've just kept a demo as this account. */
    kept: boolean;
    /** They've just deleted it, and are being signed out. */
    deleted: boolean;
};

/**
 * The signed-in home page (DESIGN.md, Dashboard): the map fills the screen,
 * with places, friends and activity in the panel.
 */
const Dashboard = ({ user, kept, deleted }: Props) => {
    const places = usePlacesShown();
    const { only } = useCategoryFilter();
    const { shown } = places;
    const { id: selectedId, opener, ...pick } = useSelectedPlace();
    const selected = shown?.find(({ id }) => id === selectedId);
    const card = useRef<HTMLElement>(null);
    const pins = useMemo(() => shown?.map(({ pin }) => pin), [shown]);

    const { tab, setTab } = useDashboardTab();
    const panelTop = useRef<HTMLDivElement>(null);
    const tabList = useRef<HTMLDivElement>(null);
    // Each tab opens at its top, not as far down as the last one was read.
    useLayoutEffect(() => {
        const top = panelTop.current?.getBoundingClientRect().top ?? 0;
        const stuckAt = tabList.current?.getBoundingClientRect().top ?? 0;
        if (top < stuckAt) panelTop.current?.scrollIntoView();
    }, [tab]);

    return (
        <PanelLayout
            stage={
                <>
                    {pins !== undefined ? (
                        <div className={styles.map}>
                            <Map
                                label="Map of your places"
                                pins={pins}
                                fill
                                selection={{
                                    id: selected?.id,
                                    onSelect: pick.select,
                                    onClear: pick.clear,
                                    details: card,
                                }}
                            />
                        </div>
                    ) : (
                        <p className={styles.mapMessage}>
                            {places.failed
                                ? 'The map needs your places, which couldn’t be loaded.'
                                : 'Loading the map…'}
                        </p>
                    )}
                    <MapFilters
                        whose={places.hasShared}
                        favorites={places.hasAny}
                    />
                    {selected !== undefined && (
                        <PlaceCard
                            ref={card}
                            place={selected}
                            opener={opener}
                            onClose={pick.close}
                        />
                    )}
                </>
            }
        >
            <h1 className={styles.heading}>Your places</h1>
            <div className={styles.top}>
                <Link to={addPlacePath(only?.id)} className={styles.add}>
                    Add a place
                </Link>
                {deleted && <AccountDeleted />}
                {user.isDemo === true && (
                    <Alert tone="info">
                        This is your own demo, with sample places and friends.
                        Change anything you like: nobody else sees it, and it
                        lasts up to {DEMO_HOURS} hours, or until you close your
                        browser.{' '}
                        <Link to={KEEP_DEMO_PATH}>
                            Create an account to keep this
                        </Link>
                        {/* Only in a demo: real accounts never see it. */}
                        <p className={styles.maker}>
                            Like this app?{' '}
                            <a
                                href="https://downbyriverdev.com"
                                target="_blank"
                                rel="noopener"
                            >
                                I build websites too
                            </a>
                        </p>
                    </Alert>
                )}
                {kept && user.isDemo !== true && (
                    <Alert tone="success">
                        Your account is ready. Everything you added is here, and
                        the sample places are gone.
                    </Alert>
                )}
            </div>
            <Tabs.Root value={tab} onValueChange={setTab}>
                <div ref={panelTop} className={styles.panelTop} />
                <Tabs.List
                    ref={tabList}
                    aria-label="Your dashboard"
                    className={styles.tabs}
                >
                    {TABS.map((each) => (
                        <Tabs.Trigger
                            key={each}
                            value={each}
                            className={styles.tab}
                        >
                            {NAMES[each]}
                        </Tabs.Trigger>
                    ))}
                </Tabs.List>
                <Tabs.Content value="places" className={styles.content}>
                    <PlacesTab
                        places={places}
                        selectedId={selectedId}
                        onSelect={pick.select}
                    />
                </Tabs.Content>
                <Tabs.Content value="friends" className={styles.content}>
                    <FriendsTab />
                </Tabs.Content>
                <Tabs.Content value="activity" className={styles.content}>
                    <ActivityTab userId={user.id} />
                </Tabs.Content>
            </Tabs.Root>
        </PanelLayout>
    );
};

export default Dashboard;
