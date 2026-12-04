/** The slice of the request logger that services use; Fastify's pino logger satisfies it. */
export type Logger = {
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
};
