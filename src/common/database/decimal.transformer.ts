import { ValueTransformer } from 'typeorm';

/** Postgres returns numeric as string; convert to number for the API. */
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) =>
    value === null || value === undefined ? value : Number(value),
};
