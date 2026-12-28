import { type ReactNode, useRef } from 'react';
import Button from '../components/Button';

type Props = {
    busy: boolean;
    busyText: string;
    onPick: (file: File) => void;
    variant?: 'primary' | 'secondary';
    children: ReactNode;
};

/** A button that asks for a photo; phones offer the camera too. */
const PickPhoto = ({
    busy,
    busyText,
    onPick,
    variant = 'secondary',
    children,
}: Props) => {
    const input = useRef<HTMLInputElement>(null);
    return (
        <>
            <input
                ref={input}
                type="file"
                accept="image/*"
                hidden
                aria-label="Photo file"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    // So choosing the same file again counts as a change.
                    event.target.value = '';
                    if (file !== undefined) onPick(file);
                }}
            />
            <Button
                variant={variant}
                inline
                busy={busy}
                busyText={busyText}
                onClick={() => input.current?.click()}
            >
                {children}
            </Button>
        </>
    );
};

export default PickPhoto;
