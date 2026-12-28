import type { CalendarDate } from '@wwt/shared';

/** In UTC, as the date is parsed, so no time zone moves it to another day. */
const dayFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

type Props = { day: CalendarDate; midSentence?: boolean };

const VisitedOn = ({ day, midSentence = false }: Props) => (
    <>
        {midSentence ? 'visited' : 'Visited'}{' '}
        <time dateTime={day}>{dayFormat.format(new Date(day))}</time>
    </>
);

export default VisitedOn;
