import { DataSource } from "typeorm";
import { TransactionContext } from "../../../../ports/message.repository.port";
import { UnitOfWorkPort } from "../../../../ports/unit-of-work.port";

export class TypeOrmSqlUnitOfWork implements UnitOfWorkPort {
  constructor(private readonly dataSource: DataSource) {}

  async runInTransaction<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(async (manager) => work(manager));
  }
}
