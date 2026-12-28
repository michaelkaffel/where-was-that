import { type ReactNode, useRef } from 'react';
import SiteHeader from '../header/SiteHeader';
import styles from './PanelLayout.module.css';
import { useScrolled } from './useScrolled';

type Props = {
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
const PanelLayout = ({ stage, children }: Props) => {
    const panel = useRef<HTMLDivElement>(null);
    const scrolled = useScrolled(panel);
    return (
        <div className={styles.page}>
            <SiteHeader floating scrolled={scrolled} />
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
