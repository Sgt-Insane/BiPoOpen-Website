import { z } from 'zod';

// Zeitpunkt: in JSON ein ISO-Text, im Code immer ein Date
export const dateTimeSchema = z.union([
    z.date(),
    z.iso.datetime({ offset: true }).transform(value => new Date(value)),
]);
