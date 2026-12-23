import { createHash } from "node:crypto";

type Patient = {
  id: string;
  patientId: string;
  firstName: string;
  lastName: string;
};
type IsPatientPredicate = (patient: Patient) => boolean;

export class LibreLinkUpClient {
  baseUrl = "https://api-us.libreview.io/llu/";

  // baseUrl ends in a slash, so relative paths resolve beneath it
  private url(relative: string) {
    return new URL(relative, this.baseUrl);
  }

  email: string;
  password: string;
  isPatient: IsPatientPredicate;

  token?: string;
  accountId?: string;
  patientId?: string;

  constructor(email: string, password: string, isPatient: IsPatientPredicate) {
    this.email = email;
    this.password = password;
    this.isPatient = isPatient;
  }

  headers() {
    return {
      "accept-encoding": "gzip",
      "cache-control": "no-cache",
      connection: "Keep-Alive",
      "content-type": "application/json",
      product: "llu.android",
      version: "4.12.0",
      ...(this.accountId
        ? {
            "account-id": createHash("sha256")
              .update(this.accountId)
              .digest("hex"),
          }
        : {}),
      ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
    };
  }

  async login() {
    const response = await fetch(this.url("auth/login"), {
      method: "POST",
      body: JSON.stringify({ email: this.email, password: this.password }),
      headers: this.headers(),
    });
    const result = (await response.json()) as {
      status: number;
      data: {
        authTicket: { token: string };
        step: { type: "tou" | "unknown" };
        user: { id: string };
      };
    };

    if (result.status === 2) {
      throw new Error("Invalid credentials");
    }

    this.token = result.data.authTicket.token;
    this.accountId = result.data.user.id;

    if (result.status === 4) {
      await this.acceptTerms();
    }

    await this.discoverPatientId();
  }

  async acceptTerms() {
    const response = await fetch(this.url("auth/login"), {
      method: "POST",
      headers: this.headers(),
    });
    const result = (await response.json()) as { status: number };
    if (result.status !== 0) {
      throw new Error("New Terms of Use must be accepted");
    }
  }

  async discoverPatientId() {
    const response = await fetch(this.url("connections"), {
      headers: this.headers(),
    });
    const patients = (await response.json()) as { data: Patient[] };
    if (!("data" in patients))
      throw new Error(
        `Patients does not contain \`data\` attribute! Instead, it looks like ${JSON.stringify(patients)}`,
      );
    if (!patients.data.length)
      throw new Error("No patients connected to this account.");
    const patient = patients.data.find(this.isPatient) || patients.data[0];
    this.patientId = patient.patientId;
  }

  async read() {
    if (!this.patientId) throw new Error("No patient id identified.");
    const response = await fetch(
      this.url(`connections/${encodeURIComponent(this.patientId)}/graph`),
      { headers: this.headers() },
    );
    const result = (await response.json()) as {
      data: { graphData: RawData[] };
    };
    const data = result.data.graphData;
    return data.map((d) => ({
      date: new Date(`${d.FactoryTimestamp} UTC`),
      value: d.Value,
      isLow: d.isLow,
      isHigh: d.isHigh,
    }));
  }

  async latest() {
    const data = await this.read();
    return data
      .toSorted((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0))
      .at(0);
  }
}

type RawData = {
  FactoryTimestamp: string;
  Timestamp: string;
  type: number;
  ValueInMgPerDl: number;
  MeasurementColor: number;
  GlucoseUnits: number;
  Value: number;
  isHigh: boolean;
  isLow: boolean;
};
