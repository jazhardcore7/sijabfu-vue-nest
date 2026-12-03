import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { databaseUrl } from '../config/env';

/**
 * The stock adapter runs everything on one connection, so a plain query sent while a transaction is
 * open becomes part of it, and is lost when it rolls back. Here plain queries wait until the
 * transaction has ended. A second connection is no alternative: better-sqlite3 is synchronous, so
 * waiting for its lock would block the process and with it the transaction that holds the lock.
 *
 * Inside `$transaction`, use only `tx`: a query on the client itself waits until the timeout.
 */
class SerializedSqlite extends PrismaBetterSqlite3 {
  override async connect() {
    const adapter = await super.connect();
    const queryRaw = adapter.queryRaw.bind(adapter);
    const executeRaw = adapter.executeRaw.bind(adapter);
    const startTransaction = adapter.startTransaction.bind(adapter);

    // Awaited in a loop: another waiter may have started the next transaction first
    let open: Promise<void> | undefined;

    adapter.queryRaw = async (query) => {
      while (open) await open;
      return queryRaw(query);
    };
    adapter.executeRaw = async (query) => {
      while (open) await open;
      return executeRaw(query);
    };
    adapter.startTransaction = async (isolationLevel) => {
      while (open) await open;
      let end!: () => void;
      open = new Promise((resolve) => {
        end = () => {
          open = undefined;
          resolve();
        };
      });

      try {
        const tx = await startTransaction(isolationLevel);
        const commit = tx.commit.bind(tx);
        const rollback = tx.rollback.bind(tx);
        // Prisma has already run COMMIT or ROLLBACK when it calls these
        tx.commit = () => commit().finally(end);
        tx.rollback = () => rollback().finally(end);
        return tx;
      } catch (error) {
        end();
        throw error;
      }
    };
    return adapter;
  }
}

export function sqliteAdapter(): PrismaBetterSqlite3 {
  return new SerializedSqlite({ url: databaseUrl() });
}
