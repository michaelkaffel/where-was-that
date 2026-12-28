import { type ReactNode, useRef } from 'react';
import SiteHeader, { type BackLink } from '../header/SiteHeader';
import styles from './PanelLayout.module.css';
import { useScrolled } from './useScrolled';

type Props = {
    /** Where the page was likely opened from. The photo gets more room too. */
    back?: BackLink;
    /** What fills the screen, such as the map. */
    stage: ReactNode;
    /** The panel's content. */
    children: ReactNode;
};

/**
 * A page that something fills, with a panel on its left, or on a phone a
 * sheet that slides up over it (DESIGN.md, Brand kit). The header floats
 * until the panel scrolls, then becomes the slim bar.
 */
const PanelLayout = ({ back, stage, children }: Props) => {
    const panel = useRef<HTMLDivElement>(null);
    const scrolled = useScrolled(panel);
    return (
        <div className={back ? styles.pageWithBack : styles.page}>
            <SiteHeader floating scrolled={scrolled} back={back} />
            <main>
                <div ref={panel} className={styles.panel}>
                    {children}
                </div>
                <div className={styles.stage}>{stage}</div>
            </main>
        </div>
    );
};

export default PanelLayout;
