import { ClockPort } from "../../ports/clock.port";

export class SystemClockAdapter implements ClockPort {
  now(): Date {
    return new Date();
  }
}
