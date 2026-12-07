/**
 * membership-collection-run entry point.
 * Deploy with verify_jwt off: the hourly pg_cron job sends x-scheduler-secret, no user JWT.
 * The handler lives in handler.ts so tests import it without starting a server.
 * serve.ts is imported statically so the deploy bundle always includes it.
 */
import { serveCollectionRun } from './serve.ts';

serveCollectionRun();
