import type { AddressMatch } from '@wwt/shared';
import { type KeyboardEvent, useId, useState } from 'react';
import Field from '../components/Field';
import fieldStyles from '../components/Field.module.css';
import { addressMessage, useAddressSearch } from './addresses';
import styles from './AddressSearch.module.css';

type Props = { onPick: (match: AddressMatch) => void };

/**
 * Finds a place by name or address, as a combobox: matches appear while
 * typing, and are chosen by a tap, or with the arrow keys and Enter.
 * https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
 */
const AddressSearch = ({ onPick }: Props) => {
    const listId = useId();
    const [text, setText] = useState('');
    const [open, setOpen] = useState(false);
    /** The match the arrow keys are on; -1 for none. */
    const [at, setAt] = useState(-1);
    const { matches, error, searching } = useAddressSearch(text, open);

    const shown = open && error === null ? (matches ?? []) : [];
    const optionId = (index: number) => `${listId}-${index}`;

    const pick = (match: AddressMatch) => {
        setText(match.title);
        setOpen(false);
        setAt(-1);
        onPick(match);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        // Choosing a suggestion in Japanese, say, also presses Enter.
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
            // Never saves the whole form from here.
            event.preventDefault();
            const match = shown[at] ?? shown[0];
            if (match !== undefined && !searching) pick(match);
        } else if (event.key === 'Escape') {
            setOpen(false);
            setAt(-1);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            if (shown.length === 0) return;
            const step = event.key === 'ArrowDown' ? 1 : -1;
            // Up from nothing is the last one; past either end goes round.
            const from = at === -1 && step === -1 ? 0 : at;
            setAt((from + step + shown.length) % shown.length);
        }
    };

    const status = () => {
        if (!open) return '';
        if (error !== null) return addressMessage(error);
        if (searching) return 'Searching…';
        if (matches === undefined) return '';
        if (matches.length === 0) {
            return 'No matches. Try another name, or tap the map.';
        }
        return `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`;
    };

    return (
        <div className={styles.search}>
            <Field label="Search for a place or address">
                {(control) => (
                    <input
                        {...control}
                        className={fieldStyles.input}
                        type="text"
                        role="combobox"
                        aria-expanded={shown.length > 0}
                        aria-controls={listId}
                        aria-autocomplete="list"
                        aria-activedescendant={
                            shown[at] === undefined ? undefined : optionId(at)
                        }
                        autoComplete="off"
                        spellCheck={false}
                        enterKeyHint="search"
                        maxLength={200}
                        placeholder="Trailhead, campground, town…"
                        value={text}
                        onChange={(event) => {
                            setText(event.target.value);
                            setOpen(true);
                            setAt(-1);
                        }}
                        onKeyDown={onKeyDown}
                        onBlur={() => setOpen(false)}
                    />
                )}
            </Field>
            <ul
                id={listId}
                role="listbox"
                aria-label="Matches"
                className={styles.list}
                hidden={shown.length === 0}
            >
                {shown.map((match, index) => (
                    <li
                        key={`${match.addressText} ${match.lat} ${match.lng}`}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === at}
                        className={styles.option}
                        // Keeps focus in the field, which would close the list.
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => pick(match)}
                    >
                        <span className={styles.title}>{match.title}</span>
                        <span className={styles.detail}>{match.detail}</span>
                    </li>
                ))}
            </ul>
            <div className={styles.foot}>
                <span role="status">{status()}</span>
                <a
                    href="https://www.geoapify.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Powered by Geoapify
                </a>
            </div>
        </div>
    );
};

export default AddressSearch;
