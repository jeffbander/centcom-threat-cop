/**
 * Solar position and shadow geometry for OSINT photo-time estimates.
 * NOAA / Meeus-style approximation — not a forensic clock.
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export type SunPosition = {
  azimuthDeg: number;
  elevationDeg: number;
  declinationDeg: number;
  equationOfTimeMin: number;
};

export type ShadowEstimate = {
  sun: SunPosition;
  /** Direction the shadow falls, degrees clockwise from north. */
  shadowAzimuthDeg: number | null;
  /** Shadow length divided by object height. Null when the sun is down. */
  shadowLengthRatio: number | null;
  daylight: boolean;
};

function julianDay(ms: number): number {
  return ms / 86_400_000 + 2_440_587.5;
}

function wrap360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Sun azimuth (from north, clockwise) and elevation for a UTC instant.
 * Accurate to a fraction of a degree for years 1950–2050.
 */
export function sunPosition(
  when: Date,
  latitude: number,
  longitude: number,
): SunPosition {
  const jd = julianDay(when.getTime());
  const t = (jd - 2_451_545.0) / 36_525;

  const geomMeanLong = wrap360(280.46646 + t * (36_000.76983 + t * 0.0003032));
  const geomMeanAnom = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const eccent = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const mRad = geomMeanAnom * D2R;
  const sunEqCenter =
    Math.sin(mRad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * mRad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * mRad) * 0.000289;

  const sunTrueLong = geomMeanLong + sunEqCenter;
  const omega = 125.04 - 1934.136 * t;
  const lambda = sunTrueLong - 0.00569 - 0.00478 * Math.sin(omega * D2R);
  const epsilon0 =
    23 +
    (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const epsilon = epsilon0 + 0.00256 * Math.cos(omega * D2R);

  const declination = Math.asin(Math.sin(epsilon * D2R) * Math.sin(lambda * D2R));

  const y = Math.tan((epsilon * D2R) / 2) ** 2;
  const eqTime =
    4 *
    R2D *
    (y * Math.sin(2 * geomMeanLong * D2R) -
      2 * eccent * Math.sin(mRad) +
      4 * eccent * y * Math.sin(mRad) * Math.cos(2 * geomMeanLong * D2R) -
      0.5 * y * y * Math.sin(4 * geomMeanLong * D2R) -
      1.25 * eccent * eccent * Math.sin(2 * mRad));

  const utcMinutes =
    when.getUTCHours() * 60 +
    when.getUTCMinutes() +
    when.getUTCSeconds() / 60 +
    when.getUTCMilliseconds() / 60_000;
  const trueSolarMinutes = (utcMinutes + eqTime + 4 * longitude + 1440) % 1440;
  let hourAngle = trueSolarMinutes / 4 - 180;
  if (hourAngle < -180) hourAngle += 360;

  const latRad = latitude * D2R;
  const haRad = hourAngle * D2R;
  const cosZenith =
    Math.sin(latRad) * Math.sin(declination) +
    Math.cos(latRad) * Math.cos(declination) * Math.cos(haRad);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith)));
  const elevation = 90 - zenith * R2D;

  const azDenom = Math.cos(latRad) * Math.sin(zenith);
  let azimuth = 180;
  if (Math.abs(azDenom) > 1e-9) {
    const cosAz =
      (Math.sin(latRad) * Math.cos(zenith) - Math.sin(declination)) / azDenom;
    const az = Math.acos(Math.min(1, Math.max(-1, cosAz))) * R2D;
    azimuth = hourAngle > 0 ? wrap360(az + 180) : wrap360(540 - az);
  } else if (latitude >= 0) {
    azimuth = hourAngle > 0 ? 270 : 90;
  } else {
    azimuth = hourAngle > 0 ? 90 : 270;
  }

  return {
    azimuthDeg: azimuth,
    elevationDeg: elevation,
    declinationDeg: declination * R2D,
    equationOfTimeMin: eqTime,
  };
}

export function shadowFromSun(sun: SunPosition): ShadowEstimate {
  const daylight = sun.elevationDeg > 0.5;
  if (!daylight) {
    return {
      sun,
      shadowAzimuthDeg: null,
      shadowLengthRatio: null,
      daylight: false,
    };
  }
  const elevRad = sun.elevationDeg * D2R;
  return {
    sun,
    shadowAzimuthDeg: wrap360(sun.azimuthDeg + 180),
    shadowLengthRatio: 1 / Math.tan(elevRad),
    daylight: true,
  };
}

export function estimateShadow(
  when: Date,
  latitude: number,
  longitude: number,
): ShadowEstimate {
  return shadowFromSun(sunPosition(when, latitude, longitude));
}

/** Approximate civil timezone from longitude (15° per hour). */
export function longitudeOffsetHours(longitude: number): number {
  return Math.round(longitude / 15);
}

export function utcFromLocalClock(opts: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute?: number;
  offsetHours: number;
}): Date {
  const minute = opts.minute ?? 0;
  return new Date(
    Date.UTC(
      opts.year,
      opts.month - 1,
      opts.day,
      opts.hour - opts.offsetHours,
      minute,
      0,
      0,
    ),
  );
}

export function formatUtcHm(when: Date): string {
  const hh = String(when.getUTCHours()).padStart(2, "0");
  const mm = String(when.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}Z`;
}

const EARTH_R_KM = 6371;

export function shadowLinePoints(
  latitude: number,
  longitude: number,
  azimuthDeg: number,
  lengthKm: number,
): Array<[number, number]> {
  const d2r = Math.PI / 180;
  const r2d = 180 / Math.PI;
  const δ = lengthKm / EARTH_R_KM;
  const θ = azimuthDeg * d2r;
  const φ1 = latitude * d2r;
  const λ1 = longitude * d2r;
  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ),
  );
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
    );
  return [
    [latitude, longitude],
    [φ2 * r2d, ((λ2 * r2d + 540) % 360) - 180],
  ];
}
