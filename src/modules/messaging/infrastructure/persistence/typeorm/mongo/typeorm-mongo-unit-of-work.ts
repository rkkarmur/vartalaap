import { TransactionContext } from "../../../../ports/message.repository.port";
import { UnitOfWorkPort } from "../../../../ports/unit-of-work.port";

/**
 * MongoDB adapter unit of work.
 * Single-document updates use atomic `findOneAndUpdate` with optimistic version checks.
 * Multi-document MongoDB transactions require a replica set and are avoided here for standalone compatibility.
 */
export class TypeOrmMongoUnitOfWork implements UnitOfWorkPort {
  async runInTransaction<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return work(undefined);
  }
}
