import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from '../common/database/snake-naming.strategy';

// .ts when run through ts-node (migration CLI in dev), .js from dist.
// Picking one extension avoids matching the .d.ts files emitted into dist.
const ext = __filename.endsWith('.ts') ? 'ts' : 'js';

type Env = Record<string, string | undefined>;

/** Shared by the Nest app (app.module.ts) and the TypeORM CLI (data-source.ts). */
export function buildTypeOrmOptions(env: Env): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST,
    port: Number(env.POSTGRES_PORT ?? 5432),
    username: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DATABASE,
    namingStrategy: new SnakeNamingStrategy(),
    entities: [join(__dirname, '..', 'modules', '**', `*.entity.${ext}`)],
    migrations: [join(__dirname, 'migrations', `*.${ext}`)],
    migrationsTableName: 'migrations',
    // Dev only: auto-create/alter tables from entities. Never in production.
    synchronize: env.DB_SYNCHRONIZE === 'true',
    // Production: apply pending migrations on startup.
    migrationsRun: env.DB_MIGRATIONS_RUN === 'true',
  };
}
