import { DatabaseSync } from 'node:sqlite';

function normalizeRow(row) {
  if (!row) return null;
  return { ...row };
}

export function createMemoryD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const queries = [];

  function prepare(sql) {
    queries.push(String(sql));
    const statement = {
      sql,
      params: [],
      bind(...params) {
        statement.params = params;
        return statement;
      },
      async first() {
        const row = sqlite.prepare(statement.sql).get(...statement.params);
        return normalizeRow(row);
      },
      async all() {
        const results = sqlite.prepare(statement.sql).all(...statement.params).map(normalizeRow);
        return { results };
      },
      async run() {
        const info = sqlite.prepare(statement.sql).run(...statement.params);
        return {
          success: true,
          meta: {
            changes: Number(info.changes || 0),
            last_row_id: Number(info.lastInsertRowid || 0)
          }
        };
      }
    };
    return statement;
  }

  return {
    sqlite,
    queries,
    prepare,
    async batch(statements) {
      const results = [];
      sqlite.exec('BEGIN');
      try {
        for (const statement of statements) {
          results.push(await statement.run());
        }
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
      return results;
    }
  };
}

export function createEnv(overrides = {}) {
  const DB = overrides.DB || createMemoryD1();
  return {
    DB,
    BREVO_API_KEY: 'test-brevo-key',
    MATCH_TOKEN_SECRET: 'test-match-token-secret-value',
    STRIPE_WEBHOOK_SECRET: 'whsec_test_stripe_secret',
    INDEXNOW_KEY: 'cacfd2a5091778bde712875d6f581230',
    ...overrides,
    DB
  };
}
