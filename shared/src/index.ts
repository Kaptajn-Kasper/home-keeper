/** The API, described once: the server validates with these schemas, and the app uses their types. */
import { Type, type Static } from 'typebox';

export const Health = Type.Object({ status: Type.Literal('ok') });
export type Health = Static<typeof Health>;
