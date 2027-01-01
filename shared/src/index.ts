/** The API, described once: the server validates with these schemas, and the app uses their types. */
import { Type, type Static } from 'typebox';

export const Health = Type.Object({ status: Type.Literal('ok') });

/** Every answer that isn't a success. */
export const ERROR_CODES = [
  'already-member',
  'bad-request',
  'home-needed',
  'internal',
  'invitation-invalid',
  'last-passkey',
  'not-allowed',
  'not-found',
  'owner-must-hand-over',
  'passkey-failed',
  'recovery-code-invalid',
  'signed-out',
  'too-many-requests',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface ApiErrorBody {
  error: ErrorCode;
}

const Name = Type.String({ minLength: 1, maxLength: 60, pattern: '\\S' });
/** Invitation and session secrets. The length only keeps nonsense out. */
const Secret = Type.String({ minLength: 1, maxLength: 200 });

export const Language = Type.Union([Type.Literal('da'), Type.Literal('en')]);
export const HomeType = Type.Union([Type.Literal('house'), Type.Literal('apartment')]);
export const Role = Type.Union([Type.Literal('owner'), Type.Literal('member')]);
export type HomeType = Static<typeof HomeType>;
export type Role = Static<typeof Role>;

export const HomeDetails = Type.Object({ name: Name, type: HomeType });
export type HomeDetails = Static<typeof HomeDetails>;

export const Me = Type.Object({
  id: Type.String(),
  name: Type.String(),
  language: Language,
  recoveryCodesLeft: Type.Integer(),
  homes: Type.Array(
    Type.Object({ id: Type.String(), name: Type.String(), type: HomeType, role: Role })
  ),
});
export type Me = Static<typeof Me>;
export const MeChange = Type.Partial(Type.Object({ name: Name, language: Language }));
export type MeChange = Static<typeof MeChange>;

export const Home = Type.Object({
  id: Type.String(),
  name: Type.String(),
  type: HomeType,
  people: Type.Array(Type.Object({ id: Type.String(), name: Type.String(), role: Role })),
  /** Those that still work. The links themselves are not stored. */
  invitations: Type.Array(Type.Object({ id: Type.String(), invitedBy: Type.String(), expiresAt: Type.Integer() })),
});
export type Home = Static<typeof Home>;
export const HomeChange = Type.Partial(HomeDetails);
export type HomeChange = Static<typeof HomeChange>;
export const NewOwner = Type.Object({ person: Type.String() });

/** What the browser's passkey functions take and give. SimpleWebAuthn checks it on both sides. */
const PasskeyData = Type.Unsafe<object>({ type: 'object', additionalProperties: true });
/** `ceremony` ties the browser's answer to the question the server asked. */
export const PasskeyQuestion = Type.Object({ ceremony: Type.String(), options: PasskeyData });
export type PasskeyQuestion = Static<typeof PasskeyQuestion>;
export const PasskeyAnswer = Type.Object({ ceremony: Type.String(), response: PasskeyData });
export type PasskeyAnswer = Static<typeof PasskeyAnswer>;

export const Passkey = Type.Object({
  id: Type.String(),
  createdAt: Type.Integer(),
  lastUsedAt: Type.Integer(),
});
export type Passkey = Static<typeof Passkey>;

const Month = Type.Integer({ minimum: 1, maximum: 12 });
/** A month in a certain year. */
export const YearMonth = Type.Object({ year: Type.Integer(), month: Month });
export type YearMonth = Static<typeof YearMonth>;

export const TaskDetails = Type.Object({
  title: Type.String({ minLength: 1, maxLength: 100, pattern: '\\S' }),
  description: Type.String({ maxLength: 1000 }),
  /** Every month is a separate time to do the task. */
  months: Type.Array(Month, { minItems: 1, uniqueItems: true }),
});
export type TaskDetails = Static<typeof TaskDetails>;

export const Task = Type.Object({
  id: Type.String(),
  title: Type.String(),
  description: Type.String(),
  months: Type.Array(Month),
  builtIn: Type.Boolean(),
  hidden: Type.Boolean(),
  /** Nothing is expected from months before this. */
  from: YearMonth,
});
export type Task = Static<typeof Task>;

export const CompletionStatus = Type.Union([Type.Literal('done'), Type.Literal('skipped')]);
export type CompletionStatus = Static<typeof CompletionStatus>;
export const NewCompletion = Type.Object({ status: CompletionStatus });

export const Completion = Type.Object({
  task: Type.String(),
  /** The month it was meant for. `on` is the month it was really done. */
  year: Type.Integer(),
  month: Month,
  status: CompletionStatus,
  on: YearMonth,
  by: Type.Optional(Type.String()),
});
export type Completion = Static<typeof Completion>;

/** All tasks of a home, in the person's language, and what was done since the start of last year. */
export const Tasks = Type.Object({
  now: YearMonth,
  tasks: Type.Array(Task),
  completions: Type.Array(Completion),
});
export type Tasks = Static<typeof Tasks>;

/** Milliseconds since 1970, from this century. */
const Time = Type.Integer({ minimum: 946_684_800_000, maximum: 4_102_444_800_000 });
const TaskId = Type.String({ minLength: 1, maxLength: 100 });

/** What a home has besides its name and type, without anything about people. */
export const HomeContents = Type.Object({
  startedAt: Time,
  ownTasks: Type.Array(
    Type.Object({ id: TaskId, ...TaskDetails.properties, monthsSetAt: Time }),
    { maxItems: 1000 }
  ),
  hiddenTasks: Type.Array(TaskId, { maxItems: 1000 }),
  completions: Type.Array(
    Type.Object({
      task: TaskId,
      year: Type.Integer({ minimum: 2000, maximum: 2100 }),
      month: Month,
      status: CompletionStatus,
      completedAt: Time,
    }),
    { maxItems: 10_000 }
  ),
});
export type HomeContents = Static<typeof HomeContents>;

/** An exported home. Files are kept for years: raise `version` if old ones can't be read as they are. */
export const HomeFile = Type.Object({
  format: Type.Literal('home-keeper'),
  version: Type.Literal(1),
  home: HomeDetails,
  contents: HomeContents,
});
export type HomeFile = Static<typeof HomeFile>;

/** `contents` comes from a file, when a home is moved or brought back. */
export const NewHome = Type.Object({ ...HomeDetails.properties, contents: Type.Optional(HomeContents) });
export type NewHome = Static<typeof NewHome>;

export const SignUp = Type.Object({
  invitation: Secret,
  name: Name,
  language: Language,
  /** Only when the invitation is for a new home. */
  home: Type.Optional(NewHome),
});
export type SignUp = Static<typeof SignUp>;
export const RecoveryCodes = Type.Object({ recoveryCodes: Type.Array(Type.String()) });
export type RecoveryCodes = Static<typeof RecoveryCodes>;
export const Recover = Type.Object({ code: Type.String({ minLength: 1, maxLength: 100 }) });

export const InvitationSecret = Type.Object({ invitation: Secret });
export const AcceptInvitation = Type.Object({
  invitation: Secret,
  home: Type.Optional(NewHome),
});
/** Without a home: an invitation to start a new one. */
export const Invitation = Type.Object({
  home: Type.Optional(Type.Object({ name: Type.String(), type: HomeType })),
  invitedBy: Type.Optional(Type.String()),
});
export type Invitation = Static<typeof Invitation>;
export const NewInvitation = Type.Object({
  /** As in `Home`. */
  id: Type.String(),
  invitation: Type.String(),
  expiresAt: Type.Integer(),
});
export type NewInvitation = Static<typeof NewInvitation>;
