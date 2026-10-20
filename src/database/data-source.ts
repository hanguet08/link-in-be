import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm.config';

/** Entry point for the TypeORM CLI (see the migration:* npm scripts). */
export default new DataSource({
  ...buildTypeOrmOptions(process.env),
  synchronize: false,
  migrationsRun: false,
});
