/**
 * Postgres-backed store. The only module that imports a database driver.
 *
 * The API connects with the least-privilege `nabz_app` role, which can insert
 * leads but cannot read or change them. Reporting uses the admin role.
 *
 * @module api/store
 */

import pg from "pg";

const INSERT_LEAD = `
  INSERT INTO leads (full_name, organization, role, mobile, email, phone, message, consent, user_agent)
  VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8)
  RETURNING id
`;

export function createPgStore(pool) {
  return {
    async health() {
      await pool.query("select 1");
    },
    async insertLead(lead) {
      const { rows } = await pool.query(INSERT_LEAD, [
        lead.fullName,
        lead.organization,
        lead.role,
        lead.mobile,
        lead.email,
        lead.phone,
        lead.message,
        lead.userAgent,
      ]);
      return rows[0].id;
    },
  };
}

export function createPool(env = process.env) {
  return new pg.Pool({
    host: env.PGHOST ?? "db",
    port: Number(env.PGPORT ?? 5432),
    database: env.PGDATABASE ?? "nabzshahr",
    user: env.PGUSER ?? "nabz_app",
    password: env.PGPASSWORD,
    max: 5,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
    statement_timeout: 5000,
  });
}
