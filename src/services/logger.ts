import pino from 'pino';

const pinoConfig = process.env.NODE_ENV === 'development' 
  ? {
      level: process.env.LOG_LEVEL || 'info',
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    }
  : {
      level: process.env.LOG_LEVEL || 'info',
    };

export const logger = pino(pinoConfig);

export class Logger {
  private context: string;

  constructor(context: string) {
    this.context = context;
  }

  debug(message: string, data?: Record<string, unknown>): void {
    logger.debug({ context: this.context, ...data }, message);
  }

  info(message: string, data?: Record<string, unknown>): void {
    logger.info({ context: this.context, ...data }, message);
  }

  warn(message: string, data?: Record<string, unknown>): void {
    logger.warn({ context: this.context, ...data }, message);
  }

  error(message: string, error?: Error | unknown, data?: Record<string, unknown>): void {
    if (error instanceof Error) {
      logger.error(
        { context: this.context, error: error.message, stack: error.stack, ...data },
        message
      );
    } else {
      logger.error({ context: this.context, error, ...data }, message);
    }
  }
}
