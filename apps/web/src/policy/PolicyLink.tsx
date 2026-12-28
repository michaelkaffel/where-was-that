import { type MouseEvent, type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { POLICY_PATH, type PolicySection } from './policy';
import PolicyDialog from './PolicyDialog';

type Props = {
    section: PolicySection;
    className?: string;
    children: ReactNode;
};

/**
 * Opens the policy over the page. It's a link to the policy's own page, so
 * opening it in a new tab works, and on that page it goes to the section.
 */
const PolicyLink = ({ section, className, children }: Props) => {
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);

    const onClick = (event: MouseEvent) => {
        const elsewhere =
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (elsewhere || pathname === POLICY_PATH) return;
        event.preventDefault();
        setOpen(true);
    };

    return (
        <>
            <Link
                to={{
                    pathname: POLICY_PATH,
                    hash: section === 'privacy' ? '' : section,
                }}
                onClick={onClick}
                className={className}
            >
                {children}
            </Link>
            {open && (
                <PolicyDialog
                    section={section}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
};

export default PolicyLink;
