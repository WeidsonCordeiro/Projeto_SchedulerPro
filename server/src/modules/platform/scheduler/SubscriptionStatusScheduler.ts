import { randomUUID } from "crypto";
import SubscriptionService from "../services/SubscriptionService";
import PlatformSchedulerLock, {
  SUBSCRIPTION_STATUS_SCHEDULER_LOCK_KEY,
} from "../models/PlatformSchedulerLock.model";
import Logger from "../../../providers/logger/Logger";

const DEFAULT_INTERVAL_MS = 60_000;
const LEASE_MS = 55_000;

class SubscriptionStatusScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly owner = randomUUID();

  public start(intervalMs: number = DEFAULT_INTERVAL_MS): void {
    if (this.timer) {
      return;
    }

    Logger.system("SubscriptionStatusScheduler iniciado", { intervalMs });
    void this.run();
    this.timer = setInterval(() => {
      void this.run();
    }, intervalMs);
  }

  public async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async run(now: Date = new Date()): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    let claimed = false;
    try {
      claimed = await this.claimLease(now);
      if (!claimed) {
        return;
      }
      await SubscriptionService.evaluateAllCurrent(now);
    } catch (error) {
      Logger.error("Falha ao avaliar o estado comercial das assinaturas.", {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (claimed) {
        await this.releaseLease();
      }
      this.running = false;
    }
  }

  private async claimLease(now: Date): Promise<boolean> {
    await this.ensureLock();
    const leaseUntil = new Date(now.getTime() + LEASE_MS);
    const claimed = await PlatformSchedulerLock.findOneAndUpdate(
      {
        key: SUBSCRIPTION_STATUS_SCHEDULER_LOCK_KEY,
        $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
      },
      {
        $set: {
          leaseUntil,
          owner: this.owner,
        },
      },
      { returnDocument: "after" },
    );
    return Boolean(claimed);
  }

  private async releaseLease(): Promise<void> {
    try {
      await PlatformSchedulerLock.updateOne(
        {
          key: SUBSCRIPTION_STATUS_SCHEDULER_LOCK_KEY,
          owner: this.owner,
        },
        {
          $set: {
            leaseUntil: null,
            owner: null,
          },
        },
      );
    } catch (error) {
      Logger.error("Falha ao libertar o lease do scheduler comercial.", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async ensureLock(): Promise<void> {
    try {
      await PlatformSchedulerLock.updateOne(
        { key: SUBSCRIPTION_STATUS_SCHEDULER_LOCK_KEY },
        {
          $setOnInsert: {
            key: SUBSCRIPTION_STATUS_SCHEDULER_LOCK_KEY,
            leaseUntil: null,
            owner: null,
          },
        },
        { upsert: true },
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
      ) {
        return;
      }
      throw error;
    }
  }
}

export default new SubscriptionStatusScheduler();
