import type { CalendarDate } from '@wwt/shared';

/** In UTC, as the date is parsed, so no time zone moves it to another day. */
const dayFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

const VisitedOn = ({ day }: { day: CalendarDate }) => (
    <>
        Visited <time dateTime={day}>{dayFormat.format(new Date(day))}</time>
    </>
);

export default VisitedOn;
