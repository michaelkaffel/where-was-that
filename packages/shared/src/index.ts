// Shared contract for the API and the web app: zod schemas, their types, and
// the plan limits. Both sides validate with the same schemas, so a request the
// web app accepts is one the API accepts.
export const APP_NAME = 'Where Was That';

export * from './activity';
export * from './categories';
export * from './errors';
export * from './friends';
export * from './geo';
export * from './ids';
export * from './invites';
export * from './notes';
export * from './notifications';
export * from './pagination';
export * from './places';
export * from './plans';
export * from './sharing';
export * from './time';
export * from './users';
