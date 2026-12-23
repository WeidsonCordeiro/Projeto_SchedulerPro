import PlatformSession, {
  PlatformSessionDocument,
} from "../models/PlatformSession.model";
import { SessionConfig } from "../../../constants/session";
import { ErrorCode } from "../../../constants/error-codes";
import { HttpStatus } from "../../../constants/http-status";
import { HttpMessages } from "../../../constants/http-messages";
import { AppError } from "../../../errors/AppError";

class PlatformSessionService {
  public async start(
    administratorId: string,
  ): Promise<PlatformSessionDocument> {
    const now = new Date();
    return PlatformSession.create({
      administratorId,
      sessionStartedAt: now,
      lastActivityAt: now,
    });
  }

  public async validate(
    sessionId: string,
    administratorId?: string,
  ): Promise<PlatformSessionDocument> {
    const session = await PlatformSession.findById(sessionId);

    if (!session || session.revokedAt) {
      throw new AppError(
        HttpMessages.INVALID_SESSION,
        HttpStatus.UNAUTHORIZED,
        undefined,
        ErrorCode.INVALID_SESSION,
      );
    }

    if (
      administratorId &&
      session.administratorId.toString() !== administratorId
    ) {
      throw new AppError(
        HttpMessages.INVALID_SESSION,
        HttpStatus.UNAUTHORIZED,
        undefined,
        ErrorCode.INVALID_SESSION,
      );
    }

    const now = Date.now();

    if (now - session.sessionStartedAt.getTime() >= SessionConfig.ABSOLUTE_TIMEOUT) {
      throw new AppError(
        HttpMessages.SESSION_ABSOLUTE_TIMEOUT,
        HttpStatus.UNAUTHORIZED,
        undefined,
        ErrorCode.SESSION_ABSOLUTE_TIMEOUT,
      );
    }

    if (now - session.lastActivityAt.getTime() >= SessionConfig.IDLE_TIMEOUT) {
      throw new AppError(
        HttpMessages.SESSION_IDLE_TIMEOUT,
        HttpStatus.UNAUTHORIZED,
        undefined,
        ErrorCode.SESSION_IDLE_TIMEOUT,
      );
    }

    return session;
  }

  public async touch(sessionId: string): Promise<void> {
    await PlatformSession.updateOne(
      { _id: sessionId },
      { lastActivityAt: new Date() },
    );
  }

  public async revoke(sessionId?: string): Promise<void> {
    if (!sessionId) {
      return;
    }

    await PlatformSession.updateOne(
      { _id: sessionId },
      { revokedAt: new Date() },
    );
  }
}

export default new PlatformSessionService();
