import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV, tupleCV, intCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_ELDER_ID = 101;
const ERR_INVALID_TIMESTAMP = 102;
const ERR_INVALID_VITAL_TYPE = 103;
const ERR_INVALID_VALUE = 104;
const ERR_ELDER_NOT_FOUND = 105;
const ERR_DUPLICATE_ENTRY = 106;
const ERR_INVALID_RETENTION_PERIOD = 107;
const ERR_INVALID_AVERAGE_PERIOD = 108;
const ERR_NO_DATA = 109;
const ERR_INVALID_RECORDED_BY = 110;
const ERR_INVALID_QUERY_RANGE = 111;
const ERR_MAX_ENTRIES_EXCEEDED = 112;
const ERR_INVALID_HEALTH_STATUS = 114;
const ERR_INVALID_NOTES_LENGTH = 115;
const ERR_INVALID_DEVICE_ID = 116;
const ERR_INVALID_LOCATION = 117;
const ERR_INVALID_PRIVACY_LEVEL = 118;
const ERR_INVALID_UPDATE_PARAM = 120;

interface Elder {
  registeredBy: string;
  registrationTime: number;
  active: boolean;
}

interface VitalSign {
  vitalType: string;
  value: number;
  recordedBy: string;
  healthStatus: string;
  notes: string;
  deviceId: string;
  location: { lat: number; lon: number };
  privacyLevel: number;
}

interface VitalHistoryEntry {
  timestamp: number;
  vitalType: string;
  value: number;
}

interface Aggregate {
  min: number;
  max: number;
  average: number;
  count: number;
  lastUpdate: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class VitalSignsLedgerMock {
  state: {
    contractOwner: string;
    maxEntriesPerElder: number;
    retentionPeriod: number;
    averagePeriod: number;
    elders: Map<number, Elder>;
    vitalSigns: Map<string, VitalSign>;
    vitalHistoryByElder: Map<number, VitalHistoryEntry[]>;
    aggregates: Map<string, Aggregate>;
  } = {
    contractOwner: "ST1TEST",
    maxEntriesPerElder: 1000,
    retentionPeriod: 365,
    averagePeriod: 7,
    elders: new Map(),
    vitalSigns: new Map(),
    vitalHistoryByElder: new Map(),
    aggregates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      contractOwner: "ST1TEST",
      maxEntriesPerElder: 1000,
      retentionPeriod: 365,
      averagePeriod: 7,
      elders: new Map(),
      vitalSigns: new Map(),
      vitalHistoryByElder: new Map(),
      aggregates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
  }

  getElder(id: number): Elder | null {
    return this.state.elders.get(id) || null;
  }

  getVitalSign(elderId: number, ts: number): VitalSign | null {
    const key = `${elderId}-${ts}`;
    return this.state.vitalSigns.get(key) || null;
  }

  getVitalHistory(elderId: number): VitalHistoryEntry[] {
    return this.state.vitalHistoryByElder.get(elderId) || [];
  }

  getAggregate(elderId: number, vtype: string): Aggregate | null {
    const key = `${elderId}-${vtype}`;
    return this.state.aggregates.get(key) || null;
  }

  isElderRegistered(id: number): boolean {
    return this.state.elders.has(id);
  }

  setMaxEntriesPerElder(newMax: number): Result<boolean> {
    if (this.caller !== this.state.contractOwner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newMax <= 0) return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    this.state.maxEntriesPerElder = newMax;
    return { ok: true, value: true };
  }

  setRetentionPeriod(newPeriod: number): Result<boolean> {
    if (this.caller !== this.state.contractOwner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newPeriod <= 0) return { ok: false, value: ERR_INVALID_RETENTION_PERIOD };
    this.state.retentionPeriod = newPeriod;
    return { ok: true, value: true };
  }

  setAveragePeriod(newPeriod: number): Result<boolean> {
    if (this.caller !== this.state.contractOwner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newPeriod <= 0) return { ok: false, value: ERR_INVALID_AVERAGE_PERIOD };
    this.state.averagePeriod = newPeriod;
    return { ok: true, value: true };
  }

  registerElder(elderId: number): Result<boolean> {
    if (elderId <= 0) return { ok: false, value: ERR_INVALID_ELDER_ID };
    if (this.state.elders.has(elderId)) return { ok: false, value: ERR_DUPLICATE_ENTRY };
    this.state.elders.set(elderId, { registeredBy: this.caller, registrationTime: this.blockHeight, active: true });
    return { ok: true, value: true };
  }

  recordVitalSign(
    elderId: number,
    ts: number,
    vtype: string,
    val: number,
    status: string,
    notes: string,
    did: string,
    loc: { lat: number; lon: number },
    privacy: number
  ): Result<boolean> {
    if (elderId <= 0) return { ok: false, value: ERR_INVALID_ELDER_ID };
    if (ts <= 0 || ts > this.blockHeight) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (!["heart-rate", "blood-pressure", "oxygen-level", "temperature", "activity-steps"].includes(vtype)) return { ok: false, value: ERR_INVALID_VITAL_TYPE };
    if (vtype === "heart-rate" && (val < 30 || val > 220)) return { ok: false, value: ERR_INVALID_VALUE };
    if (vtype === "blood-pressure" && (val < 6000 || val > 220120)) return { ok: false, value: ERR_INVALID_VALUE };
    if (vtype === "oxygen-level" && (val < 80 || val > 100)) return { ok: false, value: ERR_INVALID_VALUE };
    if (vtype === "temperature" && (val < 350 || val > 420)) return { ok: false, value: ERR_INVALID_VALUE };
    if (vtype === "activity-steps" && val > 50000) return { ok: false, value: ERR_INVALID_VALUE };
    if (!["normal", "warning", "critical"].includes(status)) return { ok: false, value: ERR_INVALID_HEALTH_STATUS };
    if (notes.length > 256) return { ok: false, value: ERR_INVALID_NOTES_LENGTH };
    if (did.length > 64) return { ok: false, value: ERR_INVALID_DEVICE_ID };
    if (loc.lat < -90 || loc.lat > 90 || loc.lon < -180 || loc.lon > 180) return { ok: false, value: ERR_INVALID_LOCATION };
    if (privacy > 3) return { ok: false, value: ERR_INVALID_PRIVACY_LEVEL };
    if (!this.state.elders.has(elderId)) return { ok: false, value: ERR_ELDER_NOT_FOUND };
    const key = `${elderId}-${ts}`;
    if (this.state.vitalSigns.has(key)) return { ok: false, value: ERR_DUPLICATE_ENTRY };
    const history = this.state.vitalHistoryByElder.get(elderId) || [];
    if (history.length >= this.state.maxEntriesPerElder) return { ok: false, value: ERR_MAX_ENTRIES_EXCEEDED };
    this.state.vitalSigns.set(key, { vitalType: vtype, value: val, recordedBy: this.caller, healthStatus: status, notes, deviceId: did, location: loc, privacyLevel: privacy });
    history.push({ timestamp: ts, vitalType: vtype, value: val });
    this.state.vitalHistoryByElder.set(elderId, history);
    this.updateAggregate(elderId, vtype, val, ts);
    return { ok: true, value: true };
  }

  private updateAggregate(elderId: number, vtype: string, val: number, ts: number): void {
    const key = `${elderId}-${vtype}`;
    const agg = this.state.aggregates.get(key) || { min: 999999, max: 0, average: 0, count: 0, lastUpdate: 0 };
    const newCount = agg.count + 1;
    const newSum = agg.average * agg.count + val;
    const newAvg = Math.floor(newSum / newCount);
    const newMin = Math.min(val, agg.min);
    const newMax = Math.max(val, agg.max);
    this.state.aggregates.set(key, { min: newMin, max: newMax, average: newAvg, count: newCount, lastUpdate: ts });
  }

  getAverageVital(elderId: number, vtype: string, startTs: number, endTs: number): Result<number> {
    if (elderId <= 0) return { ok: false, value: ERR_INVALID_ELDER_ID };
    if (!["heart-rate", "blood-pressure", "oxygen-level", "temperature", "activity-steps"].includes(vtype)) return { ok: false, value: ERR_INVALID_VITAL_TYPE };
    if (startTs <= 0 || startTs > this.blockHeight) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (endTs <= 0 || endTs > this.blockHeight) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (startTs > endTs) return { ok: false, value: ERR_INVALID_QUERY_RANGE };
    const history = this.getVitalHistory(elderId);
    const filtered = history.filter(entry => entry.timestamp >= startTs && entry.timestamp <= endTs && entry.vitalType === vtype);
    if (filtered.length === 0) return { ok: false, value: ERR_NO_DATA };
    const sum = filtered.reduce((acc, entry) => acc + entry.value, 0);
    const avg = Math.floor(sum / filtered.length);
    return { ok: true, value: avg };
  }

  deactivateElder(elderId: number): Result<boolean> {
    const elder = this.state.elders.get(elderId);
    if (!elder) return { ok: false, value: ERR_ELDER_NOT_FOUND };
    if (elder.registeredBy !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.elders.set(elderId, { ...elder, active: false });
    return { ok: true, value: true };
  }

  getContractOwner(): Result<string> {
    return { ok: true, value: this.state.contractOwner };
  }

  getMaxEntries(): Result<number> {
    return { ok: true, value: this.state.maxEntriesPerElder };
  }

  getRetentionPeriod(): Result<number> {
    return { ok: true, value: this.state.retentionPeriod };
  }

  getAveragePeriod(): Result<number> {
    return { ok: true, value: this.state.averagePeriod };
  }
}

describe("VitalSignsLedger", () => {
  let contract: VitalSignsLedgerMock;

  beforeEach(() => {
    contract = new VitalSignsLedgerMock();
    contract.reset();
    // ensure blockHeight high enough so timestamp checks don't short-circuit other validations
    contract.blockHeight = 1000;
  });

  it("rejects duplicate elder registration", () => {
    contract.registerElder(1);
    const result = contract.registerElder(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_DUPLICATE_ENTRY);
  });

  it("records a vital sign successfully", () => {
    contract.registerElder(1);
    contract.blockHeight = 100;
    const result = contract.recordVitalSign(1, 100, "heart-rate", 80, "normal", "Good reading", "device123", { lat: 40, lon: -74 }, 1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const vital = contract.getVitalSign(1, 100);
    expect(vital?.vitalType).toBe("heart-rate");
    expect(vital?.value).toBe(80);
    expect(vital?.recordedBy).toBe("ST1TEST");
    const history = contract.getVitalHistory(1);
    expect(history.length).toBe(1);
    expect(history[0].value).toBe(80);
    const agg = contract.getAggregate(1, "heart-rate");
    expect(agg?.min).toBe(80);
    expect(agg?.max).toBe(80);
    expect(agg?.average).toBe(80);
    expect(agg?.count).toBe(1);
  });

  it("rejects recording without registered elder", () => {
    // ensure timestamp valid
    contract.blockHeight = 200;
    const result = contract.recordVitalSign(2, 100, "heart-rate", 80, "normal", "Good reading", "device123", { lat: 40, lon: -74 }, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ELDER_NOT_FOUND);
  });

  it("rejects invalid vital type", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    const result = contract.recordVitalSign(1, 100, "invalid", 80, "normal", "Good reading", "device123", { lat: 40, lon: -74 }, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VITAL_TYPE);
  });

  it("rejects invalid value for vital type", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    const result = contract.recordVitalSign(1, 100, "heart-rate", 10, "normal", "Good reading", "device123", { lat: 40, lon: -74 }, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VALUE);
  });

  it("calculates average vital successfully", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    contract.recordVitalSign(1, 90, "heart-rate", 70, "normal", "", "device", { lat: 0, lon: 0 }, 0);
    contract.recordVitalSign(1, 95, "heart-rate", 80, "normal", "", "device", { lat: 0, lon: 0 }, 0);
    contract.recordVitalSign(1, 100, "heart-rate", 90, "normal", "", "device", { lat: 0, lon: 0 }, 0);
    const result = contract.getAverageVital(1, "heart-rate", 90, 100);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(80);
  });

  it("rejects average with no data", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    const result = contract.getAverageVital(1, "heart-rate", 90, 100);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NO_DATA);
  });

  it("deactivates elder successfully", () => {
    contract.registerElder(1);
    const result = contract.deactivateElder(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const elder = contract.getElder(1);
    expect(elder?.active).toBe(false);
  });

  it("rejects deactivation by non-registrar", () => {
    contract.registerElder(1);
    contract.caller = "ST2FAKE";
    const result = contract.deactivateElder(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets max entries successfully", () => {
    const result = contract.setMaxEntriesPerElder(500);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxEntriesPerElder).toBe(500);
  });

  it("rejects set max entries by non-owner", () => {
    contract.caller = "ST2FAKE";
    const result = contract.setMaxEntriesPerElder(500);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("parses vital type with Clarity", () => {
    const cv = stringAsciiCV("heart-rate");
    expect(cv.value).toBe("heart-rate");
  });

  it("parses uint value with Clarity", () => {
    const cv = uintCV(80);
    expect(cv.value).toEqual(BigInt(80));
  });

  it("parses location tuple with Clarity (shape-robust)", () => {
    const cv = tupleCV({ lat: intCV(40), lon: intCV(-74) });
    // tupleCV shape can place members under value or data depending on library version;
    // check both locations for robustness.
    const maybeValue = (cv as any).value ?? (cv as any).data;
    expect(maybeValue.lat.value).toEqual(BigInt(40));
    expect(maybeValue.lon.value).toEqual(BigInt(-74));
  });

  it("rejects recording with max entries exceeded", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    contract.state.maxEntriesPerElder = 1;
    const r1 = contract.recordVitalSign(1, 100, "heart-rate", 80, "normal", "", "device", { lat: 0, lon: 0 }, 0);
    expect(r1.ok).toBe(true);
    const result = contract.recordVitalSign(1, 101, "heart-rate", 85, "normal", "", "device", { lat: 0, lon: 0 }, 0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_ENTRIES_EXCEEDED);
  });

  it("rejects invalid privacy level", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    const result = contract.recordVitalSign(1, 100, "heart-rate", 80, "normal", "", "device", { lat: 0, lon: 0 }, 4);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PRIVACY_LEVEL);
  });

  it("rejects invalid location", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    const result = contract.recordVitalSign(1, 100, "heart-rate", 80, "normal", "", "device", { lat: 100, lon: 0 }, 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_LOCATION);
  });

  it("gets contract owner correctly", () => {
    const result = contract.getContractOwner();
    expect(result.ok).toBe(true);
    expect(result.value).toBe("ST1TEST");
  });

  it("gets max entries correctly", () => {
    const result = contract.getMaxEntries();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1000);
  });

  // Additional tests

  it("rejects duplicate vital-sign entry for same timestamp", () => {
    contract.registerElder(1);
    contract.blockHeight = 200;
    const r1 = contract.recordVitalSign(1, 120, "heart-rate", 75, "normal", "", "dev", { lat: 0, lon: 0 }, 0);
    expect(r1.ok).toBe(true);
    const r2 = contract.recordVitalSign(1, 120, "heart-rate", 76, "normal", "", "dev", { lat: 0, lon: 0 }, 0);
    expect(r2.ok).toBe(false);
    expect(r2.value).toBe(ERR_DUPLICATE_ENTRY);
  });

  it("updates aggregates across multiple entries correctly", () => {
    contract.registerElder(2);
    contract.blockHeight = 200;
    contract.recordVitalSign(2, 10, "heart-rate", 60, "normal", "", "d", { lat: 0, lon: 0 }, 0);
    contract.recordVitalSign(2, 20, "heart-rate", 80, "normal", "", "d", { lat: 0, lon: 0 }, 0);
    contract.recordVitalSign(2, 30, "heart-rate", 100, "normal", "", "d", { lat: 0, lon: 0 }, 0);
    const agg = contract.getAggregate(2, "heart-rate");
    expect(agg).not.toBeNull();
    expect(agg?.min).toBe(60);
    expect(agg?.max).toBe(100);
    expect(agg?.count).toBe(3);
    expect(agg?.average).toBe(Math.floor((60 + 80 + 100) / 3));
  });

  it("isElderRegistered returns accurate boolean and getVitalSign returns null when missing", () => {
    expect(contract.isElderRegistered(99)).toBe(false);
    contract.registerElder(99);
    expect(contract.isElderRegistered(99)).toBe(true);
    expect(contract.getVitalSign(99, 1)).toBeNull();
  });

  it("setRetentionPeriod and setAveragePeriod behave correctly and reject non-owner", () => {
    const r1 = contract.setRetentionPeriod(30);
    expect(r1.ok).toBe(true);
    expect(contract.state.retentionPeriod).toBe(30);
    const r2 = contract.setAveragePeriod(14);
    expect(r2.ok).toBe(true);
    expect(contract.state.averagePeriod).toBe(14);
    contract.caller = "SOMEONE_ELSE";
    const r3 = contract.setRetentionPeriod(60);
    expect(r3.ok).toBe(false);
    expect(r3.value).toBe(ERR_NOT_AUTHORIZED);
    const r4 = contract.setAveragePeriod(10);
    expect(r4.ok).toBe(false);
    expect(r4.value).toBe(ERR_NOT_AUTHORIZED);
  });
});